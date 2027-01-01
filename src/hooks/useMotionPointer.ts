import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerSettings } from '../types/webos'

interface MotionState {
  supported: boolean
  secureContext: boolean
  permissionNeeded: boolean
  permissionGranted: boolean
  active: boolean
  error: string | null
  lastDelta: { dx: number; dy: number }
}

interface OrientationSample {
  beta: number
  gamma: number
  alpha: number
}

function checkPermissionApi(): boolean {
  if (typeof window === 'undefined') return false
  const ctor = window.DeviceOrientationEvent as unknown as
    | { requestPermission?: () => Promise<'granted' | 'denied'> }
    | undefined
  return typeof ctor?.requestPermission === 'function'
}

export function useMotionPointer(
  settings: PointerSettings,
  onDelta: (dx: number, dy: number) => void,
) {
  const [state, setState] = useState<MotionState>(() => ({
    supported: typeof window !== 'undefined' && 'DeviceOrientationEvent' in window,
    secureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
    permissionNeeded: checkPermissionApi(),
    permissionGranted: !checkPermissionApi(),
    active: false,
    error: null,
    lastDelta: { dx: 0, dy: 0 },
  }))

  const baselineRef = useRef<OrientationSample | null>(null)
  const smoothRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 })
  const onDeltaRef = useRef(onDelta)
  useEffect(() => {
    onDeltaRef.current = onDelta
  }, [onDelta])

  const recenter = useCallback(() => {
    baselineRef.current = null
    smoothRef.current = { dx: 0, dy: 0 }
  }, [])

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (!state.supported) {
      setState((s) => ({ ...s, error: 'Device orientation sensors are unavailable on this device.' }))
      return false
    }
    if (!window.isSecureContext) {
      setState((s) => ({
        ...s,
        secureContext: false,
        error: 'Motion sensors require HTTPS (or localhost) in modern mobile browsers.',
      }))
      return false
    }
    const ctor = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>
    }
    if (typeof ctor.requestPermission === 'function') {
      try {
        const res = await ctor.requestPermission()
        const granted = res === 'granted'
        setState((s) => ({
          ...s,
          permissionGranted: granted,
          error: granted ? null : 'Motion sensor permission was denied.',
        }))
        return granted
      } catch (err) {
        setState((s) => ({
          ...s,
          error: err instanceof Error ? err.message : 'Unable to request motion permission.',
        }))
        return false
      }
    }
    setState((s) => ({ ...s, permissionGranted: true, error: null }))
    return true
  }, [state.supported])

  useEffect(() => {
    if (!settings.motionEnabled || !state.supported || !state.permissionGranted) {
      setState((s) => (s.active ? { ...s, active: false } : s))
      baselineRef.current = null
      return
    }

    if (!window.isSecureContext) {
      setState((s) => ({
        ...s,
        active: false,
        secureContext: false,
        error: 'Motion sensors require HTTPS or localhost.',
      }))
      return
    }

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null || event.alpha === null) return

      const current: OrientationSample = {
        beta: event.beta,
        gamma: event.gamma,
        alpha: event.alpha,
      }

      if (!baselineRef.current) {
        baselineRef.current = current
        return
      }

      const prev = baselineRef.current
      let dAlpha = current.alpha - prev.alpha
      if (dAlpha > 180) dAlpha -= 360
      if (dAlpha < -180) dAlpha += 360
      const dBeta = current.beta - prev.beta
      const dGamma = current.gamma - prev.gamma
      baselineRef.current = current

      // Combine yaw (alpha/gamma) for horizontal and pitch (beta) for vertical cursor motion
      const rawX = (-dAlpha * 0.7 + dGamma * 0.65)
      const rawY = -dBeta

      const dead = settings.motionDeadZone
      const filteredX = Math.abs(rawX) < dead ? 0 : rawX
      const filteredY = Math.abs(rawY) < dead ? 0 : rawY

      const alpha = Math.max(0.05, Math.min(0.95, 1 - settings.motionSmoothing))
      smoothRef.current.dx = smoothRef.current.dx * (1 - alpha) + filteredX * alpha
      smoothRef.current.dy = smoothRef.current.dy * (1 - alpha) + filteredY * alpha

      const scale = settings.motionSensitivity * settings.sensitivity * 14
      const dx = Math.round(smoothRef.current.dx * scale)
      const dy = Math.round(smoothRef.current.dy * scale)

      if (dx !== 0 || dy !== 0) {
        setState((s) => ({ ...s, active: true, error: null, lastDelta: { dx, dy } }))
        onDeltaRef.current(dx, dy)
      }
    }

    window.addEventListener('deviceorientation', handleOrientation, true)
    setState((s) => ({ ...s, active: true, error: null }))

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true)
      baselineRef.current = null
      smoothRef.current = { dx: 0, dy: 0 }
    }
  }, [
    settings.motionEnabled,
    settings.motionDeadZone,
    settings.motionSensitivity,
    settings.motionSmoothing,
    settings.sensitivity,
    state.supported,
    state.permissionGranted,
  ])

  return { ...state, requestPermission, recenter }
}
