<script setup lang="ts">
import QRCode from 'qrcode'
import { computed, ref, watch } from 'vue'

const props = defineProps<{ code: string }>()

const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
const unreachable = isLocal && !__LAN_HOST__
const base = computed(() => {
  const url = new URL(location.href)
  if (isLocal && __LAN_HOST__) url.hostname = __LAN_HOST__
  url.hash = ''
  url.search = ''
  return url.href
})
const joinUrl = computed(() => `${base.value}#/join/${props.code}`)
const prettyCode = computed(() => `${props.code.slice(0, 3)} ${props.code.slice(3)}`)
const qr = ref('')
const dialog = ref<HTMLDialogElement>()

watch(
  joinUrl,
  async (url) => {
    qr.value = await QRCode.toDataURL(url, { width: 900, margin: 1, color: { dark: '#17211b' } })
  },
  { immediate: true },
)
</script>

<template>
  <section class="card join" aria-labelledby="join-title">
    <h2 id="join-title">Mitspielen</h2>
    <button class="qr" type="button" @click="dialog?.showModal()">
      <img v-if="qr" :src="qr" alt="QR-Code zum Beitreten" width="900" height="900" />
      <span class="btn small">Groß anzeigen</span>
    </button>
    <p class="code num">{{ prettyCode }}</p>
    <p class="muted url">{{ base }}</p>
    <p v-if="unreachable" class="notice">
      Über „localhost“ kommen andere Geräte nicht hierher. Öffne diese Seite über die Netzwerkadresse
      deines Rechners.
    </p>

    <dialog ref="dialog" @click="dialog?.close()">
      <img v-if="qr" :src="qr" alt="QR-Code zum Beitreten" width="900" height="900" />
      <p class="code num">{{ prettyCode }}</p>
      <p class="url">{{ base }}</p>
      <button class="btn" type="button">Schließen</button>
    </dialog>
  </section>
</template>

<style scoped>
.join {
  display: grid;
  justify-items: center;
  gap: 0.6rem;
  text-align: center;
}

.qr {
  display: grid;
  justify-items: center;
  gap: 0.5rem;
  padding: 0;
  border: 0;
  background: none;
}

.qr img {
  width: min(210px, 60vw);
  height: auto;
}

.code {
  font-size: 2.6rem;
  font-weight: 800;
  line-height: 1;
}

.url {
  font-size: 0.9rem;
  overflow-wrap: anywhere;
}

dialog {
  width: min(94vw, 720px);
  max-height: 96dvh;
  padding: 1.5rem;
  border: 0;
  border-radius: var(--radius);
  color: var(--ink);
  text-align: center;
}

dialog img {
  width: min(100%, 58dvh);
  height: auto;
}

dialog .code {
  font-size: clamp(3rem, 14vw, 6rem);
}

dialog .url {
  margin: 0.75rem 0;
  font-size: 1.2rem;
}

dialog::backdrop {
  background: rgb(23 33 27 / 0.85);
}
</style>
