<script setup lang="ts">
import { MAX_BUZZERS, MAX_LABEL, setBuzzerCount, type Scene } from '../lib/scenes'
import ToggleSwitch from './ToggleSwitch.vue'

// Die Szene gehört dem Spiel und wird hier direkt bearbeitet; Änderungen gelten sofort.
const scene = defineModel<Scene>({ required: true })
defineProps<{ live: boolean; canRemove: boolean; first: boolean; last: boolean }>()
const emit = defineEmits<{ move: [step: -1 | 1]; duplicate: []; remove: [] }>()

function confirmRemove() {
  if (confirm(`Szene „${scene.value.name}“ löschen?`)) emit('remove')
}
</script>

<template>
  <div class="editor">
    <label class="name">
      Name der Szene
      <input v-model="scene.name" class="field" maxlength="40" />
    </label>
    <p v-if="live" class="notice">Diese Szene läuft gerade. Änderungen sehen die Spieler sofort.</p>

    <div class="toggles">
      <ToggleSwitch v-model="scene.enabled" label="Buzzer aktiviert" hint="Hauptschalter für die ganze Szene" />
      <ToggleSwitch v-model="scene.lockAfterFirst" label="Nach dem ersten Buzzer sperren" />
      <ToggleSwitch
        v-model="scene.onePerPlayer"
        label="Nur ein Buzzer pro Spieler"
        hint="Sonst darf jeder alle Buzzer je einmal drücken"
      />
      <ToggleSwitch
        v-if="scene.onePerPlayer"
        v-model="scene.allowChange"
        label="Antwort änderbar"
        :hint="
          scene.lockAfterFirst
            ? 'Wirkt hier nicht: Nach dem ersten Buzzer ist alles gesperrt'
            : 'Ein anderer Buzzer ersetzt die Antwort, dann zählt die neue Zeit'
        "
      />
      <ToggleSwitch
        v-model="scene.showResult"
        label="Spielern das Ergebnis zeigen"
        hint="Wer zuerst war und welchen Platz sie haben"
      />
    </div>

    <div class="count">
      <span id="count-label">Anzahl Buzzer</span>
      <div class="stepper" role="group" aria-labelledby="count-label">
        <button
          class="btn"
          type="button"
          aria-label="Einen Buzzer weniger"
          :disabled="!scene.buzzers.length"
          @click="setBuzzerCount(scene, scene.buzzers.length - 1)"
        >
          −
        </button>
        <output class="num">{{ scene.buzzers.length }}</output>
        <button
          class="btn"
          type="button"
          aria-label="Ein Buzzer mehr"
          :disabled="scene.buzzers.length >= MAX_BUZZERS"
          @click="setBuzzerCount(scene, scene.buzzers.length + 1)"
        >
          +
        </button>
      </div>
    </div>

    <ul class="buzzers">
      <li v-for="(b, i) in scene.buzzers" :key="b.id">
        <input v-model="b.color" type="color" :aria-label="`Farbe von Buzzer ${i + 1}`" />
        <input
          v-model="b.label"
          class="field"
          :maxlength="MAX_LABEL"
          :aria-label="`Text von Buzzer ${i + 1}`"
          placeholder="Ohne Text"
        />
        <ToggleSwitch v-model="b.enabled" label="Aktiv" />
        <button
          class="btn small"
          type="button"
          :aria-label="`Buzzer ${i + 1} entfernen`"
          @click="scene.buzzers.splice(i, 1)"
        >
          Entfernen
        </button>
      </li>
    </ul>
    <p v-if="!scene.buzzers.length" class="muted">
      Ohne Buzzer dient die Szene als Pause: Die Spieler sehen nur einen Wartehinweis.
    </p>

    <div class="actions">
      <button class="btn small" type="button" :disabled="first" @click="emit('move', -1)">Nach vorn</button>
      <button class="btn small" type="button" :disabled="last" @click="emit('move', 1)">Nach hinten</button>
      <button class="btn small" type="button" @click="emit('duplicate')">Duplizieren</button>
      <button class="btn small" type="button" :disabled="!canRemove" @click="confirmRemove">Szene löschen</button>
    </div>
  </div>
</template>

<style scoped>
.editor {
  display: grid;
  gap: 1.1rem;
}

.name {
  display: grid;
  gap: 0.3rem;
  max-width: 26rem;
  font-weight: 600;
}

.name input {
  font-weight: 400;
}

.toggles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 0.8rem 1.5rem;
}

.count,
.stepper {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.count > span {
  font-weight: 600;
}

.stepper .btn {
  width: 44px;
  font-size: 1.3rem;
}

output {
  min-width: 1.6rem;
  font-size: 1.3rem;
  font-weight: 700;
  text-align: center;
}

.buzzers {
  display: grid;
  gap: 0.5rem;
}

.buzzers li {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.75rem;
}

input[type='color'] {
  width: 52px;
  height: 44px;
  padding: 3px;
  border: 1px solid #8b978f;
  border-radius: 10px;
  background: #fff;
  cursor: pointer;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

@media (max-width: 560px) {
  .buzzers li {
    grid-template-columns: 52px minmax(0, 1fr) auto;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid var(--line);
  }

  .buzzers .field {
    grid-column: 2 / -1;
  }

  .buzzers .toggle {
    grid-column: 1 / 3;
  }
}
</style>
