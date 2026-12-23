import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { createHostGame, SETTLE_TIMEOUT, type HostGame, type Link } from '../src/lib/hostGame'
import type { HostMessage, PlayerState } from '../src/lib/protocol'
import { createBuzzer, createScene, type Scene } from '../src/lib/scenes'

const START = 1_800_000_000_000
let game: HostGame
let settings: { useClockSync: boolean }

/** Spielergerät mit eigener Uhr und eigener Leitung (Hin- und Rückweg je `latency` ms). */
class Device {
  state: PlayerState | null = null
  rejected: string[] = []
  kicked = false
  answersPings = true
  private lastArrival = 0
  private count = 0
  private link: Link

  constructor(public name: string, public clockAhead: number, public latency: number, public id = name) {
    this.link = {
      send: (m) => void setTimeout(() => this.receive(structuredClone(m)), this.latency),
      close: () => {},
    }
    this.send({ t: 'hello', playerId: id, name })
  }

  clock = () => Date.now() + this.clockAhead

  send(message: unknown) {
    // Zuverlässiger Kanal: Nachrichten überholen sich nicht.
    const arrival = Math.max(this.lastArrival, Date.now() + this.latency)
    this.lastArrival = arrival
    setTimeout(() => game.receive(this.link, message), arrival - Date.now())
  }

  receive(m: HostMessage) {
    if (m.t === 'ping' && this.answersPings) this.send({ t: 'pong', sent: m.sent, clock: this.clock() })
    if (m.t === 'state') this.state = m.state
    if (m.t === 'rejected') this.rejected.push(m.id)
    if (m.t === 'kicked') this.kicked = true
  }

  buzz(index = 0, id = `${this.id}-${++this.count}`) {
    this.send({ t: 'buzz', id, round: this.state!.round, buzzerId: this.state!.buzzers[index]!.id, at: this.clock() })
    return id
  }

  drop() {
    game.disconnect(this.link)
  }
}

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
const names = () => game.ranking.value.map((b) => b.playerName)

function setup(...scenes: Scene[]) {
  settings = reactive({ useClockSync: true })
  game = createHostGame({ scenes: scenes.length ? scenes : [createScene('Test')], settings })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
})
afterEach(() => {
  game.dispose()
  vi.useRealTimers()
})

describe('Reihenfolge', () => {
  it('richtet sich nach dem Drücken, nicht nach dem Eintreffen', async () => {
    setup()
    const slow = new Device('Langsam', 0, 200)
    const fast = new Device('Schnell', 0, 5)
    await wait(2000)
    slow.buzz()
    await wait(30)
    fast.buzz()
    await wait(10)
    expect(names()).toEqual(['Schnell'])
    expect(game.settled.value).toBe(false) // noch kein voreiliger Sieger
    expect(fast.state!.result).toBeNull()
    await wait(600)
    expect(game.settled.value).toBe(true)
    expect(names()).toEqual(['Langsam', 'Schnell'])
    expect(game.ranking.value[1]!.gap).toBe(30)
    expect(slow.state!.result).toEqual({ winners: ['Langsam'], place: 1, gap: 0 })
    expect(fast.state!.result).toEqual({ winners: ['Langsam'], place: 2, gap: 30 })
    expect(game.corrected.value).toBe(false)
  })

  it('stimmt auch, wenn Geräteuhren falsch gehen', async () => {
    setup()
    const ahead = new Device('Vorgehend', 4000, 20)
    const behind = new Device('Nachgehend', -3000, 60)
    await wait(2000)
    ahead.buzz()
    await wait(25)
    behind.buzz()
    await wait(1000)
    expect(names()).toEqual(['Vorgehend', 'Nachgehend'])
    expect(game.ranking.value[1]!.gap).toBe(25)
    expect(game.ranking.value[0]!.deviceTime).toBe(START + 2000 + 4000)

    settings.useClockSync = false // unveränderter Gerätezeitstempel
    expect(names()).toEqual(['Nachgehend', 'Vorgehend'])
  })

  it('steht bei schnellen Verbindungen praktisch sofort fest', async () => {
    setup()
    const a = new Device('A', 0, 3)
    new Device('B', 0, 3)
    await wait(2000)
    a.buzz()
    await wait(60)
    expect(game.settled.value).toBe(true)
  })

  it('wartet nicht ewig auf stumme Geräte und korrigiert später', async () => {
    setup()
    const stuck = new Device('Hängt', 0, 5)
    const ok = new Device('Ok', 0, 5)
    await wait(2000)
    stuck.answersPings = false
    stuck.latency = 3000
    stuck.buzz()
    await wait(100)
    ok.buzz()
    await wait(SETTLE_TIMEOUT + 100)
    expect(game.settled.value).toBe(true)
    expect(names()).toEqual(['Ok'])
    await wait(1600)
    expect(names()).toEqual(['Hängt', 'Ok'])
    expect(game.corrected.value).toBe(true)
  })

  it('vergibt bei gleichem Zeitstempel denselben Platz', async () => {
    setup()
    const a = new Device('A', 0, 5)
    const b = new Device('B', 0, 5)
    await wait(2000)
    a.buzz()
    b.buzz()
    await wait(200)
    expect(game.ranking.value.map((r) => r.place)).toEqual([1, 1])
    expect(a.state!.result!.winners).toEqual(['A', 'B'])
  })

  it('erkennt eine verstellte Geräteuhr', async () => {
    setup()
    const a = new Device('A', 0, 5)
    const b = new Device('B', 0, 5)
    await wait(3000)
    a.clockAhead = 60_000
    await wait(2500)
    a.buzz()
    await wait(20)
    b.buzz()
    await wait(300)
    expect(names()).toEqual(['A', 'B'])
    expect(game.ranking.value[1]!.gap).toBe(20)
  })
})

