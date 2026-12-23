import { computed, effectScope, reactive, ref, watch, watchEffect } from 'vue'
import { ClockSync } from './clock'
import { parsePlayerMessage, type BuzzMessage, type HostMessage, type PlayerState } from './protocol'
import { rankBuzzes, syncedTime, type Buzz } from './ranking'
import type { Scene } from './scenes'

/** Verbindung zu einem Spielergerät. Nachrichten müssen in Sendereihenfolge ankommen. */
export interface Link {
  send(message: HostMessage): void
  close(): void
}

export interface Player {
  id: string
  name: string
  online: boolean
  /** Abweichung der Geräteuhr in ms; null, solange noch nicht gemessen. */
  offset: number | null
  latency: number | null
}

interface Session {
  link: Link
  clock: ClockSync
  lastSeen: number
  /** Bis zu diesem Zeitpunkt (Uhr des Spielleiters) sind alle Buzzer dieses Spielers sicher eingetroffen. */
  heardUntil: number
}

const PING_INTERVAL = 2000
const OFFLINE_AFTER = 7000
const JOIN_PINGS = 8
const JOIN_PING_INTERVAL = 100
const SETTLE_INTERVAL = 40
/** So lange wird höchstens auf langsame Geräte gewartet, bevor ein Ergebnis angezeigt wird. */
export const SETTLE_TIMEOUT = 1500

/**
 * Das komplette Spiel auf Seite des Spielleiters, unabhängig von PeerJS.
 * `scenes` und `settings` gehören dem Aufrufer und dürfen direkt verändert werden.
 */
