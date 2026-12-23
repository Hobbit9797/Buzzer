<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import HomeView from './views/HomeView.vue'
import HostView from './views/HostView.vue'
import PlayerView from './views/PlayerView.vue'

const hash = ref(location.hash)
const update = () => (hash.value = location.hash)
window.addEventListener('hashchange', update)
onScopeDispose(() => window.removeEventListener('hashchange', update))

const joinCode = computed(() => hash.value.match(/^#\/join\/(\d{6})$/)?.[1])
</script>

<template>
  <HostView v-if="hash === '#/host'" />
  <PlayerView v-else-if="joinCode" :key="joinCode" :code="joinCode" />
  <HomeView v-else />
</template>
