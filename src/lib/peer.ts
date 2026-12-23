import type { PeerOptions } from 'peerjs'

export const peerIdFor = (code: string) => `gameshow-buzzer-${code}`

/** Ohne Konfiguration wird der kostenlose Vermittlungsserver von PeerJS benutzt. */
export function peerOptions(): PeerOptions {
  const env = import.meta.env
  const options: PeerOptions = {}
  if (env.VITE_PEER_HOST) {
    options.host = env.VITE_PEER_HOST
    options.port = Number(env.VITE_PEER_PORT || 443)
    options.path = env.VITE_PEER_PATH || '/'
    options.secure = env.VITE_PEER_SECURE !== 'false'
  }
  if (env.VITE_ICE_SERVERS) options.config = { iceServers: JSON.parse(env.VITE_ICE_SERVERS) }
  return options
}
