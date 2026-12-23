<script setup lang="ts">
defineProps<{ label: string; hint?: string }>()
const on = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="toggle">
    <input v-model="on" type="checkbox" role="switch" />
    <span class="track" aria-hidden="true"></span>
    <span>
      {{ label }}
      <small v-if="hint" class="muted">{{ hint }}</small>
    </span>
  </label>
</template>

<style scoped>
.toggle {
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  cursor: pointer;
}

input {
  position: absolute;
  opacity: 0;
}

.track {
  flex: none;
  width: 42px;
  height: 24px;
  border-radius: 12px;
  background: #8b978f;
  transition: background 0.15s;
}

.track::after {
  content: '';
  display: block;
  width: 18px;
  height: 18px;
  margin: 3px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s;
}

input:checked + .track {
  background: var(--green);
}

input:checked + .track::after {
  transform: translateX(18px);
}

input:focus-visible + .track {
  outline: 3px solid #1f6fd6;
  outline-offset: 2px;
}

small {
  display: block;
  font-size: 0.85rem;
}
</style>
