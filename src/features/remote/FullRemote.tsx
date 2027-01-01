import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FastForward,
  Home,
  Info,
  List,
  Mic,
  MonitorOff,
  MoreHorizontal,
  Pause,
  Play,
  Power,
  Rewind,
  Settings,
  Square,
  Tv,
  VolumeX,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTV } from '../../app/TVContext'
import { useHoldRepeat } from '../../hooks/useHoldRepeat'
import { bridgeClientService } from '../../services/bridge/BridgeClientService'
import { isNativeApp, nativeSendWakeOnLan } from '../../services/native/NativeTransport'
import { feedbackService } from '../../services/feedback/FeedbackService'
import { webosManager } from '../../services/webos/WebOSConnectionManager'

function RepeatButton({
  action,
  className,
  ariaLabel,
  id,
  children,
}: {
  action: () => void
  className: string
  ariaLabel: string
  id?: string
  children: React.ReactNode
}) {
  const hold = useHoldRepeat(action)
  return (
    <button
      id={id}
      type="button"
      aria-label={ariaLabel}
      className={className}
      {...hold}
    >
      {children}
    </button>
  )
}

export function FullRemote() {
  const {
    status,
    savedTVs,
    settings,
    updateSettings,
    sendButton,
    sendAction,
    volumeUpSafe,
    volumeDownSafe,
    toggleMuteSafe,
    launchShortcut,
    setVoiceModalOpen,
    showBanner,
    sleepRemainingSec,
  } = useTV()
  const [wheelHint, setWheelHint] = useState<'up' | 'down' | null>(null)
  const [stbInfoOpen, setStbInfoOpen] = useState(false)
  const [dialBuffer, setDialBuffer] = useState('')
  const dialTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressTriggeredRef = useRef(false)

  useEffect(() => {
    return () => {
      if (dialTimerRef.current) clearTimeout(dialTimerRef.current)
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
    }
  }, [])

  const submitDialBuffer = (value: string) => {
    if (dialTimerRef.current) {
      clearTimeout(dialTimerRef.current)
      dialTimerRef.current = null
    }
    setDialBuffer('')
    if (!value) return
    sendAction(`Tune Ch ${value}`, () => webosManager.apps.openChannel({ channelNumber: value }))
  }

  const handleDigitTap = (digit: '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9') => {
    sendButton(digit)
    const next = (dialBuffer + digit).slice(-4)
    setDialBuffer(next)
    if (dialTimerRef.current) clearTimeout(dialTimerRef.current)
    dialTimerRef.current = setTimeout(() => {
      setDialBuffer('')
    }, 2200)
  }

  const startDigitPress = (digit: '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9') => {
    longPressTriggeredRef.current = false
    const qa = settings.quickAccess[digit]
    if (!qa) return
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true
      feedbackService.tap('heavy')
      if (qa.appId) {
        sendAction(`Quick Access: ${qa.label}`, () => webosManager.apps.launchApp(qa.appId!), 'medium')
      } else if (qa.channelNumber) {
        sendAction(`Quick Access: CH ${qa.channelNumber}`, () =>
          webosManager.apps.openChannel({ channelNumber: qa.channelNumber }),
        )
      }
    }, 650)
  }

  const endDigitPress = (digit: '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9') => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    if (!longPressTriggeredRef.current) {
      handleDigitTap(digit)
    }
  }

  const handleChannelUp = () => sendAction('Channel Up', () => webosManager.commands.channelUp())
  const handleChannelDown = () => sendAction('Channel Down', () => webosManager.commands.channelDown())

  const handlePowerButton = () => {
    if (status.connectionState !== 'connected') {
      const targetTV =
        savedTVs.find((t) => t.id === status.activeTV?.id) ??
        status.activeTV ??
        savedTVs.find((t) => t.deviceInfo?.wifiMac || t.deviceInfo?.wiredMac) ??
        savedTVs[0]
      const mac = targetTV?.deviceInfo?.wifiMac || targetTV?.deviceInfo?.wiredMac
      if (isNativeApp() && mac) {
        feedbackService.tap('heavy')
        void nativeSendWakeOnLan(mac, targetTV?.host)
          .then((res) => {
            const detail =
              res && Array.isArray(res.targets) && res.targets.length > 0
                ? `${res.bursts ?? 5}x bursts → ${res.targets.join(', ')}`
                : 'ports 7 & 9'
            showBanner(`Wake-on-LAN sent (${detail})`)
          })
          .catch((err) => showBanner(err instanceof Error ? err.message : String(err)))
        return
      }
      if (settings.bridgeUrl && mac) {
        feedbackService.tap('heavy')
        void bridgeClientService
          .sendWakeOnLan(settings.bridgeUrl, mac)
          .then(() => showBanner('Wake-on-LAN magic packet sent via local bridge'))
          .catch((err) => showBanner(err instanceof Error ? err.message : String(err)))
        return
      }
      showBanner(
        isNativeApp()
          ? 'No TV MAC saved yet — connect once while TV is on, or enter it in Settings.'
          : 'TV is off/disconnected. For true Power-On, use the Android app or local bridge.',
      )
      return
    }
    sendAction('Power Off', () => webosManager.commands.turnOff(), 'heavy')
  }

  const handleScreenOff = () => {
    sendAction(
      status.screenOff ? 'Screen On' : 'Screen Off',
      async () => {
        const nowOff = await webosManager.toggleScreenOff()
        showBanner(nowOff ? 'TV screen off (audio only)' : 'TV screen restored')
      },
      'medium',
    )
  }

  const handleWheelScroll = (direction: 'up' | 'down') => {
    feedbackService.tick()
    setWheelHint(direction)
    setTimeout(() => setWheelHint(null), 220)
    const sign = settings.pointer.invertScroll ? -1 : 1
    const dy = (direction === 'up' ? 1 : -1) * Math.round(4 * settings.pointer.scrollSensitivity) * sign
    if (status.connectionState !== 'connected') {
      showBanner('Connect to your LG TV first')
      return
    }
    try {
      webosManager.pointer.sendScroll(0, dy)
    } catch {
      sendButton(direction === 'up' ? 'UP' : 'DOWN')
    }
  }

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

  return (
    <div className="remote-chassis mx-auto w-full max-w-[392px] rounded-[2.4rem] px-4 py-5 sm:px-5 sm:py-6">
      {/* Power Row */}
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <button
            id="btn-power-tv"
            type="button"
            onClick={handlePowerButton}
            aria-label="TV Power"
            title="Turn off TV (or Wake-on-LAN)"
            className="hw-key hw-key-power flex h-11 w-11 items-center justify-center rounded-full"
          >
            <Power className="h-5 w-5" />
          </button>
          <button
            id="btn-screen-off"
            type="button"
            onClick={handleScreenOff}
            aria-label={status.screenOff ? 'Turn TV screen on' : 'Screen Off (audio only)'}
            title="Screen Off / Audio-Only mode"
            className={`hw-key flex h-9 w-9 items-center justify-center rounded-full ${
              status.screenOff ? 'border-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            <MonitorOff className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center">
          <span className="text-[10px] font-semibold tracking-[0.22em] text-[var(--text-muted)]">
            LP MAGIC PRO
          </span>
          <span className="tabular mt-0.5 text-[9px] tracking-wider text-zinc-500">
            {sleepRemainingSec !== null
              ? `SLEEP ${Math.ceil(sleepRemainingSec / 60)}m`
              : status.activeTV?.deviceInfo?.modelName || 'UN73006LA'}
          </span>
        </div>

        <button
          id="btn-power-stb"
          type="button"
          onClick={() => {
            feedbackService.tap('light')
            setStbInfoOpen((v) => !v)
            showBanner('STB Power uses physical IR/Bluetooth blaster — unsupported over SSAP Wi-Fi.')
          }}
          aria-label="Set-top box power (IR hardware required)"
          className="hw-key flex h-11 w-11 flex-col items-center justify-center rounded-full text-[9px] font-semibold tracking-tight text-[var(--text-secondary)]"
        >
          <Tv className="h-3.5 w-3.5" />
          <span className="mt-0.5 leading-none">STB</span>
        </button>
      </div>

      {/* Compact / Full Keypad Toggle */}
      <div className="mb-3 flex justify-center">
        <button
          id="btn-toggle-compact"
          type="button"
          onClick={() => {
            feedbackService.tap('light')
            updateSettings((prev) => ({ ...prev, compactRemoteMode: !prev.compactRemoteMode }))
          }}
          className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[10px] font-semibold tracking-wide text-[var(--text-secondary)] transition hover:bg-white/[0.08] hover:text-white"
        >
          {settings.compactRemoteMode ? 'Show 0–9 Keypad (Full)' : 'Compact Mode (Hide 0–9)'}
        </button>
      </div>

      {stbInfoOpen && (
        <div className="mb-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[10.5px] leading-snug text-amber-200">
          Set-top box power on the physical Magic Remote uses infrared (IR) Universal Control.
          It is not exposed by LG webOS over Wi-Fi SSAP.
        </div>
      )}

      {/* Floating Channel Dial Buffer */}
      {dialBuffer && (
        <div className="mb-2.5 flex items-center justify-between rounded-xl border border-[var(--accent-ring)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs">
          <span className="tabular font-bold tracking-widest text-white">CH {dialBuffer}</span>
          <button
            type="button"
            onClick={() => submitDialBuffer(dialBuffer)}
            className="rounded-lg bg-[var(--accent)] px-2.5 py-0.5 text-[10.5px] font-semibold text-white"
          >
            Tune
          </button>
        </div>
      )}

      {/* Numeric Keypad (collapsible in Compact Mode) */}
      {!settings.compactRemoteMode && (
      <div className="mb-3 grid grid-cols-3 gap-1.5">
        {digits.map((digit) => {
          const hasQA = Boolean(settings.quickAccess[digit])
          return (
            <button
              key={digit}
              id={`btn-num-${digit}`}
              type="button"
              onPointerDown={() => startDigitPress(digit)}
              onPointerUp={() => endDigitPress(digit)}
              onPointerCancel={() => {
                if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
              }}
              className="hw-key tabular relative flex h-9 items-center justify-center rounded-xl text-[14px] font-semibold"
              title={hasQA ? `Hold for Quick Access: ${settings.quickAccess[digit].label}` : undefined}
            >
              {digit}
              {hasQA && (
                <span className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              )}
            </button>
          )
        })}
        <button
          id="btn-list"
          type="button"
          onClick={() => sendButton('LIST')}
          className="hw-key flex h-9 items-center justify-center gap-1 rounded-xl text-[10.5px] font-semibold tracking-wide text-[var(--text-secondary)]"
        >
          <List className="h-3.5 w-3.5" />
          LIST
        </button>
        <button
          id="btn-num-0"
          type="button"
          onClick={() => handleDigitTap('0')}
          className="hw-key tabular flex h-9 items-center justify-center rounded-xl text-[14px] font-semibold"
        >
          0
        </button>
        <button
          id="btn-more"
          type="button"
          aria-label="More options"
          onClick={() => sendButton('MORE')}
          className="hw-key flex h-9 items-center justify-center gap-1 rounded-xl text-[10.5px] font-semibold text-[var(--text-secondary)]"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </div>
      )}

      {/* Quick Utility Strip */}
      <div className="mb-3 grid grid-cols-4 gap-1.5">
        <button
          id="btn-guide"
          type="button"
          onClick={() => sendButton('GUIDE')}
          className="hw-key flex h-8 items-center justify-center rounded-lg text-[10px] font-semibold tracking-wide text-[var(--text-secondary)]"
        >
          GUIDE
        </button>
        <button
          id="btn-input"
          type="button"
          onClick={() => sendButton('INPUT_HUB')}
          className="hw-key flex h-8 items-center justify-center rounded-lg text-[10px] font-semibold tracking-wide text-[var(--text-secondary)]"
        >
          INPUT
        </button>
        <button
          id="btn-adsap"
          type="button"
          onClick={() => sendButton('AD')}
          className="hw-key flex h-8 items-center justify-center rounded-lg text-[10px] font-semibold tracking-tight text-[var(--text-secondary)]"
        >
          AD/SAP
        </button>
        <button
          id="btn-info"
          type="button"
          aria-label="Info"
          onClick={() => sendButton('INFO')}
          className="hw-key flex h-8 items-center justify-center rounded-lg text-[var(--text-secondary)]"
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Volume Rocker | Mic & Mute | Channel Rocker */}
      <div className="mb-3.5 grid grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-4 px-2">
        <div className="hw-rocker flex w-[68px] flex-col overflow-hidden rounded-full">
          <RepeatButton
            id="btn-vol-up"
            ariaLabel="Volume Up"
            action={volumeUpSafe}
            className="flex h-11 items-center justify-center text-white transition active:bg-white/10"
          >
            <span className="text-lg font-medium">+</span>
          </RepeatButton>
          <div className="py-0.5 text-center text-[9px] font-semibold tracking-[0.14em] text-[var(--text-muted)]">
            VOL
          </div>
          <RepeatButton
            id="btn-vol-down"
            ariaLabel="Volume Down"
            action={volumeDownSafe}
            className="flex h-11 items-center justify-center text-white transition active:bg-white/10"
          >
            <span className="text-lg font-medium">−</span>
          </RepeatButton>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <button
            id="btn-mic"
            type="button"
            aria-label="Voice input (phone speech-to-text)"
            onClick={() => {
              feedbackService.tap('medium')
              setVoiceModalOpen(true)
            }}
            className="hw-key flex h-12 w-12 items-center justify-center rounded-full border-[var(--accent-ring)] text-[var(--accent)]"
          >
            <Mic className="h-5 w-5" />
          </button>
          <button
            id="btn-mute"
            type="button"
            aria-label={status.volume?.muted ? 'Unmute' : 'Mute'}
            onClick={toggleMuteSafe}
            className={`hw-key flex h-10 w-10 items-center justify-center rounded-full ${
              status.volume?.muted ? 'border-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-secondary)]'
            }`}
          >
            <VolumeX className="h-4 w-4" />
          </button>
        </div>

        <div className="hw-rocker flex w-[68px] flex-col overflow-hidden rounded-full">
          <RepeatButton
            id="btn-ch-up"
            ariaLabel="Channel Up"
            action={handleChannelUp}
            className="flex h-11 items-center justify-center text-white transition active:bg-white/10"
          >
            <ChevronUp className="h-5 w-5" />
          </RepeatButton>
          <div className="py-0.5 text-center text-[9px] font-semibold tracking-[0.14em] text-[var(--text-muted)]">
            CH
          </div>
          <RepeatButton
            id="btn-ch-down"
            ariaLabel="Channel Down"
            action={handleChannelDown}
            className="flex h-11 items-center justify-center text-white transition active:bg-white/10"
          >
            <ChevronDown className="h-5 w-5" />
          </RepeatButton>
        </div>
      </div>

      {/* Navigation Trio */}
      <div className="mb-3.5 grid grid-cols-3 gap-2">
        <button
          id="btn-back"
          type="button"
          onClick={() => sendButton('BACK')}
          className="hw-key flex h-10 items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>BACK</span>
        </button>
        <button
          id="btn-home"
          type="button"
          aria-label="Home"
          onClick={() => sendButton('HOME')}
          className="hw-key flex h-10 items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold text-white"
        >
          <Home className="h-4 w-4 text-[var(--accent)]" />
          <span>HOME</span>
        </button>
        <button
          id="btn-settings"
          type="button"
          aria-label="TV Settings"
          onClick={() => sendAction('Settings', () => webosManager.commands.openSettings())}
          className="hw-key flex h-10 items-center justify-center rounded-xl text-[var(--text-secondary)]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Central Magic Wheel + D-Pad */}
      <div className="mb-3.5 flex flex-col items-center">
        <div
          className="hw-wheel-ring relative flex h-[200px] w-[200px] items-center justify-center rounded-full"
          onWheel={(e) => {
            e.preventDefault()
            handleWheelScroll(e.deltaY < 0 ? 'up' : 'down')
          }}
        >
          <RepeatButton
            id="btn-nav-up"
            ariaLabel="Navigate Up"
            action={() => sendButton('UP')}
            className="absolute top-2 left-1/2 flex h-12 w-16 -translate-x-1/2 items-center justify-center rounded-full text-zinc-200 transition hover:text-white active:scale-95"
          >
            <ChevronUp className="h-6 w-6" />
          </RepeatButton>

          <RepeatButton
            id="btn-nav-down"
            ariaLabel="Navigate Down"
            action={() => sendButton('DOWN')}
            className="absolute bottom-2 left-1/2 flex h-12 w-16 -translate-x-1/2 items-center justify-center rounded-full text-zinc-200 transition hover:text-white active:scale-95"
          >
            <ChevronDown className="h-6 w-6" />
          </RepeatButton>

          <RepeatButton
            id="btn-nav-left"
            ariaLabel="Navigate Left"
            action={() => sendButton('LEFT')}
            className="absolute left-2 top-1/2 flex h-16 w-12 -translate-y-1/2 items-center justify-center rounded-full text-zinc-200 transition hover:text-white active:scale-95"
          >
            <ChevronLeft className="h-6 w-6" />
          </RepeatButton>

          <RepeatButton
            id="btn-nav-right"
            ariaLabel="Navigate Right"
            action={() => sendButton('RIGHT')}
            className="absolute right-2 top-1/2 flex h-16 w-12 -translate-y-1/2 items-center justify-center rounded-full text-zinc-200 transition hover:text-white active:scale-95"
          >
            <ChevronRight className="h-6 w-6" />
          </RepeatButton>

          <button
            id="btn-nav-ok"
            type="button"
            aria-label="OK / Select"
            onClick={() => sendButton('ENTER')}
            className="hw-wheel-core flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full text-white transition"
          >
            <span className="text-[13px] font-bold tracking-wider">OK</span>
            <span className="mt-0.5 text-[8.5px] font-medium tracking-[0.16em] text-[var(--text-muted)]">
              WHEEL
            </span>
          </button>
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <button
            id="btn-scroll-up"
            type="button"
            onClick={() => handleWheelScroll('up')}
            className={`hw-key flex h-7 items-center gap-1 rounded-full px-3 text-[10px] font-medium ${
              wheelHint === 'up' ? 'border-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            <ChevronUp className="h-3 w-3" />
            Scroll Up
          </button>
          <button
            id="btn-scroll-down"
            type="button"
            onClick={() => handleWheelScroll('down')}
            className={`hw-key flex h-7 items-center gap-1 rounded-full px-3 text-[10px] font-medium ${
              wheelHint === 'down' ? 'border-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            <ChevronDown className="h-3 w-3" />
            Scroll Down
          </button>
        </div>
      </div>

      {/* Streaming Shortcuts */}
      <div className="mb-3 grid grid-cols-3 gap-2">
        {settings.shortcuts.map((slot) => (
          <button
            key={slot.slotId}
            id={`btn-shortcut-${slot.slotId}`}
            type="button"
            onClick={() => launchShortcut(slot.slotId)}
            className="hw-key flex h-10 items-center justify-center rounded-xl px-1.5 text-[10.5px] font-extrabold tracking-wide"
            style={{ color: slot.accent ?? '#f3f4f6' }}
          >
            <span className="truncate">{slot.label}</span>
          </button>
        ))}
      </div>

      {/* Pinned Favorite Apps Strip */}
      {settings.pinnedApps.length > 0 && (
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-0.5">
          {settings.pinnedApps.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() =>
                sendAction(`Launch ${app.title}`, () => webosManager.apps.launchApp(app.id), 'light')
              }
              className="hw-key shrink-0 rounded-lg px-2.5 py-1.5 text-[10.5px] font-medium text-zinc-200"
            >
              {app.title}
            </button>
          ))}
        </div>
      )}

      {/* Coloured Buttons */}
      <div className="mb-3 grid grid-cols-4 gap-2 px-1">
        {(
          [
            { key: 'RED', color: '#dc2626', label: 'Red' },
            { key: 'GREEN', color: '#16a34a', label: 'Green' },
            { key: 'YELLOW', color: '#eab308', label: 'Yellow' },
            { key: 'BLUE', color: '#2563eb', label: 'Blue' },
          ] as const
        ).map(({ key, color, label }) => (
          <button
            key={key}
            id={`btn-color-${key.toLowerCase()}`}
            type="button"
            aria-label={`${label} button`}
            onClick={() => sendButton(key)}
            className="hw-key flex h-6 items-center justify-center rounded-full"
          >
            <span className="h-2.5 w-6 rounded-full" style={{ backgroundColor: color }} />
          </button>
        ))}
      </div>

      {/* Media Playback Row */}
      <div className="grid grid-cols-5 gap-1.5">
        <button
          id="btn-media-rew"
          type="button"
          aria-label="Rewind"
          onClick={() => sendAction('Rewind', () => webosManager.media.rewind())}
          className="hw-key flex h-9 items-center justify-center rounded-xl text-[var(--text-secondary)]"
        >
          <Rewind className="h-4 w-4" />
        </button>
        <button
          id="btn-media-play"
          type="button"
          aria-label="Play"
          onClick={() => sendAction('Play', () => webosManager.media.play())}
          className="hw-key flex h-9 items-center justify-center rounded-xl text-white"
        >
          <Play className="h-4 w-4" />
        </button>
        <button
          id="btn-media-pause"
          type="button"
          aria-label="Pause"
          onClick={() => sendAction('Pause', () => webosManager.media.pause())}
          className="hw-key flex h-9 items-center justify-center rounded-xl text-white"
        >
          <Pause className="h-4 w-4" />
        </button>
        <button
          id="btn-media-stop"
          type="button"
          aria-label="Stop"
          onClick={() => sendAction('Stop', () => webosManager.media.stop())}
          className="hw-key flex h-9 items-center justify-center rounded-xl text-[var(--text-secondary)]"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
        <button
          id="btn-media-ff"
          type="button"
          aria-label="Fast Forward"
          onClick={() => sendAction('Fast Forward', () => webosManager.media.fastForward())}
          className="hw-key flex h-9 items-center justify-center rounded-xl text-[var(--text-secondary)]"
        >
          <FastForward className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
