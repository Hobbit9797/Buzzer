export function load<T>(storage: Storage, key: string): T | null {
  try {
    return JSON.parse(storage.getItem(`buzzer:${key}`) ?? 'null') as T | null
  } catch {
    return null
  }
}

export function save(storage: Storage, key: string, value: unknown): void {
  try {
    storage.setItem(`buzzer:${key}`, JSON.stringify(value))
  } catch {
    // Privater Modus oder voller Speicher: Das Spiel läuft auch ohne Speichern.
  }
}
