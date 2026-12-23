import { networkInterfaces } from 'node:os'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

/** Adresse dieses Rechners im lokalen Netz, damit der QR-Code im Dev-Betrieb auf Handys funktioniert. */
function lanAddress(): string {
  const candidates = Object.entries(networkInterfaces())
    .filter(([name]) => !/^(utun|tun|tap|bridge|vmnet|docker|veth)/.test(name))
    .flatMap(([, addresses]) => addresses ?? [])
  return candidates.find((a) => a.family === 'IPv4' && !a.internal)?.address ?? ''
}

export default defineConfig(({ command }) => ({
  // Relative Pfade: der Build läuft in jedem Unterordner eines statischen Hosters.
  base: './',
  plugins: [vue()],
  define: {
    __LAN_HOST__: JSON.stringify(command === 'serve' ? lanAddress() : ''),
  },
  test: { environment: 'node' },
}))
