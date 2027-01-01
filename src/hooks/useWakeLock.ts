import { useEffect } from 'react'

/**
 * Keeps the mobile screen awake via the Screen Wake Lock API while the remote is open.
 * Automatically re-acquires the lock when returning from background.
 */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return
    }

    let sentinel: WakeLockSentinel | null = null
    let cancelled = false

    const acquire = async () => {
      try {
        if (document.visibilityState !== 'visible' || cancelled) return
        sentinel = await navigator.wakeLock.request('screen')
      } catch {
        // Low battery or browser policy rejected wake lock; degrade silently
      }
    }

    void acquire()

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire()
      }
    }

    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      if (sentinel) {
        void sentinel.release().catch(() => undefined)
      }
    }
  }, [enabled])
}
