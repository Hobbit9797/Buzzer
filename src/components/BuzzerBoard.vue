<script setup lang="ts">
import { computed } from 'vue'
import { readableText } from '../lib/scenes'
import { usePlayer } from '../lib/usePlayer'
import { useWakeLock } from '../lib/wakeLock'

const props = defineProps<{ code: string; name: string }>()
const emit = defineEmits<{ leave: [] }>()

const { status, failedAttempts, state, pressed, pending, tooLate, canPress, press } = usePlayer(
  props.code,
  props.name,
)
useWakeLock()

const columns = computed(() => {
  const n = state.value?.buzzers.length ?? 1
  return {
    '--portrait': n <= 3 ? 1 : n <= 8 ? 2 : 3,
    '--landscape': n <= 3 ? Math.max(n, 1) : n <= 8 ? Math.ceil(n / 2) : Math.ceil(n / 3),
  }
})

/** Maße des Textes, aus denen das CSS die größte passende Schrift berechnet. */
function textFit(label: string) {
  const words = label.trim().split(/\s+/)
  return { '--longest': Math.max(2, ...words.map((w) => w.length)), '--words': words.length }
}

const message = computed(() => {
  const s = state.value
  if (!s) return ''
  if (tooLate.value) {
    return pressed.value.size
      ? 'Änderung kam zu spät, deine vorige Antwort zählt.'
      : 'Zu spät, der Buzzer war schon gesperrt.'
  }
  if (s.result) {
    const { winners, place, gap } = s.result
    if (place === 1) return winners.length > 1 ? 'Gleichstand auf Platz 1!' : 'Du warst zuerst!'
    const first = `${winners.join(' und ')} ${winners.length > 1 ? 'waren' : 'war'} zuerst`
    return place ? `Platz ${place}, ${gap} ms später. ${first}.` : `${first}.`
  }
  if (pressed.value.size) {
    return s.allowChange && s.open ? 'Gebuzzert! Du kannst deine Antwort noch ändern.' : 'Gebuzzert!'
  }
  if (!s.buzzers.length) return ''
  return s.open && s.buzzers.some((b) => b.enabled) ? 'Bereit' : 'Buzzer gesperrt'
})

const won = computed(() => state.value?.result?.place === 1 && !tooLate.value)

/** Nur Klicks ohne Zeiger, etwa vom Screenreader. Das Loslassen des Fingers darf nicht erneut buzzern. */
function onClick(event: MouseEvent, id: string) {
  if (event.detail === 0) press(id, event)
}

function onKey(event: KeyboardEvent, id: string) {
  if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return
  event.preventDefault()
  press(id, event)
}
</script>

<template>
  <div class="board" :class="{ won }">
    <template v-if="state && status !== 'kicked'">
      <header>
        <strong>{{ state.name }}</strong>
        <button type="button" @click="emit('leave')">Verlassen</button>
      </header>
      <p class="message" role="status">{{ message }}</p>
      <p v-if="status === 'reconnecting'" class="notice" role="alert">
        Verbindung unterbrochen, wird wiederhergestellt.
        <template v-if="pending.length">Dein Buzzer wird mit der richtigen Zeit nachgereicht.</template>
      </p>
      <p v-if="!state.buzzers.length" class="wait">Gleich geht es weiter</p>
      <!-- pointerdown statt click: Es zählt die Berührung, nicht das Loslassen. -->
      <div class="grid" :class="{ single: state.buzzers.length === 1 }" :style="columns" @contextmenu.prevent>
        <button
          v-for="b in state.buzzers"
          :key="b.id"
          type="button"
          class="buzzer"
          :class="{ pressed: pressed.has(b.id), off: !pressed.has(b.id) && !canPress(b.id) }"
          :aria-disabled="!canPress(b.id)"
          :aria-label="b.label || 'Buzzer'"
          :style="{ '--color': b.color, '--text': readableText(b.color), ...textFit(b.label) }"
          @pointerdown="press(b.id, $event)"
          @keydown="onKey($event, b.id)"
          @click="onClick($event, b.id)"
        >
          <span>{{ b.label }}</span>
        </button>
      </div>
    </template>

    <div v-else class="center">
      <template v-if="status === 'not-found'">
        <h1>Kein Spiel gefunden</h1>
        <p>Unter dem Code {{ code.slice(0, 3) }} {{ code.slice(3) }} läuft gerade kein Spiel.</p>
        <button class="btn" type="button" @click="emit('leave')">Nochmal versuchen</button>
        <a href="#/">Anderer Code</a>
      </template>
      <template v-else-if="status === 'kicked'">
        <h1>Du bist nicht mehr im Spiel</h1>
        <p>Die Spielleitung hat dich entfernt.</p>
        <button class="btn" type="button" @click="emit('leave')">Wieder beitreten</button>
      </template>
      <template v-else>
        <h1>Verbinde …</h1>
        <p v-if="failedAttempts">
          Das klappt gerade nicht, neuer Versuch läuft. Am zuverlässigsten ist es, wenn alle im selben WLAN sind.
        </p>
        <button class="btn" type="button" @click="emit('leave')">Abbrechen</button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.board {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: max(0.75rem, env(safe-area-inset-top)) max(0.9rem, env(safe-area-inset-right))
    max(1.2rem, env(safe-area-inset-bottom)) max(0.9rem, env(safe-area-inset-left));
  background: var(--ink);
  color: #fff;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
  transition: background 0.2s;
}