describe('Sperren', () => {
  it('zählt Buzzer, die vor dem Deaktivieren gedrückt wurden, aber keine danach', async () => {
    setup()
    const early = new Device('Vorher', 0, 100)
    const late = new Device('Nachher', 0, 100)
    await wait(2000)
    early.buzz()
    await wait(50)
    game.scene.value.enabled = false
    await wait(20)
    late.buzz()
    await wait(500)
    expect(names()).toEqual(['Vorher'])
    expect(late.rejected).toHaveLength(1)
    expect(late.state!.open).toBe(false)
  })

  it('sperrt einzelne Buzzer', async () => {
    setup(createScene('Zwei', { buzzers: [createBuzzer(0), { ...createBuzzer(1), enabled: false }] }))
    const a = new Device('A', 0, 5)
    await wait(1000)
    a.buzz(1)
    await wait(100)
    expect(names()).toEqual([])
    a.buzz(0)
    await wait(100)
    expect(names()).toEqual(['A'])
  })

  it('sperrt nach dem ersten Buzzer, lässt aber Frühere noch zu', async () => {
    setup(createScene('Schnell', { lockAfterFirst: true }))
    const slow = new Device('Langsam', 0, 150)
    const fast = new Device('Schnell', 0, 5)
    await wait(2000)
    slow.buzz()
    await wait(10)
    fast.buzz()
    await wait(600)
    expect(names()).toEqual(['Langsam', 'Schnell'])
    expect(fast.state!.open).toBe(false)
    game.newRound()
    await wait(300)
    expect(slow.state!.open).toBe(true)
    expect(slow.state!.pressed).toEqual([])
  })

  it('beachtet „ein Buzzer pro Spieler“', async () => {
    const buzzers = () => [createBuzzer(0), createBuzzer(1)]
    setup(createScene('Eins', { buzzers: buzzers() }), createScene('Alle', { onePerPlayer: false, buzzers: buzzers() }))
    const a = new Device('A', 0, 5)
    await wait(1000)
    a.buzz(0)
    a.buzz(1)
    await wait(100)
    expect(game.ranking.value).toHaveLength(1)
    game.activateScene(game.scenes[1]!.id)
    await wait(100)
    a.buzz(0)
    a.buzz(1)
    a.buzz(1)
    await wait(100)
    expect(game.ranking.value).toHaveLength(2)
  })
})

