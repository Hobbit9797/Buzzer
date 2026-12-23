let context: AudioContext | undefined

/** Browser geben Ton erst nach einer Berührung frei; deshalb bei Klicks aufrufen. */
export function unlockSound() {
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
}

export function playBuzz() {
  if (!context || context.state !== 'running') return
  const start = context.currentTime
  const gain = context.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(0.35, start + 0.01)
  gain.gain.setValueAtTime(0.35, start + 0.4)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55)
  gain.connect(context.destination)
  for (const frequency of [185, 233]) {
    const oscillator = context.createOscillator()
    oscillator.type = 'sawtooth'
    oscillator.frequency.value = frequency
    oscillator.connect(gain)
    oscillator.start(start)
    oscillator.stop(start + 0.6)
  }
}
