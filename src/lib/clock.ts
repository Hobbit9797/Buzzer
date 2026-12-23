export interface ClockSample {
  /** Um so viele ms geht die Geräteuhr des Spielers gegenüber dem Spielleiter vor. */
  offset: number
  /** Der wahre Wert liegt höchstens so weit daneben (halbe Laufzeit). */
  error: number
}

const WINDOW = 20
/** Spielraum für Rundung auf ganze ms und langsames Auseinanderlaufen der Uhren. */
const TOLERANCE = 5

/**
 * Schätzt die Abweichung zweier Uhren wie NTP: Der Spielleiter schickt seine Zeit,
 * das Gerät antwortet mit seiner. Die Messung mit der kürzesten Laufzeit ist die genaueste.
 */
export class ClockSync {
  private samples: ClockSample[] = []

  get best(): ClockSample | null {
    return this.samples.reduce<ClockSample | null>(
      (best, s) => (!best || s.error <= best.error ? s : best),
      null,
    )
  }

  add(sent: number, remote: number, received: number): void {
    const roundTrip = received - sent
    if (roundTrip < 0) return
    const sample = { offset: remote - (sent + received) / 2, error: roundTrip / 2 }
    const best = this.best
    // Widersprechen sich zwei Messungen, wurde eine der Uhren verstellt: neu anfangen.
    if (best && Math.abs(sample.offset - best.offset) > sample.error + best.error + TOLERANCE) {
      this.samples = []
    }
    this.samples.push(sample)
    if (this.samples.length > WINDOW) this.samples.shift()
  }
}

/**
 * Unix-Zeit des Tastendrucks. Das Ereignis selbst trägt den Zeitpunkt der Berührung;
 * so zählt nicht mit, wie lange ein langsames Handy bis zur Verarbeitung braucht.
 */
export function pressTime(event: Event): number {
  const delay = performance.now() - event.timeStamp
  return Math.round(Date.now() - (delay > 0 && delay < 1000 ? delay : 0))
}
