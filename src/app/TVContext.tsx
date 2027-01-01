import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useWakeLock } from '../hooks/useWakeLock'
import { feedbackService } from '../services/feedback/FeedbackService'
import {
  isNativeApp,
  nativeSendWakeOnLan,
  nativeSetHardwareVolumeKeys,
  nativeSubscribeAppLifecycle,
  nativeSubscribeHardwareKey,
  nativeSubscribeRemoteAction,
  nativeUpdateNotificationRemote,
} from '../services/native/NativeTransport'
import { tvStorageService } from '../services/storage/TVStorageService'
import { webosManager } from '../services/webos/WebOSConnectionManager'
import { webosDiscoveryService } from '../services/webos/WebOSDiscoveryService'
import type {
  AppSettings,
  ConnectionProtocol,
  SavedTV,
  TVApp,
  TVChannel,
  TVInput,
  TVMacro,
  TVStatusSnapshot,
  WebOSButtonName,
} from '../types/webos'
import { diagnosticLogger } from '../utils/logger'

interface TVContextValue {
  status: TVStatusSnapshot
  savedTVs: SavedTV[]
  settings: AppSettings
  installedApps: TVApp[]
  externalInputs: TVInput[]
  channels: TVChannel[]
  appsLoading: boolean
  toastMessage: string | null
  pairingModalOpen: boolean
  addTVModalOpen: boolean
  voiceModalOpen: boolean
  sleepRemainingSec: number | null
  keyboardHistory: string[]
  setPairingModalOpen: (open: boolean) => void
  setAddTVModalOpen: (open: boolean) => void
  setVoiceModalOpen: (open: boolean) => void
  showBanner: (message: string) => void
  connectToTV: (tv: SavedTV) => Promise<void>
  addAndConnectTV: (input: {
    name?: string
    host: string
    protocol: ConnectionProtocol
    port?: number
  }) => Promise<SavedTV>
  disconnectTV: () => void
  forgetTV: (tvId: string) => void
  updateTVVolumeCap: (tvId: string, volumeCap: number | undefined) => void
  updateTVMac: (tvId: string, mac: string) => void
  updateSettings: (updater: (prev: AppSettings) => AppSettings) => void
  sendButton: (button: WebOSButtonName) => void
  sendAction: (label: string, fn: () => Promise<void>, strength?: 'light' | 'medium' | 'heavy') => void
  volumeUpSafe: () => void
  volumeDownSafe: () => void
  setVolumeSafe: (volume: number) => void
  toggleMuteSafe: () => void
  refreshCatalog: () => Promise<void>
  launchShortcut: (slotId: 'netflix' | 'prime' | 'movies') => void
  togglePinApp: (app: { id: string; title: string }) => void
  runMacro: (macro: TVMacro) => void
  saveMacro: (macro: TVMacro) => void
  deleteMacro: (macroId: string) => void
  setSleepTimer: (minutes: number | null) => void
  recordKeyboardText: (text: string) => void
  clearKeyboardHistory: () => void
  reloadFromStorage: () => void
}

const TVContext = createContext<TVContextValue | null>(null)

