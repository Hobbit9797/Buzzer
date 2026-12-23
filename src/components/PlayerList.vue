<script setup lang="ts">
import type { Player } from '../lib/hostGame'

defineProps<{ players: Player[] }>()
const emit = defineEmits<{ remove: [id: string] }>()

function clockInfo(p: Player): string {
  if (!p.online) return 'Nicht verbunden'
  if (p.offset === null) return 'Uhr wird gemessen'
  const offset = Math.round(p.offset)
  const text =
    Math.abs(offset) < 1 ? 'Uhr geht genau' : `Uhr geht ${Math.abs(offset)} ms ${offset > 0 ? 'vor' : 'nach'}`
  return `${text}, Laufzeit ${Math.round(p.latency ?? 0)} ms`
}
</script>

<template>
  <section class="card" aria-labelledby="players-title">
    <h2 id="players-title">Spieler <span class="muted num">{{ players.filter((p) => p.online).length }}</span></h2>
    <p v-if="!players.length" class="muted">Noch niemand da. Code oder QR-Code zeigen.</p>
    <ul>
      <li v-for="p in players" :key="p.id">
        <span class="dot" :class="{ online: p.online }" aria-hidden="true"></span>
        <span class="info">
          <strong>{{ p.name }}</strong>
          <small class="muted num">{{ clockInfo(p) }}</small>
        </span>
        <button class="btn small" type="button" :aria-label="`${p.name} entfernen`" @click="emit('remove', p.id)">
          Entfernen
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
section {
  display: grid;
  gap: 0.75rem;
}

ul {
  display: grid;
  gap: 0.6rem;
}

li {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.info {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

small {
  display: block;
  font-size: 0.82rem;
}

.dot {
  flex: none;
  width: 10px;
  height: 10px;
  border: 2px solid #8b978f;
  border-radius: 50%;
}

.dot.online {
  border-color: var(--green);
  background: var(--green);
}
</style>
