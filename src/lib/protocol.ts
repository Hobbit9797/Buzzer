import type { Buzzer } from './scenes'

export const MAX_NAME = 24

export interface RoundResult {
  /** Name(n) auf Platz 1; mehrere nur bei identischem Zeitstempel. */
  winners: string[]
  /** Eigener Platz oder null, wenn der Spieler nicht gebuzzert hat. */
  place: number | null
  /** Eigener Rückstand auf Platz 1 in Millisekunden. */
  gap: number | null
}

/** Vom Spielleiter angenommener Buzzer. */
export interface ConfirmedBuzz {
  id: string
  buzzerId: string
  at: number
}

/** Alles, was ein Spielergerät über die laufende Runde wissen muss. */
export interface PlayerState {
  name: string
  round: number
  open: boolean
  onePerPlayer: boolean
  allowChange: boolean
  buzzers: Buzzer[]
  /** Buzzer, die dieser Spieler in der Runde schon gültig gedrückt hat. */
  pressed: ConfirmedBuzz[]
  /** null auch dann, wenn die Szene das Ergebnis vor den Spielern verbirgt. */
  result: RoundResult | null
}

export interface BuzzMessage {
  t: 'buzz'
  id: string
  round: number
  buzzerId: string
  /** Unix-Zeit in ms, gemessen auf dem Gerät des Spielers im Moment des Drückens. */
  at: number
}

export type HostMessage =
  | { t: 'ping'; sent: number }
  | { t: 'state'; state: PlayerState }
  | { t: 'rejected'; id: string }
  | { t: 'kicked' }

export type PlayerMessage =
  | { t: 'hello'; playerId: string; name: string }
  | { t: 'pong'; sent: number; clock: number }
  | BuzzMessage

export function cleanName(value: string): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
}

/** Nachrichten kommen von fremden Geräten, also erst prüfen, dann verwenden. */
export function parsePlayerMessage(data: unknown): PlayerMessage | null {
  if (!data || typeof data !== 'object') return null
  const m = data as Record<string, unknown>
  const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64
  switch (m.t) {
    case 'hello':
      return text(m.playerId) && typeof m.name === 'string'
        ? { t: 'hello', playerId: m.playerId, name: cleanName(m.name) || 'Spieler' }
        : null
    case 'pong':
      return Number.isFinite(m.sent) && Number.isFinite(m.clock)
        ? { t: 'pong', sent: m.sent as number, clock: m.clock as number }
        : null
    case 'buzz':
      return text(m.id) && text(m.buzzerId) && Number.isFinite(m.round) && Number.isFinite(m.at)
        ? { t: 'buzz', id: m.id, buzzerId: m.buzzerId, round: m.round as number, at: m.at as number }
        : null
    default:
      return null
  }
}