export function TVProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<TVStatusSnapshot>(() => webosManager.getSnapshot())
  const [savedTVs, setSavedTVs] = useState<SavedTV[]>(() => tvStorageService.getSavedTVs())
  const [settings, setSettings] = useState<AppSettings>(() => tvStorageService.getSettings())
  const [installedApps, setInstalledApps] = useState<TVApp[]>([])
  const [externalInputs, setExternalInputs] = useState<TVInput[]>([])
  const [channels, setChannels] = useState<TVChannel[]>([])
  const [appsLoading, setAppsLoading] = useState(false)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [pairingModalOpen, setPairingModalOpen] = useState(false)
  const [addTVModalOpen, setAddTVModalOpen] = useState(false)
  const [voiceModalOpen, setVoiceModalOpen] = useState(false)
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null)
  const [keyboardHistory, setKeyboardHistory] = useState<string[]>(() =>
    tvStorageService.getKeyboardHistory(),
  )
  const pendingSharedUrlRef = useRef<string | null>(null)

  useWakeLock(settings.keepScreenAwake)

  const showBanner = useCallback((message: string) => {
    setToastMessage(message)
  }, [])

  // Auto-detect same-origin LP LG Magic Remote Pro bridge when served via `npm run bridge`
  useEffect(() => {
    if (typeof window === 'undefined' || window.location.protocol !== 'http:') return
    let cancelled = false
    void fetch('./api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok || !data?.service?.includes('bridge')) return
        const origin = window.location.origin
        setSettings((prev) => {
          if (prev.bridgeUrl === origin) return prev
          const next = { ...prev, bridgeUrl: origin }
          tvStorageService.saveSettings(next)
          return next
        })
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // Detect Web Share Target URL parameter on launch
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const shared = params.get('url') || params.get('text')
    if (shared && /^https?:\/\//i.test(shared.trim())) {
      pendingSharedUrlRef.current = shared.trim()
      showBanner('Shared link ready — connect to TV to open in TV Browser')
    }
  }, [showBanner])

  // Instant reconnect / ping on Android resume, phone unlock, tab refocus, or Wi-Fi restore
  useEffect(() => {
    const onVisibility = () => {
      webosManager.setBackgrounded(document.visibilityState !== 'visible')
    }
    const onFocus = () => {
      void webosManager.handleVisibilityResume()
    }
    const onOnline = () => {
      void webosManager.handleVisibilityResume()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    window.addEventListener('pageshow', onFocus)
    window.addEventListener('online', onOnline)

    let unsubNative: (() => void) | undefined
    let mounted = true
    if (isNativeApp()) {
      void nativeSubscribeAppLifecycle((state) => {
        webosManager.setBackgrounded(state === 'pause')
      }).then((fn) => {
        if (mounted) unsubNative = fn
        else fn()
      })
    }

    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('pageshow', onFocus)
      window.removeEventListener('online', onOnline)
      unsubNative?.()
    }
  }, [])

  // Sleep timer countdown
  useEffect(() => {
    if (sleepRemainingSec === null) return
    if (sleepRemainingSec <= 0) {
      setSleepRemainingSec(null)
      if (webosManager.socket.isOpen) {
        void webosManager.commands.turnOff().catch(() => undefined)
        showBanner('Sleep timer triggered — TV turning off')
      }
      return
    }
    const timer = setTimeout(() => {
      setSleepRemainingSec((prev) => (prev === null ? null : prev - 1))
    }, 1000)
    return () => clearTimeout(timer)
  }, [sleepRemainingSec, showBanner])

  useEffect(() => {
    if (!toastMessage) return
    const timer = setTimeout(() => setToastMessage(null), 2800)
    return () => clearTimeout(timer)
  }, [toastMessage])

  useEffect(() => {
    feedbackService.configure({
      haptics: settings.haptics,
      scrollHaptics: settings.scrollHaptics,
      buttonSound: settings.buttonSound,
    })
    document.documentElement.dataset.accent = settings.accent
    document.documentElement.dataset.theme = settings.theme
    if (isNativeApp()) {
      void nativeSetHardwareVolumeKeys(settings.hardwareVolumeKeys)
    }
  }, [settings])

  // Auto-connect once on launch to the last paired TV
  const autoConnectRanRef = useRef(false)
  useEffect(() => {
    if (autoConnectRanRef.current) return
    autoConnectRanRef.current = true
    if (!settings.autoConnectOnLaunch) return
    const saved = tvStorageService.getSavedTVs()
    const preferredId = tvStorageService.getActiveTVId()
    const target =
      (preferredId ? saved.find((t) => t.id === preferredId && t.clientKey) : undefined) ??
      saved.find((t) => t.clientKey)
    if (target) {
      void webosManager.connect(target, { silent: true }).catch(() => undefined)
    }
  }, [settings.autoConnectOnLaunch])

  // Sync Android lock-screen / notification mini-remote and widget state
  useEffect(() => {
    if (!isNativeApp()) return
    const tv =
      savedTVs.find((t) => t.id === status.activeTV?.id) ??
      status.activeTV ??
      savedTVs.find((t) => t.clientKey) ??
      savedTVs[0]
    void nativeUpdateNotificationRemote({
      enabled: settings.notificationRemote && Boolean(tv),
      tvName: tv?.deviceInfo?.modelName || tv?.name || 'LG TV',
      connected: status.connectionState === 'connected',
      muted: status.volume?.muted ?? false,
      volume: status.volume?.volume,
      mac: tv?.deviceInfo?.wifiMac || tv?.deviceInfo?.wiredMac,
      host: tv?.host,
    })
  }, [savedTVs, settings.notificationRemote, status.activeTV, status.connectionState, status.volume])

  useEffect(() => {
    return webosManager.subscribe((next) => {
      setStatus(next)
      if (next.connectionState === 'awaiting_pairing') {
        setPairingModalOpen(true)
      }
      if (next.connectionState === 'connected') {
        setPairingModalOpen(false)
        setSavedTVs(tvStorageService.getSavedTVs())
        if (pendingSharedUrlRef.current) {
          const sharedUrl = pendingSharedUrlRef.current
          pendingSharedUrlRef.current = null
          void webosManager.apps.openUrl(sharedUrl).then(
            () => showBanner('Opened shared link on TV Browser'),
            () => undefined,
          )
        }
      }
    })
  }, [showBanner])

  const refreshCatalog = useCallback(async () => {
    if (!webosManager.socket.isOpen) return
    setAppsLoading(true)
    try {
      const [appsRes, inputsRes, chRes] = await Promise.allSettled([
        webosManager.apps.listLaunchPoints(),
        webosManager.apps.getExternalInputs(),
        webosManager.apps.getChannelList(),
      ])
      if (appsRes.status === 'fulfilled') setInstalledApps(appsRes.value)
      if (inputsRes.status === 'fulfilled') setExternalInputs(inputsRes.value)
      if (chRes.status === 'fulfilled') setChannels(chRes.value)
    } finally {
      setAppsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (status.connectionState === 'connected') {
      void refreshCatalog()
    } else if (status.connectionState === 'disconnected') {
      setInstalledApps([])
      setExternalInputs([])
      setChannels([])
    }
  }, [status.connectionState, refreshCatalog])

  const connectToTV = useCallback(
    async (tv: SavedTV) => {
      try {
        await webosManager.connect(tv)
        setSavedTVs(tvStorageService.getSavedTVs())
        showBanner(`Connected to ${tv.deviceInfo?.modelName ?? tv.name}`)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        showBanner(msg)
        throw err
      }
    },
    [showBanner],
  )

  const addAndConnectTV = useCallback(
    async (input: { name?: string; host: string; protocol: ConnectionProtocol; port?: number }) => {
      const resolvedPort = input.port ?? (input.protocol === 'wss' ? 3001 : 3000)
      const existing = savedTVs.find(
        (tv) => tv.host === input.host.trim() && tv.port === resolvedPort,
      )
      const tv = existing ?? webosDiscoveryService.createTVEntry({ ...input, port: resolvedPort })
      if (!existing) {
        setSavedTVs(tvStorageService.saveTV(tv))
      }
      setAddTVModalOpen(false)
      await connectToTV(tv)
      return tv
    },
    [connectToTV, savedTVs],
  )

  const disconnectTV = useCallback(() => {
    webosManager.disconnect()
    showBanner('Disconnected from TV')
  }, [showBanner])

  const forgetTV = useCallback(
    (tvId: string) => {
      if (status.activeTV?.id === tvId) {
        webosManager.disconnect()
      }
      setSavedTVs(tvStorageService.removeTV(tvId))
      showBanner('Saved TV removed')
    },
    [showBanner, status.activeTV?.id],
  )

  const updateTVVolumeCap = useCallback((tvId: string, volumeCap: number | undefined) => {
    const existing = tvStorageService.getSavedTVs().find((t) => t.id === tvId)
    if (!existing) return
    const updated = { ...existing, volumeCap }
    setSavedTVs(tvStorageService.saveTV(updated))
  }, [])

  const updateTVMac = useCallback(
    (tvId: string, mac: string) => {
      const cleaned = mac.replace(/[^a-fA-F0-9]/g, '').toUpperCase()
      const existing = tvStorageService.getSavedTVs().find((t) => t.id === tvId)
      if (!existing) return
      const formatted =
        cleaned.length === 12 ? (cleaned.match(/.{2}/g)?.join(':') ?? mac.trim()) : undefined
      const updated: SavedTV = {
        ...existing,
        deviceInfo: {
          ...(existing.deviceInfo ?? {}),
          wifiMac: formatted,
        },
      }
      setSavedTVs(tvStorageService.saveTV(updated))
      if (status.activeTV?.id === tvId) {
        setStatus((prev) =>
          prev.activeTV ? { ...prev, activeTV: { ...prev.activeTV, deviceInfo: updated.deviceInfo } } : prev,
        )
      }
      showBanner(formatted ? `Saved TV MAC: ${formatted}` : 'Cleared manual TV MAC')
    },
    [showBanner, status.activeTV?.id],
  )

  const updateSettings = useCallback((updater: (prev: AppSettings) => AppSettings) => {
    setSettings((prev) => {
      const next = updater(prev)
      tvStorageService.saveSettings(next)
      return next
    })
  }, [])

  const sendAction = useCallback(
    (label: string, fn: () => Promise<void>, strength: 'light' | 'medium' | 'heavy' = 'light') => {
      feedbackService.tap(strength)
      if (status.connectionState !== 'connected') {
        const pairedTarget = webosManager.getAutoReconnectTarget()
        if (pairedTarget && status.connectionState !== 'awaiting_pairing') {
          showBanner('Reconnecting to TV…')
          void webosManager
            .ensureConnected(5500)
            .then(() => fn())
            .catch((err) => {
              const msg = err instanceof Error ? err.message : String(err)
              diagnosticLogger.log('error', 'CMD', `${label} failed after reconnect: ${msg}`)
              showBanner(msg)
            })
          return
        }
        showBanner('Connect to your LG TV first')
        setAddTVModalOpen(true)
        return
      }
      fn().catch((err) => {
        const msg = err instanceof Error ? err.message : String(err)
        diagnosticLogger.log('error', 'CMD', `${label} failed: ${msg}`)
        showBanner(`${label}: ${msg}`)
      })
    },
    [showBanner, status.connectionState],
  )

  const sendButton = useCallback(
    (button: WebOSButtonName) => {
      sendAction(button, () => webosManager.commands.sendButton(button))
    },
    [sendAction],
  )

  const volumeUpSafe = useCallback(() => {
    const activeCap = savedTVs.find((t) => t.id === status.activeTV?.id)?.volumeCap
    sendAction('Volume Up', () => webosManager.commands.volumeUp(status.volume?.volume, activeCap))
  }, [savedTVs, sendAction, status.activeTV?.id, status.volume?.volume])

  const volumeDownSafe = useCallback(() => {
    sendAction('Volume Down', () => webosManager.commands.volumeDown())
  }, [sendAction])

  const setVolumeSafe = useCallback(
    (volume: number) => {
      const activeCap = savedTVs.find((t) => t.id === status.activeTV?.id)?.volumeCap
      sendAction(`Set Volume ${volume}`, () => webosManager.commands.setVolume(volume, activeCap))
    },
    [savedTVs, sendAction, status.activeTV?.id],
  )

  const toggleMuteSafe = useCallback(() => {
    const nextMuted = !(status.volume?.muted ?? false)
    sendAction(
      nextMuted ? 'Mute' : 'Unmute',
      () => webosManager.commands.setMute(nextMuted),
      'medium',
    )
  }, [sendAction, status.volume?.muted])

  const playingToggleRef = useRef(true)

  useEffect(() => {
    if (!isNativeApp()) return
    let unsubKey: (() => void) | undefined
    let unsubAction: (() => void) | undefined
    let mounted = true

    void nativeSubscribeHardwareKey((key) => {
      if (!settings.hardwareVolumeKeys) return
      if (key === 'VOLUME_UP') volumeUpSafe()
      else if (key === 'VOLUME_DOWN') volumeDownSafe()
    }).then((fn) => {
      if (mounted) unsubKey = fn
      else fn()
    })

    void nativeSubscribeRemoteAction((action) => {
      switch (action) {
        case 'vol_up':
          volumeUpSafe()
          break
        case 'vol_down':
          volumeDownSafe()
          break
        case 'mute':
          toggleMuteSafe()
          break
        case 'play_pause': {
          const next = !playingToggleRef.current
          playingToggleRef.current = next
          sendAction(next ? 'Play' : 'Pause', () =>
            next ? webosManager.media.play() : webosManager.media.pause(),
          )
          break
        }
        case 'power': {
          if (status.connectionState === 'connected') {
            sendAction('Power Off', () => webosManager.commands.turnOff(), 'heavy')
          } else {
            const tv = savedTVs.find((t) => t.id === status.activeTV?.id) ?? status.activeTV
            const mac = tv?.deviceInfo?.wifiMac || tv?.deviceInfo?.wiredMac
            if (mac) {
              void nativeSendWakeOnLan(mac, tv?.host).catch(() => undefined)
            }
          }
          break
        }
      }
    }).then((fn) => {
      if (mounted) unsubAction = fn
      else fn()
    })

    return () => {
      mounted = false
      unsubKey?.()
      unsubAction?.()
    }
  }, [
    savedTVs,
    sendAction,
    settings.hardwareVolumeKeys,
    status.activeTV,
    status.connectionState,
    toggleMuteSafe,
    volumeDownSafe,
    volumeUpSafe,
  ])

  const launchShortcut = useCallback(
    (slotId: 'netflix' | 'prime' | 'movies') => {
      const slot = settings.shortcuts.find((s) => s.slotId === slotId)
      if (!slot) return
      const resolvedId = webosManager.apps.resolveShortcutAppId(slot, installedApps)
      sendAction(`Launch ${slot.label}`, () => webosManager.apps.launchApp(resolvedId), 'medium')
    },
    [installedApps, sendAction, settings.shortcuts],
  )

  const togglePinApp = useCallback(
    (app: { id: string; title: string }) => {
      updateSettings((prev) => {
        const exists = prev.pinnedApps.some((p) => p.id === app.id)
        return {
          ...prev,
          pinnedApps: exists
            ? prev.pinnedApps.filter((p) => p.id !== app.id)
            : [...prev.pinnedApps, app].slice(0, 8),
        }
      })
    },
    [updateSettings],
  )

  const runMacro = useCallback(
    (macro: TVMacro) => {
      sendAction(
        `Scene: ${macro.name}`,
        async () => {
          await webosManager.runMacro(macro)
          showBanner(`Executed "${macro.name}"`)
        },
        'medium',
      )
    },
    [sendAction, showBanner],
  )

  const saveMacro = useCallback(
    (macro: TVMacro) => {
      updateSettings((prev) => {
        const idx = prev.macros.findIndex((m) => m.id === macro.id)
        return {
          ...prev,
          macros:
            idx >= 0 ? prev.macros.map((m, i) => (i === idx ? macro : m)) : [...prev.macros, macro],
        }
      })
      showBanner(`Saved scene "${macro.name}"`)
    },
    [showBanner, updateSettings],
  )

  const deleteMacro = useCallback(
    (macroId: string) => {
      updateSettings((prev) => ({
        ...prev,
        macros: prev.macros.filter((m) => m.id !== macroId),
      }))
      showBanner('Scene removed')
    },
    [showBanner, updateSettings],
  )

  const setSleepTimer = useCallback(
    (minutes: number | null) => {
      if (!minutes) {
        setSleepRemainingSec(null)
        showBanner('Sleep timer canceled')
        return
      }
      setSleepRemainingSec(minutes * 60)
      showBanner(`Sleep timer set for ${minutes} min`)
    },
    [showBanner],
  )

  const recordKeyboardText = useCallback(
    (text: string) => {
      if (!settings.keyboardHistoryEnabled || !text.trim()) return
      setKeyboardHistory(tvStorageService.addKeyboardHistory(text))
    },
    [settings.keyboardHistoryEnabled],
  )

  const clearKeyboardHistory = useCallback(() => {
    tvStorageService.clearKeyboardHistory()
    setKeyboardHistory([])
    showBanner('Keyboard history cleared')
  }, [showBanner])

  const reloadFromStorage = useCallback(() => {
    setSavedTVs(tvStorageService.getSavedTVs())
    setSettings(tvStorageService.getSettings())
    setKeyboardHistory(tvStorageService.getKeyboardHistory())
  }, [])

  const value = useMemo<TVContextValue>(
    () => ({
      status,
      savedTVs,
      settings,
      installedApps,
      externalInputs,
      channels,
      appsLoading,
      toastMessage,
      pairingModalOpen,
      addTVModalOpen,
      voiceModalOpen,
      sleepRemainingSec,
      keyboardHistory,
      setPairingModalOpen,
      setAddTVModalOpen,
      setVoiceModalOpen,
      showBanner,
      connectToTV,
      addAndConnectTV,
      disconnectTV,
      forgetTV,
      updateTVVolumeCap,
      updateTVMac,
      updateSettings,
      sendButton,
      sendAction,
      volumeUpSafe,
      volumeDownSafe,
      setVolumeSafe,
      toggleMuteSafe,
      refreshCatalog,
      launchShortcut,
      togglePinApp,
      runMacro,
      saveMacro,
      deleteMacro,
      setSleepTimer,
      recordKeyboardText,
      clearKeyboardHistory,
      reloadFromStorage,
    }),
    [
      status,
      savedTVs,
      settings,
      installedApps,
      externalInputs,
      channels,
      appsLoading,
      toastMessage,
      pairingModalOpen,
      addTVModalOpen,
      voiceModalOpen,
      sleepRemainingSec,
      keyboardHistory,
      showBanner,
      connectToTV,
      addAndConnectTV,
      disconnectTV,
      forgetTV,
      updateTVVolumeCap,
      updateTVMac,
      updateSettings,
      sendButton,
      sendAction,
      volumeUpSafe,
      volumeDownSafe,
      setVolumeSafe,
      toggleMuteSafe,
      refreshCatalog,
      launchShortcut,
      togglePinApp,
      runMacro,
      saveMacro,
      deleteMacro,
      setSleepTimer,
      recordKeyboardText,
      clearKeyboardHistory,
      reloadFromStorage,
    ],
  )

  return <TVContext.Provider value={value}>{children}</TVContext.Provider>
}

export function useTV() {
  const ctx = useContext(TVContext)
  if (!ctx) throw new Error('useTV must be used inside TVProvider')
  return ctx
}
