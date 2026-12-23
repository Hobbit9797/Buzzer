<script setup lang="ts">
import type { RankedBuzz } from '../lib/ranking'
import { readableText } from '../lib/scenes'

defineProps<{ ranking: RankedBuzz[] }>()

function clockTime(ms: number): string {
  const d = new Date(ms)
  return `${d.toLocaleTimeString('de-DE')},${String(d.getMilliseconds()).padStart(3, '0')}`
}
</script>

<template>
  <ol class="ranking">
    <li v-for="b in ranking" :key="b.id" :class="{ first: b.place === 1 }">
      <span class="place num">{{ b.place }}</span>
      <span class="who">
        <strong>{{ b.playerName }}</strong>
        <small v-if="b.changed">Antwort geändert</small>
        <small v-if="b.tooClose">
          {{ b.gap && b.place > 1 ? 'Sehr knapp: Abstand liegt innerhalb der Messgenauigkeit' : 'Gleichzeitig gedrückt' }}
        </small>
      </span>
      <span class="chip" :style="{ background: b.buzzerColor, color: readableText(b.buzzerColor) }">
        {{ b.buzzerLabel || 'Buzzer' }}
      </span>
      <span class="time num" :title="`Zeitstempel des Geräts: ${b.deviceTime}`">
        <b>{{ b.place === 1 ? 'Erster' : `+${b.gap} ms` }}</b>
        <small>{{ clockTime(b.time) }}</small>
      </span>
    </li>
  </ol>
</template>

<style scoped>
.ranking {
  display: grid;
  gap: 0.4rem;
}

li {
  display: grid;
  grid-template-columns: 2.2rem minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.75rem;
  padding: 0.55rem 0.9rem;
  border-radius: 10px;
  background: var(--paper);
}

.first {
  padding-block: 1rem;
  background: var(--ink);
  color: #fff;
}

.place {
  font-size: 1.3rem;
  font-weight: 800;
}

.first strong {
  font-size: clamp(1.5rem, 4vw, 2.4rem);
  line-height: 1.1;
}

.who {
  overflow-wrap: anywhere;
}

small {
  display: block;
  font-size: 0.82rem;
  opacity: 0.8;
}

.chip {
  max-width: 11rem;
  padding: 0.2rem 0.65rem;
  border-radius: 8px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.time {
  min-width: 6.5rem;
  text-align: right;
}

@media (max-width: 560px) {
  li {
    grid-template-columns: 1.6rem minmax(0, 1fr) auto;
  }

  .chip {
    grid-column: 2;
    justify-self: start;
  }

  .time {
    grid-area: 1 / 3;
  }
}
</style>
