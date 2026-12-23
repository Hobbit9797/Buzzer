export interface Buzz {
  id: string
  playerId: string
  playerName: string
  buzzerId: string
  buzzerLabel: string
  buzzerColor: string
  /** Unverändert der Unix-Zeitstempel vom Gerät des Spielers. */
  deviceTime: number
  /** Gemessene Abweichung der Geräteuhr zum Zeitpunkt des Buzzerns. */
  clockOffset: number
  clockError: number
  /** Der Spieler hat seine Antwort geändert; Zeit und Buzzer sind die der letzten Änderung. */
  changed: boolean
}

export interface RankedBuzz extends Buzz {
  /** Der Zeitstempel, nach dem sortiert wird. */
  time: number
  place: number
  /** Rückstand auf Platz 1 in ms. */
  gap: number
  /** Abstand zum Vordermann liegt innerhalb der Messgenauigkeit. */
  tooClose: boolean
}

export const syncedTime = (b: Buzz) => b.deviceTime - b.clockOffset

/** Sortiert nach dem Zeitpunkt des Drückens. Die Reihenfolge des Eintreffens spielt keine Rolle. */
export function rankBuzzes(buzzes: readonly Buzz[], useClockSync: boolean): RankedBuzz[] {
  const timed = buzzes
    .map((b) => ({ ...b, time: Math.round(useClockSync ? syncedTime(b) : b.deviceTime) }))
    .sort((a, b) => a.time - b.time)
  const ranked: RankedBuzz[] = []
  timed.forEach((b, i) => {
    const previous = ranked[i - 1]
    ranked.push({
      ...b,
      place: previous && previous.time === b.time ? previous.place : i + 1,
      gap: b.time - timed[0]!.time,
      tooClose:
        useClockSync &&
        !!previous &&
        previous.playerId !== b.playerId &&
        b.time - previous.time <= previous.clockError + b.clockError,
    })
  })
  return ranked
}
