import type { AppSettings, SavedTV, ShortcutSlot, TVMacro } from '../../types/webos'

const STORAGE_KEYS = {
  tvs: 'lg_magic_remote_pro.saved_tvs.v1',
  activeTvId: 'lg_magic_remote_pro.active_tv_id.v1',
  settings: 'lg_magic_remote_pro.settings.v1',
  keyboardHistory: 'lg_magic_remote_pro.keyboard_history.v1',
} as const

export const DEFAULT_SHORTCUTS: ShortcutSlot[] = [
  {
    slotId: 'netflix',
    label: 'NETFLIX',
    appId: 'netflix',
    fallbackIds: ['netflix', 'com.netflix.ninja'],
    accent: '#E50914',
  },
  {
    slotId: 'prime',
    label: 'prime video',
    appId: 'amazon',
    fallbackIds: ['amazon', 'com.amazon.amazonvideo.livingroom'],
    accent: '#00A8E1',
  },
  {
    slotId: 'movies',
    label: 'MOVIES',
    appId: 'ui30',
    fallbackIds: ['ui30', 'com.webos.app.discovery', 'youtube.leanback.v4', 'com.rakuten.tv'],
    accent: '#D4A853',
  },
]

export const DEFAULT_MACROS: TVMacro[] = [
  {
    id: 'macro_movie_night',
    name: 'Movie Night',
    steps: [
      { type: 'app', value: 'netflix' },
      { type: 'delay', value: '600' },
      { type: 'volume', value: '24' },
    ],
  },
  {
    id: 'macro_youtube',
    name: 'YouTube Ready',
    steps: [
      { type: 'app', value: 'youtube.leanback.v4' },
      { type: 'delay', value: '500' },
      { type: 'toast', value: 'Opened from LG Magic Remote Pro' },
    ],
  },
]

export const DEFAULT_SETTINGS: AppSettings = {
  haptics: true,
  scrollHaptics: true,
  buttonSound: false,
  keepScreenAwake: false,
  autoConnectOnLaunch: true,
  autoReconnect: true,
  reconnectIntervalMs: 3500,
  hardwareVolumeKeys: true,
  notificationRemote: true,
  compactRemoteMode: false,
  autoSwitchKeyboard: false,
  keyboardHistoryEnabled: true,
  desktopShortcuts: true,
  bridgeUrl: '',
  accent: 'crimson',
  theme: 'obsidian',
  pointer: {
    sensitivity: 1.35,
    scrollSensitivity: 1.2,
    acceleration: true,
    motionEnabled: false,
    motionSensitivity: 1.8,
    motionDeadZone: 0.25,
    motionSmoothing: 0.45,
    invertScroll: false,
  },
  shortcuts: DEFAULT_SHORTCUTS,
  pinnedApps: [
    { id: 'youtube.leanback.v4', title: 'YouTube' },
    { id: 'com.webos.app.browser', title: 'Browser' },
  ],
  macros: DEFAULT_MACROS,
  quickAccess: {},
}

export interface ExportedConfig {
  version: 2
  exportedAt: string
  includesClientKeys: boolean
  savedTVs: SavedTV[]
  settings: AppSettings
  keyboardHistory?: string[]
}

export class TVStorageService {
  private hasStorage(): boolean {
    try {
      return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
    } catch {
      return false
    }
  }

  getSavedTVs(): SavedTV[] {
    if (!this.hasStorage()) return []
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.tvs)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  saveTV(tv: SavedTV): SavedTV[] {
    const existing = this.getSavedTVs()
    const index = existing.findIndex((item) => item.id === tv.id)
    const next =
      index >= 0
        ? existing.map((item, idx) => (idx === index ? { ...item, ...tv } : item))
        : [tv, ...existing]
    this.writeJSON(STORAGE_KEYS.tvs, next)
    return next
  }

  removeTV(tvId: string): SavedTV[] {
    const next = this.getSavedTVs().filter((tv) => tv.id !== tvId)
    this.writeJSON(STORAGE_KEYS.tvs, next)
    if (this.getActiveTVId() === tvId) {
      this.setActiveTVId(next[0]?.id ?? null)
    }
    return next
  }

  getActiveTVId(): string | null {
    if (!this.hasStorage()) return null
    try {
      return window.localStorage.getItem(STORAGE_KEYS.activeTvId)
    } catch {
      return null
    }
  }