describe('Antwort ändern', () => {
  const quiz = (overrides: Partial<Scene> = {}) =>
    createScene('Quiz', { allowChange: true, buzzers: [createBuzzer(0, 'A'), createBuzzer(1, 'B')], ...overrides })

  it('ersetzt die Antwort und zählt die Zeit der Änderung', async () => {
    setup(quiz())
    const a = new Device('Anna', 0, 5)
    const b = new Device('Ben', 0, 5)
    await wait(2000)
    a.buzz(0)
    await wait(100)
    b.buzz(0)
    await wait(100)
    expect(names()).toEqual(['Anna', 'Ben'])
    a.buzz(1)
    await wait(200)
    expect(game.ranking.value.map((r) => [r.playerName, r.buzzerLabel, r.changed])).toEqual([
      ['Ben', 'A', false],
      ['Anna', 'B', true],
    ])
    expect(game.settled.value).toBe(true)
    expect(game.corrected.value).toBe(false)
    expect(a.state!.pressed.map((p) => p.buzzerId)).toEqual([a.state!.buzzers[1]!.id])
    expect(a.state!.result!.place).toBe(2)
  })

  it('lässt sich von einer verspätet wiederholten alten Antwort nicht zurücksetzen', async () => {
    setup(quiz())
    const a = new Device('Anna', 0, 5)
    await wait(1000)
    const old = { t: 'buzz', id: 'alt', round: a.state!.round, buzzerId: a.state!.buzzers[0]!.id, at: a.clock() }
    a.send(old)
    await wait(50)
    a.buzz(1)
    await wait(50)
    a.send(old)
    await wait(100)
    expect(game.ranking.value.map((r) => r.buzzerLabel)).toEqual(['B'])
  })

  it('geht nach dem Deaktivieren und nach dem Sperren nicht mehr', async () => {
    setup(quiz(), quiz({ lockAfterFirst: true }))
    const a = new Device('Anna', 0, 5)
    await wait(1000)
    a.buzz(0)
    await wait(50)
    game.scene.value.enabled = false
    await wait(50)
    a.buzz(1)
    await wait(50)
    expect(game.ranking.value.map((r) => r.buzzerLabel)).toEqual(['A'])
    game.activateScene(game.scenes[1]!.id)
    await wait(50)
    a.buzz(0)
    await wait(50)
    a.buzz(1)
    await wait(50)
    expect(game.ranking.value.map((r) => r.buzzerLabel)).toEqual(['A'])
    expect(a.rejected).toHaveLength(2)
  })
})

it('schickt den Spielern kein Ergebnis, wenn die Szene es verbirgt', async () => {
  setup(createScene('Geheim', { showResult: false }))
  const a = new Device('Anna', 0, 5)
  const b = new Device('Ben', 0, 5)
  await wait(1000)
  a.buzz()
  await wait(500)
  expect(names()).toEqual(['Anna'])
  expect(a.state!.pressed).toHaveLength(1)
  expect(a.state!.result).toBeNull()
  expect(b.state!.result).toBeNull()
  expect(JSON.stringify(b.state)).not.toContain('Anna')
  game.scene.value.showResult = true // zum Auflösen nachträglich einschalten
  await wait(50)
  expect(b.state!.result!.winners).toEqual(['Anna'])
})

describe('Szenen und Verbindungen', () => {
  it('ignoriert Buzzer aus der vorigen Runde und Szene', async () => {
    setup(createScene('Eins'), createScene('Zwei', { buzzers: [createBuzzer(0, 'X'), createBuzzer(1, 'Y')] }))
    const a = new Device('A', 0, 50)
    await wait(1000)
    a.buzz()
    game.activateScene(game.scenes[1]!.id)
    await wait(200)
    expect(names()).toEqual([])
    expect(a.rejected).toHaveLength(1)
    expect(a.state!.buzzers.map((b) => b.label)).toEqual(['X', 'Y'])
  })

  it('zählt einen nach Verbindungsabbruch doppelt gesendeten Buzzer einmal', async () => {
    setup()
    const a = new Device('A', 0, 5)
    await wait(1000)
    const id = a.buzz()
    await wait(100)
    a.drop()
    expect(game.players[0]!.online).toBe(false)
    const again = new Device('A', 0, 5)
    await wait(500)
    expect(again.state!.pressed).toHaveLength(1)
    again.buzz(0, id)
    await wait(100)
    expect(game.ranking.value).toHaveLength(1)
    expect(game.players).toHaveLength(1)
  })

  it('unterscheidet gleiche Namen und meldet Entfernte ab', async () => {
    setup()
    new Device('Kim', 0, 5, 'id1')
    const second = new Device('Kim', 0, 5, 'id2')
    await wait(1000)
    expect(game.players.map((p) => p.name)).toEqual(['Kim', 'Kim 2'])
    game.removePlayer('id2')
    await wait(50)
    expect(second.kicked).toBe(true)
    expect(game.players).toHaveLength(1)
  })

  it('übersteht unsinnige Nachrichten', async () => {
    setup()
    const a = new Device('A', 0, 5)
    await wait(1000)
    for (const m of [null, 'x', 5, {}, { t: 'buzz' }, { t: 'buzz', id: 'x', round: NaN, buzzerId: 'y', at: 'z' }]) a.send(m)
    await wait(100)
    expect(names()).toEqual([])
  })
})
