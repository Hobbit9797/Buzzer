<script setup lang="ts">
import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import JoinCard from '../components/JoinCard.vue'
import PlayerList from '../components/PlayerList.vue'
import RankingList from '../components/RankingList.vue'
import SceneEditor from '../components/SceneEditor.vue'
import ToggleSwitch from '../components/ToggleSwitch.vue'
import { createHostGame } from '../lib/hostGame'
import { createScene, defaultScenes, duplicateScene, parseScenes } from '../lib/scenes'
import { playBuzz, unlockSound } from '../lib/sound'
import { load, save } from '../lib/storage'
import { useHostPeer } from '../lib/useHostPeer'
import { useWakeLock } from '../lib/wakeLock'

const settings = reactive({
  useClockSync: true,
  sound: true,
  ...load<{ useClockSync: boolean; sound: boolean }>(localStorage, 'settings'),
})
watch(settings, (s) => save(localStorage, 'settings', s))

const stored = parseScenes(load(localStorage, 'scenes'))
const game = createHostGame({
  scenes: stored.length ? stored : defaultScenes(),
  settings,
  activeSceneId: load<string>(localStorage, 'activeScene'),
  onFirstBuzz: () => settings.sound && playBuzz(),
})
const { scenes, scene, activeSceneId, players, ranking, open, locked, settled, corrected } = game
onScopeDispose(game.dispose)
watch(scenes, (s) => save(localStorage, 'scenes', s), { deep: true, immediate: true })

watch(activeSceneId, (id) => save(localStorage, 'activeScene', id))

const { session, status, problem } = useHostPeer(game)
useWakeLock()

const editedId = ref(activeSceneId.value)
const editedIndex = computed(() => Math.max(0, scenes.findIndex((s) => s.id === editedId.value)))

const headline = computed(() => {
  if (!scene.value.buzzers.length) return 'Pause: keine Buzzer in dieser Szene'
  if (ranking.value.length) return settled.value ? '' : 'Wird ausgewertet …'
  return open.value ? 'Buzzer frei, warte auf den ersten …' : 'Buzzer sind deaktiviert'
})

function addScene() {
  const added = createScene(`Szene ${scenes.length + 1}`)
  scenes.push(added)
  editedId.value = added.id
}

function duplicate() {
  const copy = duplicateScene(scenes[editedIndex.value]!)
  scenes.splice(editedIndex.value + 1, 0, copy)
  editedId.value = copy.id
}

function move(step: -1 | 1) {
  const index = editedIndex.value
  const [moved] = scenes.splice(index, 1)
  scenes.splice(index + step, 0, moved!)
}

function onKey(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  const typing = target.matches('input:not([type=checkbox]), textarea, select') || target.closest('dialog')
  if (typing || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
  if (event.key === 'n') game.newRound()
  else if (event.key === 'a') scene.value.enabled = !scene.value.enabled
  else if (/^[1-9]$/.test(event.key)) {
    const target = scenes[Number(event.key) - 1]
    if (target) game.activateScene(target.id)
  }
}
window.addEventListener('keydown', onKey)
window.addEventListener('pointerdown', unlockSound, { once: true })
onScopeDispose(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('pointerdown', unlockSound)
})
</script>

