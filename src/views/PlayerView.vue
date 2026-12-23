<script setup lang="ts">
import { ref } from 'vue'
import BuzzerBoard from '../components/BuzzerBoard.vue'
import { cleanName, MAX_NAME } from '../lib/protocol'
import { load, save } from '../lib/storage'

const props = defineProps<{ code: string }>()

const name = ref(load<string>(localStorage, 'name') ?? '')
const joined = ref(load<string>(sessionStorage, 'joined') === props.code && !!cleanName(name.value))

function join() {
  name.value = cleanName(name.value)
  if (!name.value) return
  save(localStorage, 'name', name.value)
  save(sessionStorage, 'joined', props.code)
  joined.value = true
}

function leave() {
  save(sessionStorage, 'joined', null)
  joined.value = false
}
</script>

<template>
  <BuzzerBoard v-if="joined" :code="code" :name="name" @leave="leave" />
  <main v-else>
    <form @submit.prevent="join">
      <p class="muted num">Spiel {{ code.slice(0, 3) }} {{ code.slice(3) }}</p>
      <label for="name">Wie heißt du?</label>
      <input id="name" v-model="name" class="field" :maxlength="MAX_NAME" autocomplete="nickname" autofocus />
      <button class="btn primary" :disabled="!cleanName(name)">Beitreten</button>
    </form>
    <a href="#/">Anderer Code</a>
  </main>
</template>

<style scoped>
main {
  display: grid;
  align-content: center;
  gap: 1.5rem;
  width: min(100% - 2.5rem, 24rem);
  min-height: 100dvh;
  margin-inline: auto;
}

form {
  display: grid;
  gap: 0.75rem;
}

label {
  font-size: 2rem;
  font-weight: 800;
  line-height: 1.1;
}

.field,
.btn {
  min-height: 56px;
  font-size: 1.2rem;
}

a {
  color: inherit;
  text-align: center;
}
</style>
