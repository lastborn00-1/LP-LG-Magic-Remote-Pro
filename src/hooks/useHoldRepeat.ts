import { useCallback, useRef } from 'react'

/**
 * Fires an action immediately on press and repeats smoothly while held down.
 * Uses pointer events so touch, pen, and mouse behave identically without double-firing.
 */
export function useHoldRepeat(
  action: () => void,
  options: { delayMs?: number; intervalMs?: number } = {},
) {
  const { delayMs = 380, intervalMs = 135 } = options
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const activeRef = useRef(false)

  const stop = useCallback(() => {
    activeRef.current = false
    if (delayRef.current) {
      clearTimeout(delayRef.current)
      delayRef.current = null
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      stop()
      activeRef.current = true
      action()
      delayRef.current = setTimeout(() => {
        if (!activeRef.current) return
        intervalRef.current = setInterval(() => {
          if (activeRef.current) action()
        }, intervalMs)
      }, delayMs)
    },
    [action, delayMs, intervalMs, stop],
  )

  return {
    onPointerDown,
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
  }
}