<template>
  <div class="host">
    <header>
      <h1>Spielleitung</h1>
      <p role="status" class="status" :class="status">
        {{ { connecting: 'Spiel wird eröffnet …', online: 'Beitritt offen', offline: 'Beitritt unterbrochen' }[status] }}
      </p>
      <a class="btn small" href="#/">Zur Startseite</a>
    </header>
    <p v-if="problem" class="notice" role="alert">
      {{ problem }} Bereits verbundene Spieler können weiterspielen.
    </p>

    <main>
      <section class="card live" aria-labelledby="live-title">
        <h2 id="live-title" class="sr-only">Laufende Runde</h2>
        <div class="scenes" role="group" aria-label="Szene wechseln">
          <button
            v-for="(s, i) in scenes"
            :key="s.id"
            class="btn"
            :class="{ active: s.id === activeSceneId }"
            type="button"
            :aria-pressed="s.id === activeSceneId"
            @click="game.activateScene(s.id)"
          >
            <kbd v-if="i < 9">{{ i + 1 }}</kbd>
            {{ s.name || 'Ohne Namen' }}
          </button>
        </div>

        <div class="result" aria-live="polite">
          <p v-if="headline" class="headline">{{ headline }}</p>
          <RankingList v-if="settled && ranking.length" :ranking="ranking" />
          <p v-if="corrected" class="notice">
            Reihenfolge korrigiert: Ein früher gedrückter Buzzer kam wegen einer langsamen Verbindung erst später an.
          </p>
        </div>

        <div class="controls">
          <button class="btn primary" type="button" @click="game.newRound()">Neue Runde <kbd>N</kbd></button>
          <button class="btn" type="button" @click="scene.enabled = !scene.enabled">
            {{ scene.enabled ? 'Buzzer deaktivieren' : 'Buzzer aktivieren' }} <kbd>A</kbd>
          </button>
          <span v-if="locked" class="muted">Gesperrt nach dem ersten Buzzer</span>
          <span v-else-if="ranking.length && !scene.enabled" class="muted">Buzzer sind deaktiviert</span>
        </div>
      </section>

      <section class="card" aria-labelledby="edit-title">
        <h2 id="edit-title">Szenen einrichten</h2>
        <div class="scenes" role="group" aria-label="Szene zum Bearbeiten wählen">
          <button
            v-for="s in scenes"
            :key="s.id"
            class="btn small"
            :class="{ active: s.id === scenes[editedIndex]!.id }"
            type="button"
            :aria-pressed="s.id === scenes[editedIndex]!.id"
            @click="editedId = s.id"
          >
            {{ s.name || 'Ohne Namen' }}
          </button>
          <button class="btn small" type="button" @click="addScene">+ Neue Szene</button>
        </div>
        <SceneEditor
          v-model="scenes[editedIndex]!"
          :live="scenes[editedIndex]!.id === activeSceneId"
          :can-remove="scenes.length > 1"
          :first="editedIndex === 0"
          :last="editedIndex === scenes.length - 1"
          @move="move"
          @duplicate="duplicate"
          @remove="game.removeScene(scenes[editedIndex]!.id)"
        />
      </section>
    </main>

    <aside>
      <JoinCard :code="session.code" />
      <PlayerList :players="players" @remove="game.removePlayer" />
      <section class="card settings" aria-labelledby="settings-title">
        <h2 id="settings-title">Einstellungen</h2>
        <ToggleSwitch v-model="settings.sound" label="Ton beim ersten Buzzer" />
        <ToggleSwitch
          v-model="settings.useClockSync"
          label="Uhren der Geräte abgleichen"
          hint="Rechnet heraus, dass Handyuhren vor- oder nachgehen. Aus: Es zählt der unveränderte Zeitstempel des Geräts."
        />
      </section>
    </aside>
  </div>
</template>

<style scoped>
.host {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 1.25rem;
  max-width: 1280px;
  margin-inline: auto;
  padding: 1.25rem;
}

header,
.host > .notice {
  grid-column: 1 / -1;
}

header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}

header .btn {
  margin-left: auto;
}

.status {
  font-weight: 600;
  color: var(--ink-soft);
}

.status.online {
  color: var(--green);
}

.status.offline {
  color: var(--red-dark);
}

main,
aside,
main > section,
.settings {
  display: grid;
  align-content: start;
  gap: 1.25rem;
}

.settings {
  gap: 0.8rem;
}

.scenes,
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.scenes .active {
  background: var(--ink);
  border-color: var(--ink);
  color: #fff;
}

.result {
  display: grid;
  align-content: center;
  gap: 0.75rem;
  min-height: 210px;
}

.headline {
  font-size: clamp(1.4rem, 3vw, 2rem);
  font-weight: 700;
  text-align: center;
  color: var(--ink-soft);
}

.controls .btn {
  min-height: 52px;
  padding-inline: 1.25rem;
}

kbd {
  padding: 0 0.4rem;
  border: 1px solid currentColor;
  border-radius: 5px;
  font: inherit;
  font-size: 0.78rem;
  opacity: 0.7;
}

@media (hover: none) {
  kbd {
    display: none;
  }
}

@media (max-width: 900px) {
  .host {
    grid-template-columns: minmax(0, 1fr);
    padding: 0.75rem;
  }
}
</style>
