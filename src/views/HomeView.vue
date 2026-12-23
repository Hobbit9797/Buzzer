<script setup lang="ts">
import { computed, ref } from 'vue'
import { unlockSound } from '../lib/sound'
import { forgetHostSession, loadHostSession } from '../lib/useHostPeer'

const code = ref('')
const digits = computed(() => code.value.replace(/\D/g, ''))
const previous = loadHostSession()

function join() {
  if (digits.value.length === 6) location.hash = `#/join/${digits.value}`
}

function host(resume: boolean) {
  if (!resume) forgetHostSession()
  unlockSound()
  location.hash = '#/host'
}
</script>

<template>
  <main>
    <h1>Buzzer</h1>
    <form @submit.prevent="join">
      <label for="code">Spielcode</label>
      <input
        id="code"
        v-model="code"
        class="field num"
        inputmode="numeric"
        autocomplete="off"
        maxlength="7"
        placeholder="123 456"
      />
      <button class="btn primary" :disabled="digits.length !== 6">Mitspielen</button>
    </form>
    <div class="host">
      <p>Du leitest das Spiel?</p>
      <button v-if="previous" class="btn" type="button" @click="host(true)">
        Spiel {{ previous.code.slice(0, 3) }} {{ previous.code.slice(3) }} fortsetzen
      </button>
      <button class="btn" type="button" @click="host(false)">Neues Spiel starten</button>
    </div>
  </main>
</template>

<style scoped>
main {
  display: grid;
  align-content: center;
  gap: 2rem;
  width: min(100% - 2.5rem, 24rem);
  min-height: 100dvh;
  margin-inline: auto;
  padding-block: 2rem;
}

h1 {
  font-size: clamp(4rem, 22vw, 6.5rem);
  font-weight: 800;
  letter-spacing: -0.04em;
  color: var(--red);
}

form,
.host {
  display: grid;
  gap: 0.6rem;
}

label {
  font-weight: 600;
}

#code {
  min-height: 68px;
  font-size: 2.2rem;
  font-weight: 700;
  text-align: center;
}

#code::placeholder {
  color: #a9b3ab;
}

form .btn {
  min-height: 56px;
  font-size: 1.15rem;
}

.host {
  padding-top: 1.5rem;
  border-top: 1px solid var(--line);
}
</style>
