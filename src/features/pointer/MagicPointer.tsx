import { useCallback, useRef, useState } from 'react'
import {
  ArrowLeft,
  Compass,
  Crosshair,
  Home,
  MousePointerClick,
  RotateCcw,
  ScrollText,
  Smartphone,
} from 'lucide-react'
import { useTV } from '../../app/TVContext'
import { useMotionPointer } from '../../hooks/useMotionPointer'
import { webosManager } from '../../services/webos/WebOSConnectionManager'
import { feedbackService } from '../../services/feedback/FeedbackService'

export function MagicPointer() {
  const { status, settings, updateSettings, sendButton, showBanner } = useTV()
  const [dragging, setDragging] = useState(false)
  const [ripple, setRipple] = useState<{ x: number; y: number } | null>(null)
  const [lastTouchAction, setLastTouchAction] = useState<string>('Ready')

  const touchStateRef = useRef<{
    lastX: number
    lastY: number
    moved: boolean
    downAt: number
    longPressTimer: ReturnType<typeof setTimeout> | null
    isTwoFinger: boolean
    lastScrollY: number
  }>({
    lastX: 0,
    lastY: 0,
    moved: false,
    downAt: 0,
    longPressTimer: null,
    isTwoFinger: false,
    lastScrollY: 0,
  })

  const emitMove = useCallback(
    (dx: number, dy: number, dragDown = false) => {
      if (status.connectionState !== 'connected') return
      webosManager.pointer.sendMove(dx, dy, dragDown)
    },
    [status.connectionState],
  )

  const motion = useMotionPointer(settings.pointer, (dx, dy) => emitMove(dx, dy, false))

  const toggleMotion = async () => {
    feedbackService.tap('medium')
    if (settings.pointer.motionEnabled) {
      updateSettings((prev) => ({
        ...prev,
        pointer: { ...prev.pointer, motionEnabled: false },
      }))
      return
    }
    const granted = await motion.requestPermission()
    if (!granted) {
      showBanner('Motion sensor permission required for air-mouse mode')
      return
    }
    motion.recenter()
    updateSettings((prev) => ({
      ...prev,
      pointer: { ...prev.pointer, motionEnabled: true },
    }))
  }

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = touchStateRef.current
    if (e.touches.length === 2) {
      t.isTwoFinger = true
      t.lastScrollY = (e.touches[0].clientY + e.touches[1].clientY) / 2
      if (t.longPressTimer) clearTimeout(t.longPressTimer)
      return
    }
    const touch = e.touches[0]
    t.isTwoFinger = false
    t.lastX = touch.clientX
    t.lastY = touch.clientY
    t.moved = false
    t.downAt = Date.now()

    if (t.longPressTimer) clearTimeout(t.longPressTimer)
    t.longPressTimer = setTimeout(() => {
      if (!t.moved) {
        setDragging(true)
        setLastTouchAction('Drag active')
        feedbackService.tap('medium')
      }
    }, 340)
  }

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault()
    const t = touchStateRef.current

    if (e.touches.length === 2) {
      const avgY = (e.touches[0].clientY + e.touches[1].clientY) / 2
      const dy = avgY - t.lastScrollY
      t.lastScrollY = avgY
      if (Math.abs(dy) >= 4 && status.connectionState === 'connected') {
        const sign = settings.pointer.invertScroll ? -1 : 1
        webosManager.pointer.sendScroll(0, Math.round(dy * 0.35 * settings.pointer.scrollSensitivity) * sign)
        setLastTouchAction('Scrolling')
      }
      return
    }

    const touch = e.touches[0]
    const rawDx = touch.clientX - t.lastX
    const rawDy = touch.clientY - t.lastY
    t.lastX = touch.clientX
    t.lastY = touch.clientY

    if (Math.abs(rawDx) > 2 || Math.abs(rawDy) > 2) {
      t.moved = true
    }

    const speed = Math.hypot(rawDx, rawDy)
    const accel = settings.pointer.acceleration ? 1 + Math.min(1.6, speed / 18) : 1
    const sens = settings.pointer.sensitivity * 1.55 * accel
    emitMove(rawDx * sens, rawDy * sens, dragging)
    setLastTouchAction(dragging ? 'Dragging' : 'Moving pointer')
  }

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = touchStateRef.current
    if (t.longPressTimer) {
      clearTimeout(t.longPressTimer)
      t.longPressTimer = null
    }
    if (!t.moved && !t.isTwoFinger && Date.now() - t.downAt < 320) {
      const rect = e.currentTarget.getBoundingClientRect()
      setRipple({ x: t.lastX - rect.left, y: t.lastY - rect.top })
      setTimeout(() => setRipple(null), 260)
      handleClick()
    }
    if (dragging) setDragging(false)
    t.isTwoFinger = false
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return
    const sens = settings.pointer.sensitivity * 1.5
    emitMove(e.movementX * sens, e.movementY * sens, dragging)
    setLastTouchAction('Moving pointer')
  }

  const handleClick = () => {
    feedbackService.tap('light')
    if (status.connectionState !== 'connected') {
      showBanner('Connect to your LG TV first')
      return
    }
    try {
      webosManager.pointer.sendClick()
      setLastTouchAction('Click sent')
    } catch {
      sendButton('ENTER')
    }
  }

  const sendScroll = (dy: number) => {
    feedbackService.tap('light')
    if (status.connectionState !== 'connected') {
      showBanner('Connect to your LG TV first')
      return
    }
    const sign = settings.pointer.invertScroll ? -1 : 1
    webosManager.pointer.sendScroll(0, Math.round(dy * settings.pointer.scrollSensitivity) * sign)
    setLastTouchAction(dy > 0 ? 'Scroll up' : 'Scroll down')
  }

  return (
    <div className="remote-chassis mx-auto w-full max-w-[420px] rounded-[2rem] p-4 sm:p-5">
      {/* Pointer Header Status */}
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Magic Pointer</h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {status.pointerConnected
              ? `Pointer socket live · ${lastTouchAction}`
              : 'Connect TV to enable live cursor frames'}
          </p>
        </div>
        <button
          id="btn-motion-toggle"
          type="button"
          onClick={() => void toggleMotion()}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-semibold transition ${
            settings.pointer.motionEnabled
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
              : 'border-white/10 bg-white/[0.04] text-[var(--text-secondary)] hover:bg-white/[0.08]'
          }`}
        >
          <Compass className="h-3.5 w-3.5" />
          {settings.pointer.motionEnabled ? 'Gyro On' : 'Air Mouse'}
        </button>
      </div>

      {/* Motion Control Status Banner */}
      {settings.pointer.motionEnabled && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-[11px]">
          <div className="flex items-center gap-2 text-zinc-200">
            <Smartphone className="h-4 w-4 text-[var(--accent)]" />
            <span>
              {motion.error ? motion.error : 'Tilt phone gently to move cursor'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              motion.recenter()
              feedbackService.tap('light')
              showBanner('Motion baseline re-centered')
            }}
            className="flex shrink-0 items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2 py-1 text-[10.5px] font-medium text-white hover:bg-white/10"
          >
            <RotateCcw className="h-3 w-3" />
            Center
          </button>
        </div>
      )}

      {/* Main Touchpad Surface */}
      <div className="grid grid-cols-[1fr_44px] gap-2.5">
        <div
          id="magic-touchpad-surface"
          role="application"
          aria-label="Magic Pointer Touchpad. Swipe to move cursor, tap to click, long-press to drag, two-finger swipe to scroll."
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseMove={handleMouseMove}
          onClick={(e) => {
            if (e.detail === 1) handleClick()
          }}
          onWheel={(e) => {
            e.preventDefault()
            sendScroll(e.deltaY < 0 ? 4 : -4)
          }}
          className={`relative flex h-[270px] touch-none select-none flex-col items-center justify-center overflow-hidden rounded-2xl border transition sm:h-[300px] ${
            dragging
              ? 'border-[var(--accent)] bg-[#14171d]'
              : 'border-white/10 bg-gradient-to-b from-[#13161b] to-[#0d0f13]'
          }`}
        >
          <Crosshair className="mb-2 h-6 w-6 text-white/18" />
          <span className="text-xs font-medium text-zinc-400">
            {dragging ? 'Dragging… release to drop' : 'Touchpad Surface'}
          </span>
          <span className="mt-1 px-4 text-center text-[10px] text-zinc-600">
            Drag to move · Tap to click · Hold to drag · 2-finger scroll
          </span>

          {ripple && (
            <span
              className="pointer-events-none absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-[var(--accent)]/40"
              style={{ left: ripple.x, top: ripple.y }}
            />
          )}
        </div>

        {/* Dedicated Vertical Scroll Strip */}
        <div className="hw-rocker flex flex-col items-center justify-between rounded-2xl py-2.5">
          <button
            type="button"
            aria-label="Scroll up"
            onClick={() => sendScroll(5)}
            className="flex h-12 w-full items-center justify-center text-zinc-300 hover:text-white"
          >
            ▲
          </button>
          <ScrollText className="h-4 w-4 text-[var(--text-muted)]" />
          <button
            type="button"
            aria-label="Scroll down"
            onClick={() => sendScroll(-5)}
            className="flex h-12 w-full items-center justify-center text-zinc-300 hover:text-white"
          >
            ▼
          </button>
        </div>
      </div>

      {/* Quick Cursor Action Row */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => sendButton('BACK')}
          className="hw-key flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <button
          type="button"
          onClick={handleClick}
          className="hw-key flex h-10 items-center justify-center gap-1.5 rounded-xl border-[var(--accent-ring)] text-xs font-semibold text-white"
        >
          <MousePointerClick className="h-4 w-4 text-[var(--accent)]" />
          Click
        </button>
        <button
          type="button"
          onClick={() => sendButton('HOME')}
          className="hw-key flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold"
        >
          <Home className="h-4 w-4" />
          Home
        </button>
      </div>

      {/* Inline Sensitivity Control */}
      <div className="mt-4 rounded-xl border border-white/[0.07] bg-black/25 px-3.5 py-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px]">
          <span className="text-[var(--text-secondary)]">Pointer Sensitivity</span>
          <span className="tabular font-semibold text-white">
            {settings.pointer.sensitivity.toFixed(2)}×
          </span>
        </div>
        <input
          type="range"
          min={0.5}
          max={3}
          step={0.1}
          value={settings.pointer.sensitivity}
          onChange={(e) =>
            updateSettings((prev) => ({
              ...prev,
              pointer: { ...prev.pointer, sensitivity: Number(e.target.value) },
            }))
          }
          className="w-full accent-[var(--accent)]"
        />
        <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
          Uses LG webOS <code>getPointerInputSocket</code> relative deltas (<code>type:move</code>,{' '}
          <code>click</code>, <code>scroll</code>). iOS motion sensors require HTTPS and user permission.
        </p>
      </div>
    </div>
  )
}