  setActiveTVId(tvId: string | null): void {
    if (!this.hasStorage()) return
    try {
      if (tvId) {
        window.localStorage.setItem(STORAGE_KEYS.activeTvId, tvId)
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.activeTvId)
      }
    } catch {
      // ignore quota errors
    }
  }

  getSettings(): AppSettings {
    if (!this.hasStorage()) return DEFAULT_SETTINGS
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.settings)
      if (!raw) return DEFAULT_SETTINGS
      const parsed = JSON.parse(raw) as Partial<AppSettings>
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        pointer: {
          ...DEFAULT_SETTINGS.pointer,
          ...(parsed.pointer ?? {}),
        },
        shortcuts:
          Array.isArray(parsed.shortcuts) && parsed.shortcuts.length === 3
            ? parsed.shortcuts
            : DEFAULT_SHORTCUTS,
        pinnedApps: Array.isArray(parsed.pinnedApps)
          ? parsed.pinnedApps
          : DEFAULT_SETTINGS.pinnedApps,
        macros: Array.isArray(parsed.macros) ? parsed.macros : DEFAULT_MACROS,
        quickAccess:
          parsed.quickAccess && typeof parsed.quickAccess === 'object' ? parsed.quickAccess : {},
      }
    } catch {
      return DEFAULT_SETTINGS
    }
  }

  saveSettings(settings: AppSettings): void {
    this.writeJSON(STORAGE_KEYS.settings, settings)
  }

  getKeyboardHistory(): string[] {
    if (!this.hasStorage()) return []
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.keyboardHistory)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  }

  addKeyboardHistory(entry: string): string[] {
    const cleaned = entry.trim()
    if (!cleaned) return this.getKeyboardHistory()
    const next = [cleaned, ...this.getKeyboardHistory().filter((item) => item !== cleaned)].slice(0, 12)
    this.writeJSON(STORAGE_KEYS.keyboardHistory, next)
    return next
  }

  clearKeyboardHistory(): void {
    this.writeJSON(STORAGE_KEYS.keyboardHistory, [])
  }

  exportConfig(includeClientKeys: boolean): ExportedConfig {
    const savedTVs = this.getSavedTVs().map((tv) =>
      includeClientKeys ? tv : { ...tv, clientKey: undefined },
    )
    return {
      version: 2,
      exportedAt: new Date().toISOString(),
      includesClientKeys: includeClientKeys,
      savedTVs,
      settings: this.getSettings(),
      keyboardHistory: this.getKeyboardHistory(),
    }
  }

  importConfig(jsonText: string): { tvsImported: number; settingsUpdated: boolean } {
    const parsed = JSON.parse(jsonText) as Partial<ExportedConfig>
    if (!parsed || typeof parsed !== 'object' || !parsed.settings) {
      throw new Error('Invalid LP LG Magic Remote Pro backup file.')
    }

    let tvsImported = 0
    if (Array.isArray(parsed.savedTVs)) {
      const existing = this.getSavedTVs()
      const merged = [...existing]
      for (const incoming of parsed.savedTVs) {
        if (!incoming?.id || !incoming?.host) continue
        const idx = merged.findIndex((t) => t.id === incoming.id || (t.host === incoming.host && t.port === incoming.port))
        if (idx >= 0) {
          merged[idx] = {
            ...merged[idx],
            ...incoming,
            clientKey: incoming.clientKey ?? merged[idx].clientKey,
          }
        } else {
          merged.push(incoming)
        }
        tvsImported += 1
      }
      this.writeJSON(STORAGE_KEYS.tvs, merged)
    }

    this.saveSettings({
      ...DEFAULT_SETTINGS,
      ...parsed.settings,
      pointer: {
        ...DEFAULT_SETTINGS.pointer,
        ...(parsed.settings.pointer ?? {}),
      },
    })

    if (Array.isArray(parsed.keyboardHistory)) {
      this.writeJSON(STORAGE_KEYS.keyboardHistory, parsed.keyboardHistory.slice(0, 12))
    }

    return { tvsImported, settingsUpdated: true }
  }

  private writeJSON(key: string, value: unknown): void {
    if (!this.hasStorage()) return
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // ignore quota errors
    }
  }
}

export const tvStorageService = new TVStorageService()
