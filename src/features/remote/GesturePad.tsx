import { useRef, useState } from 'react'
import { ArrowLeft, Home, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { useTV } from '../../app/TVContext'
import { feedbackService } from '../../services/feedback/FeedbackService'
import { webosManager } from '../../services/webos/WebOSConnectionManager'

export function GesturePad() {
  const { status, sendButton, sendAction, volumeUpSafe, volumeDownSafe, toggleMuteSafe } = useTV()
  const [gestureLabel, setGestureLabel] = useState('Swipe to navigate · Tap for OK')
  const [playing, setPlaying] = useState(true)

  const stateRef = useRef({
    startX: 0,
    startY: 0,
    lastVolY: 0,
    isEdgeVol: false,
    isTwoFinger: false,
    moved: false,
  })

  const flash = (label: string) => {
    setGestureLabel(label)
    setTimeout(() => setGestureLabel('Swipe to navigate · Tap for OK'), 750)
  }

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = stateRef.current
    if (e.touches.length === 2) {
      t.isTwoFinger = true
      t.moved = false
      return
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const touch = e.touches[0]
    t.isTwoFinger = false
    t.moved = false
    t.startX = touch.clientX
    t.startY = touch.clientY
    t.lastVolY = touch.clientY
    t.isEdgeVol = touch.clientX - rect.left > rect.width * 0.82
  }

  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = stateRef.current
    if (t.isTwoFinger || e.touches.length !== 1) return
    const touch = e.touches[0]

    if (t.isEdgeVol) {
      const dy = t.lastVolY - touch.clientY
      if (Math.abs(dy) >= 22) {
        t.lastVolY = touch.clientY
        t.moved = true
        if (dy > 0) {
          volumeUpSafe()
          flash('Volume +')
        } else {
          volumeDownSafe()
          flash('Volume −')
        }
      }
      return
    }

    const dx = touch.clientX - t.startX
    const dy = touch.clientY - t.startY
    if (Math.abs(dx) > 36 || Math.abs(dy) > 36) {
      t.moved = true
      if (Math.abs(dx) > Math.abs(dy)) {
        const dir = dx > 0 ? 'RIGHT' : 'LEFT'
        sendButton(dir)
        flash(dir)
      } else {
        const dir = dy > 0 ? 'DOWN' : 'UP'
        sendButton(dir)
        flash(dir)
      }
      t.startX = touch.clientX
      t.startY = touch.clientY
    }
  }

  const onTouchEnd = () => {
    const t = stateRef.current
    if (t.isTwoFinger) {
      sendButton('BACK')
      flash('BACK')
      t.isTwoFinger = false
      return
    }
    if (!t.moved) {
      sendButton('ENTER')
      flash('OK')
    }
    t.isEdgeVol = false
  }

  return (
    <div className="remote-chassis mx-auto w-full max-w-[420px] rounded-[2rem] p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">Couch Gesture Mode</h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Eyes-free navigation — right edge slides volume.
          </p>
        </div>
        <span className="tabular rounded-lg border border-white/10 bg-black/35 px-2 py-1 text-[11px] font-medium text-zinc-200">
          {status.volume ? (status.volume.muted ? 'MUTE' : `VOL ${status.volume.volume}`) : 'VOL —'}
        </span>
      </div>

      {/* Main Gesture Pad with Right-Edge Volume Strip */}
      <div
        id="couch-gesture-surface"
        role="application"
        aria-label="Eyes-free swipe gesture surface"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        className="relative flex h-[320px] touch-none select-none overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#13161c] to-[#0c0e12]"
      >
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-2 text-base font-semibold tracking-tight text-white">
            {gestureLabel}
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Swipe Up / Down / Left / Right · Tap for OK · Two-finger tap for Back
          </p>

          {/* Clickable fallback arrows for desktop mouse users */}
          <div className="mt-5 grid grid-cols-3 gap-2">
            <div />
            <button type="button" onClick={() => sendButton('UP')} className="hw-key h-9 w-11 rounded-lg text-xs">▲</button>
            <div />
            <button type="button" onClick={() => sendButton('LEFT')} className="hw-key h-9 w-11 rounded-lg text-xs">◀</button>
            <button type="button" onClick={() => sendButton('ENTER')} className="hw-key h-9 w-11 rounded-lg text-xs font-bold">OK</button>
            <button type="button" onClick={() => sendButton('RIGHT')} className="hw-key h-9 w-11 rounded-lg text-xs">▶</button>
            <div />
            <button type="button" onClick={() => sendButton('DOWN')} className="hw-key h-9 w-11 rounded-lg text-xs">▼</button>
            <div />
          </div>
        </div>

        {/* Visual Right-Edge Volume Slider Indicator */}
        <div className="flex w-[18%] flex-col items-center justify-between border-l border-white/[0.06] bg-white/[0.02] py-4 text-[10px] font-semibold text-[var(--text-muted)]">
          <button type="button" onClick={volumeUpSafe} className="rounded-lg p-2 hover:text-white" aria-label="Volume up">
            +
          </button>
          <div className="flex flex-col items-center gap-1">
            <Volume2 className="h-4 w-4 text-[var(--accent)]" />
            <span className="[writing-mode:vertical-rl] rotate-180 tracking-widest">VOL</span>
          </div>
          <button type="button" onClick={volumeDownSafe} className="rounded-lg p-2 hover:text-white" aria-label="Volume down">
            −
          </button>
        </div>
      </div>

      {/* Bottom Essential Bar */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => sendButton('BACK')}
          className="hw-key flex h-11 items-center justify-center rounded-xl"
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => sendButton('HOME')}
          className="hw-key flex h-11 items-center justify-center rounded-xl text-[var(--accent)]"
          aria-label="Home"
        >
          <Home className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            feedbackService.tap('light')
            const next = !playing
            setPlaying(next)
            sendAction(next ? 'Play' : 'Pause', () =>
              next ? webosManager.media.play() : webosManager.media.pause(),
            )
          }}
          className="hw-key flex h-11 items-center justify-center rounded-xl"
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={toggleMuteSafe}
          className={`hw-key flex h-11 items-center justify-center rounded-xl ${
            status.volume?.muted ? 'border-[var(--accent)] text-[var(--accent)]' : ''
          }`}
          aria-label="Mute"
        >
          <VolumeX className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
