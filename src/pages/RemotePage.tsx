import { useEffect, useRef, useState } from 'react'
import {
  Cable,
  Clock,
  Globe,
  Hand,
  Keyboard,
  MessageSquare,
  MousePointer2,
  Sliders,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react'
import { useTV } from '../app/TVContext'
import { useDesktopShortcuts } from '../hooks/useDesktopShortcuts'
import { FullRemote } from '../features/remote/FullRemote'
import { GesturePad } from '../features/remote/GesturePad'
import { MagicPointer } from '../features/pointer/MagicPointer'
import { VirtualKeyboard } from '../features/keyboard/VirtualKeyboard'
import { SOUND_OUTPUT_OPTIONS } from '../services/webos/constants'
import { webosManager } from '../services/webos/WebOSConnectionManager'

type RemoteMode = 'remote' | 'gesture' | 'pointer' | 'keyboard'

const MODES: Array<{ id: RemoteMode; label: string; icon: typeof Smartphone }> = [
  { id: 'remote', label: 'Remote', icon: Smartphone },
  { id: 'gesture', label: 'Gestures', icon: Hand },
  { id: 'pointer', label: 'Pointer', icon: MousePointer2 },
  { id: 'keyboard', label: 'Keys', icon: Keyboard },
]

export function RemotePage() {
  const [mode, setMode] = useState<RemoteMode>('remote')
  const [optimisticVol, setOptimisticVol] = useState<number | null>(null)
  const [castUrl, setCastUrl] = useState('')
  const [toastDraft, setToastDraft] = useState('')
  const volDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const playingRef = useRef(true)

  const {
    status,
    settings,
    externalInputs,
    installedApps,
    sleepRemainingSec,
    sendAction,
    sendButton,
    volumeUpSafe,
    volumeDownSafe,
    setVolumeSafe,
    toggleMuteSafe,
    runMacro,
    setSleepTimer,
    setAddTVModalOpen,
    showBanner,
  } = useTV()

  // Desktop keyboard shortcuts
  useDesktopShortcuts({
    enabled: settings.desktopShortcuts,
    connected: status.connectionState === 'connected',
    sendButton,
    volumeUp: volumeUpSafe,
    volumeDown: volumeDownSafe,
    toggleMute: toggleMuteSafe,
    togglePlayPause: () => {
      const next = !playingRef.current
      playingRef.current = next
      sendAction(next ? 'Play' : 'Pause', () =>
        next ? webosManager.media.play() : webosManager.media.pause(),
      )
    },
  })

  // Auto-switch to Keyboard tab when TV focuses a text input
  useEffect(() => {
    if (settings.autoSwitchKeyboard && status.keyboardFocused && mode !== 'keyboard') {
      setMode('keyboard')
      showBanner('TV text field detected — switched to Keyboard')
    }
  }, [settings.autoSwitchKeyboard, status.keyboardFocused, mode, showBanner])

  useEffect(() => {
    return () => {
      if (volDebounceRef.current) clearTimeout(volDebounceRef.current)
    }
  }, [])

  const displayedVol = optimisticVol ?? status.volume?.volume ?? 0
  const activeTVVolumeCap = status.activeTV?.volumeCap ?? 100

  const handleVolumeSlide = (val: number) => {
    setOptimisticVol(val)
    if (volDebounceRef.current) clearTimeout(volDebounceRef.current)
    volDebounceRef.current = setTimeout(() => {
      setVolumeSafe(val)
      setOptimisticVol(null)
    }, 85)
  }

  const handleCastUrl = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = castUrl.trim()
    if (!/^https?:\/\//i.test(trimmed)) {
      showBanner('Enter a full URL starting with http:// or https://')
      return
    }
    sendAction('Open URL on TV', () => webosManager.apps.openUrl(trimmed))
    setCastUrl('')
  }

  const handleSendToast = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = toastDraft.trim()
    if (!trimmed) return
    sendAction('TV Toast', () => webosManager.commands.showToast(trimmed))
    setToastDraft('')
  }

  const activeAppLabel =
    installedApps.find((a) => a.id === status.foregroundApp?.appId)?.title ||
    status.foregroundApp?.appId ||
    'Unknown'

  return (
    <div className="mx-auto max-w-5xl px-3 pb-24 pt-3 sm:px-4">
      {/* 4-Mode Switcher Tablist */}
      <div
        role="tablist"
        aria-label="Remote control mode"
        className="mx-auto mb-4 grid max-w-[440px] grid-cols-4 rounded-2xl border border-white/[0.08] bg-[#111317] p-1"
      >
        {MODES.map(({ id, label, icon: Icon }) => {
          const selected = mode === id
          return (
            <button
              key={id}
              id={`mode-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setMode(id)}
              className="mode-tab flex items-center justify-center gap-1 rounded-xl px-1.5 py-2 text-[10.5px] font-semibold sm:text-xs"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          )
        })}
      </div>

      {/* Responsive Desktop Two-Column / Mobile Centered Single-Column */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(360px,420px)_1fr] lg:justify-center">
        <div>
          {mode === 'remote' && <FullRemote />}
          {mode === 'gesture' && <GesturePad />}
          {mode === 'pointer' && <MagicPointer />}
          {mode === 'keyboard' && <VirtualKeyboard />}
        </div>

        {/* Desktop Companion Panel */}
        <aside className="hidden space-y-4 lg:block">
          <section className="surface-panel rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Live Television Status
              </h2>
              {status.connectionState !== 'connected' && (
                <button
                  type="button"
                  onClick={() => setAddTVModalOpen(true)}
                  className="rounded-lg bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-white hover:brightness-110"
                >
                  Connect TV
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white/[0.06] bg-black/25 p-3">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Model
                </div>
                <div className="mt-1 font-semibold text-white">
                  {status.activeTV?.deviceInfo?.modelName ?? 'Not connected'}
                </div>
                <div className="tabular mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  {status.activeTV?.deviceInfo?.deviceOSReleaseVersion
                    ? `webOS ${status.activeTV.deviceInfo.deviceOSReleaseVersion}`
                    : status.activeTV?.deviceInfo?.firmwareMajor
                      ? `FW ${status.activeTV.deviceInfo.firmwareMajor}.${status.activeTV.deviceInfo.firmwareMinor ?? '0'}`
                      : 'Expected webOS 5.x'}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.06] bg-black/25 p-3">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Now Running
                </div>
                <div className="mt-1 truncate font-semibold text-white">
                  {status.connectionState === 'connected' ? activeAppLabel : '—'}
                </div>
                <div className="tabular mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                  {status.currentChannel
                    ? `CH ${status.currentChannel.channelNumber} · ${status.currentChannel.channelName}`
                    : status.pointerConnected
                      ? 'Pointer socket active'
                      : 'Pointer idle'}
                </div>
              </div>
            </div>

            {/* Optimistic Debounced Volume Slider */}
            <div className="mt-4 rounded-xl border border-white/[0.06] bg-black/25 p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                  {status.volume?.muted ? (
                    <VolumeX className="h-4 w-4 text-[var(--accent)]" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-[var(--text-secondary)]" />
                  )}
                  Volume {activeTVVolumeCap < 100 && <span className="text-[10px] text-amber-300">(cap {activeTVVolumeCap})</span>}
                </span>
                <span className="tabular font-semibold text-white">
                  {status.volume ? `${displayedVol} / ${status.volume.maxVolume ?? 100}` : '—'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.min(activeTVVolumeCap, status.volume?.maxVolume ?? 100)}
                value={displayedVol}
                disabled={status.connectionState !== 'connected'}
                onChange={(e) => handleVolumeSlide(Number(e.target.value))}
                className="w-full accent-[var(--accent)] disabled:opacity-35"
              />
            </div>

            {/* Sound Output Switcher */}
            <div className="mt-3">
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Audio Output {status.soundOutput ? `· ${status.soundOutput}` : ''}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SOUND_OUTPUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={status.connectionState !== 'connected'}
                    onClick={() =>
                      sendAction(`Audio → ${opt.label}`, () => webosManager.setSoundOutput(opt.id))
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-medium transition disabled:opacity-40 ${
                      status.soundOutput === opt.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
                        : 'border-white/10 bg-white/[0.03] text-[var(--text-secondary)] hover:bg-white/[0.07]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Scenes / Macros & Sleep Timer */}
          <section className="surface-panel rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <Sparkles className="h-3.5 w-3.5" />
                Scenes & Sleep Timer
              </h2>
              {sleepRemainingSec !== null && (
                <button
                  type="button"
                  onClick={() => setSleepTimer(null)}
                  className="tabular rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200"
                >
                  Cancel ({Math.ceil(sleepRemainingSec / 60)}m)
                </button>
              )}
            </div>

            <div className="mb-3 flex flex-wrap gap-2">
              {settings.macros.map((macro) => (
                <button
                  key={macro.id}
                  type="button"
                  onClick={() => runMacro(macro)}
                  className="hw-key rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {macro.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <Clock className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {[15, 30, 60, 90].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setSleepTimer(min)}
                  className="hw-key tabular rounded-lg px-2.5 py-1 text-[10.5px] font-medium"
                >
                  {min}m
                </button>
              ))}
            </div>
          </section>

          {/* Quick Inputs, URL Cast & Toast */}
          <section className="surface-panel space-y-3 rounded-2xl p-5">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Cable className="h-3.5 w-3.5" />
              Inputs, Cast URL & TV Toast
            </h2>
            {externalInputs.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {externalInputs.map((input) => (
                  <button
                    key={input.id}
                    type="button"
                    onClick={() =>
                      sendAction(`Switch to ${input.label}`, () =>
                        webosManager.apps.switchInput(input.id),
                      )
                    }
                    className="hw-key flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium"
                  >
                    <span className="truncate">{input.label}</span>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        input.connected ? 'bg-emerald-400' : 'bg-zinc-600'
                      }`}
                    />
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleCastUrl} className="flex gap-2">
              <input
                type="url"
                value={castUrl}
                onChange={(e) => setCastUrl(e.target.value)}
                placeholder="https://example.com → TV Browser"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
              />
              <button type="submit" className="hw-key flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold">
                <Globe className="h-3.5 w-3.5" />
                Open
              </button>
            </form>

            <form onSubmit={handleSendToast} className="flex gap-2">
              <input
                type="text"
                value={toastDraft}
                onChange={(e) => setToastDraft(e.target.value)}
                placeholder="Send message banner to TV screen…"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
              />
              <button type="submit" className="hw-key flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold">
                <MessageSquare className="h-3.5 w-3.5" />
                Toast
              </button>
            </form>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => sendAction('Picture Settings', () => webosManager.commands.openSettings('picture'))}
                className="hw-key flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-medium"
              >
                <Sliders className="h-3.5 w-3.5" />
                Picture
              </button>
              <button
                type="button"
                onClick={() => sendAction('Sound Settings', () => webosManager.commands.openSettings('sound'))}
                className="hw-key flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-medium"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Sound
              </button>
              <button
                type="button"
                onClick={() => sendButton('CC')}
                className="hw-key flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[11px] font-medium"
              >
                <Zap className="h-3.5 w-3.5" />
                Subtitles
              </button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
