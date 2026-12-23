import Peer from 'peerjs'
import { onScopeDispose, ref } from 'vue'
import type { HostGame, Link } from './hostGame'
import { peerIdFor, peerOptions } from './peer'
import { randomCode, randomId } from './random'
import { load, save } from './storage'

interface HostSession {
  code: string
  /** Weist diesen Browser gegenüber dem Vermittlungsserver als Besitzer des Codes aus. */
  token: string
}

export const loadHostSession = () => load<HostSession>(localStorage, 'host')
export const forgetHostSession = () => save(localStorage, 'host', null)

/** Macht das Spiel unter einem Code erreichbar und hält die Anmeldung am Vermittlungsserver aufrecht. */
export function useHostPeer(game: HostGame) {
  const stored = loadHostSession()
  const session = ref<HostSession>(stored ?? newSession())
  const status = ref<'connecting' | 'online' | 'offline'>('connecting')
  const problem = ref('')

  let peer: Peer | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let everOnline = false
  let codeTaken = 0
  let stopped = false

  function newSession(): HostSession {
    return { code: randomCode(), token: randomId() }
  }

  function recover() {
    if (stopped) return
    status.value = everOnline ? 'offline' : 'connecting'
    clearTimeout(retry)
    retry = setTimeout(() => {
      // Bestehende Spielerverbindungen überleben ein reconnect, deshalb nur im Notfall neu starten.
      if (peer && !peer.destroyed) peer.reconnect()
      else start()
    }, 2000)
  }

  function start() {
    save(localStorage, 'host', session.value)
    peer = new Peer(peerIdFor(session.value.code), { ...peerOptions(), token: session.value.token })
    peer.on('open', () => {
      everOnline = true
      codeTaken = 0
      problem.value = ''
      status.value = 'online'
    })
    peer.on('connection', (conn) => {
      const link: Link = {
        send: (message) => {
          if (conn.open) conn.send(message)
        },
        close: () => conn.close(),
      }
      conn.on('data', (data) => game.receive(link, data))
      conn.on('close', () => game.disconnect(link))
      conn.on('error', () => game.disconnect(link))
    })
    peer.on('error', (error) => {
      if (error.type === 'unavailable-id') {
        // Beim Fortsetzen kann der Server den alten Platz noch kurz belegt halten.
        if (!everOnline && (!stored || ++codeTaken >= 4)) session.value = newSession()
      } else if (error.type === 'browser-incompatible') {
        problem.value = 'Dieser Browser unterstützt kein WebRTC.'
      } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(error.type)) {
        problem.value = 'Der Vermittlungsserver ist nicht erreichbar. Neuer Versuch läuft.'
      }
    })
    peer.on('disconnected', recover)
    peer.on('close', recover)
  }

  start()
  onScopeDispose(() => {
    stopped = true
    clearTimeout(retry)
    peer?.destroy()
  })

  return { session, status, problem }
}
