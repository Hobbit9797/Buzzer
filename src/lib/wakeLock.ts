import { onScopeDispose } from 'vue'

/** Verhindert, dass der Bildschirm während des Spiels ausgeht (nur über HTTPS verfügbar). */
export function useWakeLock() {
  let lock: WakeLockSentinel | undefined
  let disposed = false
  const acquire = async () => {
    if (document.visibilityState !== 'visible') return
    try {
      const acquired = await navigator.wakeLock?.request('screen')
      if (disposed) await acquired?.release()
      else lock = acquired
    } catch {
      // Zum Beispiel im Energiesparmodus nicht erlaubt.
    }
  }
  document.addEventListener('visibilitychange', acquire)
  void acquire()
  onScopeDispose(() => {
    disposed = true
    document.removeEventListener('visibilitychange', acquire)
    void lock?.release()
  })
}