export function createHostGame(options: {
  scenes: Scene[]
  settings: { useClockSync: boolean }
  activeSceneId?: string | null
  onFirstBuzz?: () => void
}) {
  const { settings } = options
  const now = () => Date.now()
  const scope = effectScope(true)

  const scenes = reactive(options.scenes) as Scene[]
  const activeSceneId = ref((scenes.find((s) => s.id === options.activeSceneId) ?? scenes[0])?.id ?? '')
  const players = reactive<Player[]>([])
  const buzzes = ref<Buzz[]>([])
  const round = ref(now())
  const locked = ref(false)
  const settled = ref(true)
  /** Ein verspätet eingetroffener Buzzer hat den ersten Platz nachträglich geändert. */
  const corrected = ref(false)

  const sessions = new Map<string, Session>()
  const playerByLink = new Map<Link, Player>()
  const lastSent = new Map<string, string>()
  /** Seit wann ein Buzzer zu ist. Wer vorher gedrückt hat, zählt auch bei späterer Ankunft. */
  const closedSince = new Map<string, number>()
  const timers = new Set<ReturnType<typeof setInterval>>()
  let settleTimer: ReturnType<typeof setInterval> | undefined
  let settleDeadline = 0

  const scene = computed(() => scenes.find((s) => s.id === activeSceneId.value) ?? scenes[0]!)
  const open = computed(() => scene.value.enabled && !locked.value)
  const ranking = scope.run(() => computed(() => rankBuzzes(buzzes.value, settings.useClockSync)))!

  // --- Runde ---------------------------------------------------------------

  function trackClosedBuzzers(since: number) {
    for (const b of scene.value.buzzers) {
      if (scene.value.enabled && b.enabled) closedSince.delete(b.id)
      else if (!closedSince.has(b.id)) closedSince.set(b.id, since)
    }
  }

  function newRound() {
    stopSettling()
    // Eindeutig auch über ein Neuladen hinweg, damit alte Buzzer nie in eine neue Runde rutschen.
    round.value = Math.max(round.value + 1, now())
    buzzes.value = []
    locked.value = false
    settled.value = true
    corrected.value = false
    closedSince.clear()
    trackClosedBuzzers(-Infinity)
  }

  function activateScene(id: string) {
    if (id === activeSceneId.value || !scenes.some((s) => s.id === id)) return
    activeSceneId.value = id
    newRound()
  }

  function removeScene(id: string) {
    const index = scenes.findIndex((s) => s.id === id)
    if (index < 0 || scenes.length === 1) return
    if (id === activeSceneId.value) activateScene(scenes[index === 0 ? 1 : index - 1]!.id)
    scenes.splice(index, 1)
  }

  // --- Buzzern -------------------------------------------------------------

  function onBuzz(player: Player, session: Session, message: BuzzMessage) {
    if (buzzes.value.some((b) => b.id === message.id)) return // nach Verbindungsabbruch erneut gesendet
    const clock = session.clock.best ?? { offset: 0, error: 0 }
    const pressedAt = message.at - clock.offset
    const buzzer = scene.value.buzzers.find((b) => b.id === message.buzzerId)
    const own = buzzes.value.filter((b) => b.playerId === player.id)
    // Bisherige Antwort, die dieser Buzzer ersetzt. Nach dem Sperren wird nichts mehr geändert.
    const replaced =
      scene.value.onePerPlayer && scene.value.allowChange && !locked.value ? own[0] : undefined
    const valid =
      message.round === round.value &&
      !!buzzer &&
      pressedAt <= (closedSince.get(buzzer.id) ?? Infinity) &&
      (!!replaced || !own.some((b) => scene.value.onePerPlayer || b.buzzerId === buzzer.id))
    // Von einer neueren Antwort längst überholt.
    if (valid && replaced && message.at <= replaced.deviceTime) return
    if (!valid) {
      session.link.send({ t: 'rejected', id: message.id })
      return
    }

    const winnerBefore = ranking.value[0]?.id
    if (replaced) buzzes.value.splice(buzzes.value.indexOf(replaced), 1)
    buzzes.value.push({
      id: message.id,
      playerId: player.id,
      playerName: player.name,
      buzzerId: buzzer.id,
      buzzerLabel: buzzer.label,
      buzzerColor: buzzer.color,
      deviceTime: message.at,
      clockOffset: clock.offset,
      clockError: clock.error,
      changed: !!replaced,
    })
    if (!winnerBefore) {
      if (scene.value.lockAfterFirst) locked.value = true
      options.onFirstBuzz?.()
      startSettling()
    } else if (settled.value && ranking.value[0]!.id !== winnerBefore) {
      // Hat der Erste seine Antwort geändert, steht der neue Erste noch nicht sicher fest.
      if (replaced) startSettling()
      else corrected.value = true
    }
  }

  // --- Auswertung ----------------------------------------------------------
  // Der erste eingetroffene Buzzer muss nicht der früheste sein. Weil Nachrichten eines
  // Geräts in Reihenfolge ankommen, steht das Ergebnis fest, sobald jedes Gerät einen Ping
  // beantwortet hat, der nach dem frühesten Buzzer lag. Meist dauert das nur wenige ms.

  function pendingSessions(): Session[] {
    const first = Math.min(...buzzes.value.map(syncedTime))
    return players
      .filter((p) => p.online && p.offset !== null)
      .map((p) => sessions.get(p.id)!)
      .filter((s) => s.heardUntil <= first)
  }

  function startSettling() {
    stopSettling()
    settled.value = false
    settleDeadline = now() + SETTLE_TIMEOUT
    settleTimer = setInterval(() => settle(true), SETTLE_INTERVAL)
    settle(true)
  }

  function settle(ping: boolean) {
    if (settled.value) return
    const pending = pendingSessions()
    if (!pending.length || now() >= settleDeadline) {
      stopSettling()
      settled.value = true
    } else if (ping) {
      pending.forEach(sendPing)
    }
  }

  function stopSettling() {
    clearInterval(settleTimer)
  }

  // --- Verbindungen --------------------------------------------------------

  function sendPing(session: Session) {
    session.link.send({ t: 'ping', sent: now() })
  }

  function uniqueName(name: string, self?: Player): string {
    const taken = (n: string) =>
      players.some((p) => p !== self && p.name.toLowerCase() === n.toLowerCase())
    if (!taken(name)) return name
    let i = 2
    while (taken(`${name} ${i}`)) i++
    return `${name} ${i}`
  }

  function onHello(link: Link, playerId: string, name: string) {
    let player = players.find((p) => p.id === playerId)
    if (!player) {
      // Gleicher Name, alte Verbindung weg: derselbe Mensch in einem neuen Tab.
      player = players.find((p) => !p.online && p.name.toLowerCase() === name.toLowerCase())
      if (player) {
        const oldId = player.id
        sessions.delete(oldId)
        buzzes.value.forEach((b) => {
          if (b.playerId === oldId) b.playerId = playerId
        })
        player.id = playerId
      }
    }
    if (!player) {
      players.push({ id: playerId, name: '', online: false, offset: null, latency: null })
      player = players[players.length - 1]!
    }
    const previous = sessions.get(playerId)
    if (previous && previous.link !== link) {
      playerByLink.delete(previous.link)
      previous.link.close()
    }
    player.name = uniqueName(name, player)
    player.online = true
    player.offset = null // Zustand erst senden, wenn die Uhr gemessen ist
    lastSent.delete(playerId)
    const session: Session = { link, clock: new ClockSync(), lastSeen: now(), heardUntil: -Infinity }
    sessions.set(playerId, session)
    playerByLink.set(link, player)

    let left = JOIN_PINGS
    const timer = setInterval(() => {
      if (--left <= 0 || sessions.get(playerId) !== session) {
        clearInterval(timer)
        timers.delete(timer)
        return
      }
      sendPing(session)
    }, JOIN_PING_INTERVAL)
    timers.add(timer)
    sendPing(session)
  }

  function receive(link: Link, data: unknown) {
    const message = parsePlayerMessage(data)
    if (!message) return
    if (message.t === 'hello') return onHello(link, message.playerId, message.name)
    const player = playerByLink.get(link)
    const session = player && sessions.get(player.id)
    if (!player || !session) return
    session.lastSeen = now()
    if (message.t === 'buzz') return onBuzz(player, session, message)

    session.clock.add(message.sent, message.clock, now())
    const best = session.clock.best
    if (!best) return
    player.offset = best.offset
    player.latency = best.error * 2
    session.heardUntil = message.clock - best.offset
    settle(false)
  }

  function disconnect(link: Link) {
    const player = playerByLink.get(link)
    if (!player) return
    playerByLink.delete(link)
    player.online = false
    settle(false)
  }

  function removePlayer(id: string) {
    const index = players.findIndex((p) => p.id === id)
    if (index < 0) return
    const session = sessions.get(id)
    if (session && players[index]!.online) {
      session.link.send({ t: 'kicked' })
      playerByLink.delete(session.link)
      // Kurz warten, damit die Nachricht vor dem Schließen noch rausgeht.
      setTimeout(() => session.link.close(), 300)
    }
    sessions.delete(id)
    players.splice(index, 1)
    settle(false)
  }

  function heartbeat() {
    for (const player of players) {
      if (!player.online) continue
      const session = sessions.get(player.id)!
      if (now() - session.lastSeen > OFFLINE_AFTER) {
        disconnect(session.link)
        session.link.close()
      } else sendPing(session)
    }
  }

  // --- Zustand verteilen ---------------------------------------------------

  function stateFor(player: Player): PlayerState {
    const own = ranking.value.find((b) => b.playerId === player.id)
    return {
      name: player.name,
      round: round.value,
      open: open.value,
      onePerPlayer: scene.value.onePerPlayer,
      allowChange: scene.value.onePerPlayer && scene.value.allowChange,
      buzzers: scene.value.buzzers.map((b) => ({ ...b })),
      pressed: buzzes.value
        .filter((b) => b.playerId === player.id)
        .map((b) => ({ id: b.id, buzzerId: b.buzzerId, at: b.deviceTime })),
      result:
        scene.value.showResult && settled.value && ranking.value.length
          ? {
              winners: ranking.value.filter((b) => b.place === 1).map((b) => b.playerName),
              place: own?.place ?? null,
              gap: own?.gap ?? null,
            }
          : null,
    }
  }

  scope.run(() => {
    watch(scene, () => trackClosedBuzzers(now()), { deep: true, flush: 'sync' })
    watchEffect(() => {
      for (const player of players) {
        if (!player.online || player.offset === null) continue
        const state = stateFor(player)
        const json = JSON.stringify(state)
        if (lastSent.get(player.id) === json) continue
        lastSent.set(player.id, json)
        sessions.get(player.id)?.link.send({ t: 'state', state })
      }
    })
  })
  timers.add(setInterval(heartbeat, PING_INTERVAL))
  newRound()

  function dispose() {
    stopSettling()
    timers.forEach(clearInterval)
    scope.stop()
  }

  return {
    scenes, scene, activeSceneId, players, ranking, open, locked, settled, corrected,
    receive, disconnect, newRound, activateScene, removeScene, removePlayer, dispose,
  }
}

export type HostGame = ReturnType<typeof createHostGame>
