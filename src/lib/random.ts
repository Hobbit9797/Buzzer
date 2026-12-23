// crypto.randomUUID gibt es nur über HTTPS, getRandomValues auch im lokalen Netz über HTTP.
export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function randomCode(): string {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  return String(100000 + (n! % 900000))
}