.board.won {
  background: #0d5c37;
}

header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

header strong {
  overflow-wrap: anywhere;
}

header button {
  min-height: 44px;
  padding: 0 0.5rem;
  border: 0;
  background: none;
  color: #c3cdc5;
  text-decoration: underline;
}

.message {
  min-height: 2.5em;
  display: grid;
  place-items: center;
  font-size: clamp(1.25rem, 5vw, 1.9rem);
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  overflow-wrap: anywhere;
}

.notice {
  color: var(--ink);
}

.wait {
  margin: auto;
  font-size: 2rem;
  font-weight: 700;
}

.grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(var(--portrait), minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  gap: 1.1rem 0.9rem;
  container-type: size;
}

/* Handy im Querformat: Meldung in die Kopfzeile, damit Platz für die Buzzer bleibt. */
@media (max-height: 480px) {
  .message {
    min-height: 44px;
    margin-top: calc(-44px - 0.6rem);
    padding-inline: 7rem;
    font-size: 1.1rem;
    pointer-events: none;
  }
}

@media (orientation: landscape) {
  .grid {
    grid-template-columns: repeat(var(--landscape), minmax(0, 1fr));
  }
}

.buzzer {
  --depth: 12px;
  --max-text: 2.6rem;
  container-type: size;
  display: grid;
  place-items: center;
  min-width: 0;
  margin-bottom: var(--depth);
  padding: 0;
  border: 0;
  border-radius: min(24px, 5vh);
  background: var(--color);
  color: var(--text);
  box-shadow: 0 var(--depth) 0 color-mix(in srgb, var(--color) 62%, #000);
  font-weight: 800;
  line-height: 1.05;
  touch-action: none;
  transition:
    transform 0.05s,
    box-shadow 0.05s;
}

.single {
  place-items: center;
}

.single .buzzer {
  --depth: 26px;
  width: min(100cqw, 100cqh - 30px, 560px);
  aspect-ratio: 1;
  border-radius: 50%;
  --max-text: 5.5rem;
}

.buzzer span {
  max-width: 92cqw;
  font-size: clamp(0.7rem, min(135cqw / var(--longest), 78cqh / var(--words)), var(--max-text));
  overflow-wrap: anywhere;
}

.buzzer.pressed,
.buzzer:not(.off):active {
  transform: translateY(calc(var(--depth) - 3px));
  box-shadow: 0 3px 0 color-mix(in srgb, var(--color) 62%, #000);
}

.buzzer.pressed {
  outline: 4px solid #fff;
  outline-offset: 4px;
}

.buzzer.off {
  background: color-mix(in srgb, var(--color) 28%, #2b362f);
  box-shadow: 0 var(--depth) 0 #0d1410;
  color: #c3cdc5;
  cursor: not-allowed;
}

.center {
  display: grid;
  justify-items: center;
  gap: 1rem;
  max-width: 24rem;
  margin: auto;
  text-align: center;
}

.center .btn {
  color: var(--ink);
}

.center a {
  color: #fff;
}
</style>
