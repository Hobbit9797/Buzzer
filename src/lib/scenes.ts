import { randomId } from './random'

export interface Buzzer {
  id: string
  label: string
  color: string
  enabled: boolean
}

export interface Scene {
  id: string
  name: string
  /** Hauptschalter für alle Buzzer der Szene. */
  enabled: boolean
  /** Nach dem ersten Buzzer alle weiteren sperren. */
  lockAfterFirst: boolean
  /** Jeder Spieler darf pro Runde nur einen Buzzer drücken. */
  onePerPlayer: boolean
  /** Mit `onePerPlayer`: Ein anderer Buzzer ersetzt die bisherige Antwort, es zählt die neue Zeit. */
  allowChange: boolean
  /** Spieler sehen, wer zuerst war und welchen Platz sie haben. */
  showResult: boolean
  buzzers: Buzzer[]
}

export const MAX_BUZZERS = 12
export const MAX_LABEL = 24

export const PALETTE = [
  '#d7263d', '#1f6fd6', '#f2b705', '#1b9e5a', '#f46b1b', '#7b3fc4',
  '#12a5b0', '#e0529c', '#8a5a34', '#5b6b78', '#9bc21b', '#eef1ec',
]

export function createBuzzer(index: number, label?: string, color?: string): Buzzer {
  return {
    id: randomId(),
    label: label ?? `Buzzer ${index + 1}`,
    color: color ?? PALETTE[index % PALETTE.length]!,
    enabled: true,
  }
}

export function createScene(name: string, overrides: Partial<Omit<Scene, 'id' | 'name'>> = {}): Scene {
  return {
    id: randomId(),
    name,
    enabled: true,
    lockAfterFirst: false,
    onePerPlayer: true,
    allowChange: false,
    showResult: true,
    buzzers: [createBuzzer(0, 'BUZZ!')],
    ...overrides,
  }
}

export function setBuzzerCount(scene: Scene, count: number): void {
  const target = Math.min(MAX_BUZZERS, Math.max(0, Math.round(count) || 0))
  while (scene.buzzers.length < target) scene.buzzers.push(createBuzzer(scene.buzzers.length))
  scene.buzzers.splice(target)
}

export function duplicateScene(scene: Scene): Scene {
  return {
    ...scene,
    id: randomId(),
    name: `${scene.name} (Kopie)`,
    buzzers: scene.buzzers.map((b) => ({ ...b, id: randomId() })),
  }
}

export function defaultScenes(): Scene[] {
  return [
    createScene('Schnellrunde', { lockAfterFirst: true }),
    createScene('Antwort A–D', {
      buzzers: ['A', 'B', 'C', 'D'].map((label, i) => createBuzzer(i, label)),
    }),
    createScene('Ja oder Nein', {
      buzzers: [createBuzzer(0, 'Ja', '#1b9e5a'), createBuzzer(1, 'Nein', '#d7263d')],
    }),
  ]
}

const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

/** Liest gespeicherte Szenen; alles Unlesbare fällt weg statt die App zu blockieren. */
export function parseScenes(raw: unknown): Scene[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((s) => s && typeof s === 'object' && Array.isArray(s.buzzers))
    .map((s) => ({
      id: typeof s.id === 'string' ? s.id : randomId(),
      name: typeof s.name === 'string' ? s.name : 'Szene',
      enabled: s.enabled !== false,
      lockAfterFirst: s.lockAfterFirst === true,
      onePerPlayer: s.onePerPlayer !== false,
      allowChange: s.allowChange === true,
      showResult: s.showResult !== false,
      buzzers: (s.buzzers as any[])
        .filter((b) => b && typeof b === 'object')
        .slice(0, MAX_BUZZERS)
        .map((b, i) => ({
          id: typeof b.id === 'string' ? b.id : randomId(),
          label: typeof b.label === 'string' ? b.label.slice(0, MAX_LABEL) : '',
          color: isColor(b.color) ? b.color : PALETTE[i % PALETTE.length]!,
          enabled: b.enabled !== false,
        })),
    }))
}

/** Schwarze oder weiße Schrift, je nachdem, was auf der Farbe besser lesbar ist. */
export function readableText(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  // Kontrast zu Weiß gegen Kontrast zur dunklen Schriftfarbe (#17211b, Luminanz ca. 0,014)
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.064 ? '#ffffff' : '#17211b'
}
