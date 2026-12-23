import Peer, { type DataConnection } from 'peerjs'
import { computed, onScopeDispose, ref } from 'vue'
import { pressTime } from './clock'
import { peerIdFor, peerOptions } from './peer'
import type { BuzzMessage, HostMessage, PlayerMessage, PlayerState } from './protocol'
import { randomId } from './random'
import { load, save } from './storage'

const STALE_AFTER = 7000
const CONNECT_TIMEOUT = 12000
const RETRY_DELAY = 1500

/** Pro Tab gespeichert: Neuladen behält die Identität, ein zweiter Tab ist ein zweiter Spieler. */
function playerId(): string {
  const id = load<string>(sessionStorage, 'playerId') ?? randomId()
  save(sessionStorage, 'playerId', id)
  return id
}

export type PlayerStatus = 'connecting' | 'connected' | 'reconnecting' | 'not-found' | 'kicked'

export function usePlayer(code: string, name: string) {
  const id = playerId()
  const status = ref<PlayerStatus>('connecting')
  const failedAttempts = ref(0)
  const state = ref<PlayerState | null>(null)
  /** Gedrückt, aber vom Spielleiter noch nicht bestätigt. */
  const pending = ref<BuzzMessage[]>([])
  const tooLate = ref(false)

  let peer: Peer | undefined
  let conn: DataConnection | undefined
  let attemptStarted = 0
  let lastHeard = 0
  let retry: ReturnType<typeof setTimeout> | undefined

  const finished = () => status.value === 'not-found' || status.value === 'kicked'
  const pressed = computed(() => {
    const all = [...(state.value?.pressed ?? []), ...pending.value]
    // Bei änderbarer Antwort gilt nur die letzte.
    return new Set((state.value?.allowChange ? all.slice(-1) : all).map((b) => b.buzzerId))
  })

  function send(message: PlayerMessage) {
    if (conn?.open) conn.send(message)
  }

  function close() {
    clearTimeout(retry)
    const old = peer
    peer = undefined
    conn = undefined
    old?.destroy()
  }

  function connect() {
    close()
    if (finished()) return
    attemptStarted = Date.now()
    const current = new Peer(peerOptions())
    peer = current
    const isCurrent = () => peer === current

    current.on('open', () => {
      if (!isCurrent() || conn) return
      // reliable heißt auch: in Reihenfolge. Darauf verlässt sich die Auswertung.
      const c = current.connect(peerIdFor(code), { reliable: true, serialization: 'json' })
      conn = c
      c.on('open', () => {
        if (!isCurrent()) return
        lastHeard = Date.now()
        send({ t: 'hello', playerId: id, name })
      })
      c.on('data', (data) => isCurrent() && receive(data as HostMessage))
      c.on('close', () => isCurrent() && reconnect())
      c.on('error', () => isCurrent() && reconnect())
    })
    current.on('error', (error) => {
      if (!isCurrent()) return
      if (error.type === 'peer-unavailable' && !state.value) {
        status.value = 'not-found'
        close()
      } else if (!conn?.open) reconnect()
      // Steht die Verbindung zum Spielleiter schon, ist der Vermittlungsserver egal.
    })
  }

  function reconnect() {
    failedAttempts.value++
    if (state.value) status.value = 'reconnecting'
    close()
    retry = setTimeout(connect, RETRY_DELAY)
  }

  function receive(message: HostMessage) {
    lastHeard = Date.now()
    if (message.t === 'ping') {
      send({ t: 'pong', sent: message.sent, clock: Date.now() })
    } else if (message.t === 'state') {
      if (message.state.round !== state.value?.round) tooLate.value = false
      state.value = message.state
      const { round, allowChange, pressed: confirmed } = message.state
      pending.value = pending.value.filter(
        (b) =>
          b.round === round &&
          !confirmed.some((c) => c.id === b.id || (allowChange && c.at >= b.at)),
      )
      if (status.value !== 'connected') {
        status.value = 'connected'
        failedAttempts.value = 0
        // Während der Unterbrechung gedrückt: mit dem ursprünglichen Zeitstempel nachreichen.
        pending.value.forEach((b) => send({ ...b }))
      }
    } else if (message.t === 'rejected') {
      if (pending.value.some((b) => b.id === message.id)) tooLate.value = true
      pending.value = pending.value.filter((b) => b.id !== message.id)
    } else if (message.t === 'kicked') {
      status.value = 'kicked'
      close()
    }
  }

  function canPress(buzzerId: string): boolean {
    const s = state.value
    if (!s?.open || pressed.value.has(buzzerId)) return false
    if (s.onePerPlayer && !s.allowChange && pressed.value.size) return false
    return s.buzzers.some((b) => b.id === buzzerId && b.enabled)
  }

  function press(buzzerId: string, event: Event) {
    const at = pressTime(event)
    if (!canPress(buzzerId)) return
    const buzz: BuzzMessage = { t: 'buzz', id: randomId(), round: state.value!.round, buzzerId, at }
    send(buzz)
    pending.value.push(buzz)
    tooLate.value = false
    navigator.vibrate?.(60)
  }

  function checkConnection() {
    if (finished() || !peer) return
    const silentFor = Date.now() - lastHeard
    if (status.value === 'connected' ? silentFor > STALE_AFTER : Date.now() - attemptStarted > CONNECT_TIMEOUT) {
      reconnect()
    }
  }

  // Handys frieren Seiten im Hintergrund ein; beim Zurückkehren sofort prüfen.
  const onVisible = () => document.visibilityState === 'visible' && checkConnection()
  const onPageHide = () => close()
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) connect()
  }
  const watchdog = setInterval(checkConnection, 1000)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
  connect()

  onScopeDispose(() => {
    clearInterval(watchdog)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('pagehide', onPageHide)
    window.removeEventListener('pageshow', onPageShow)
    close()
  })

  return { status, failedAttempts, state, pressed, pending, tooLate, canPress, press }
}
