export type ConnectionProtocol = 'ws' | 'wss'

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'awaiting_pairing'
  | 'connected'
  | 'reconnecting'
  | 'error'

export type PowerState = 'on' | 'standby' | 'screen_off' | 'screen_saver' | 'off' | 'unknown'

export type SoundOutputMode =
  | 'tv_speaker'
  | 'external_arc'
  | 'external_optical'
  | 'bt_soundbar'
  | 'lineout'
  | 'headphone'
  | 'tv_external_speaker'
  | 'tv_speaker_headphone'
  | string

export interface TVDeviceInfo {
  modelName?: string
  productName?: string
  deviceOS?: string
  deviceOSVersion?: string
  deviceOSReleaseVersion?: string
  firmwareMajor?: string
  firmwareMinor?: string
  deviceUUID?: string
  receiverType?: string
  programMode?: boolean
  wiredMac?: string
  wifiMac?: string
  features?: Record<string, unknown>
}

export interface TVCapabilityReport {
  probedAt: number
  pointerSocket: boolean
  powerState: boolean
  screenOff: boolean
  soundOutput: boolean
  channelList: boolean
  externalInputs: boolean
  appList: boolean
  remoteKeyboard: boolean
  toast: boolean
}

export interface SavedTV {
  id: string
  name: string
  host: string
  protocol: ConnectionProtocol
  port: number
  clientKey?: string
  deviceInfo?: TVDeviceInfo
  capabilities?: TVCapabilityReport
  volumeCap?: number // Optional per-TV safety max volume (10..100)
  lastConnectedAt?: number
  createdAt: number
}

export interface SSAPMessage {
  id?: string
  type: 'hello' | 'register' | 'registered' | 'request' | 'response' | 'subscribe' | 'error'
  uri?: string
  payload?: Record<string, unknown>
  error?: string
}

export interface TVApp {
  id: string
  title: string
  icon?: string
  largeIcon?: string
  systemApp?: boolean
  visible?: boolean
  vendor?: string
  type?: string
  removable?: boolean
  params?: Record<string, unknown>
}

export interface TVInput {
  id: string
  label: string
  appId?: string
  connected?: boolean
  favorite?: boolean
  icon?: string
  port?: number
}

export interface TVChannel {
  channelId: string
  channelNumber: string
  channelName: string
  channelType?: string
  radio?: boolean
  scrambled?: boolean
  invisible?: boolean
}

export interface VolumeStatus {
  volume: number
  muted: boolean
  maxVolume?: number
  scenario?: string
  supportvolume?: boolean
  soundOutput?: string
}

export interface ForegroundAppInfo {
  appId: string
  windowId?: string
  processId?: string
}

export interface ShortcutSlot {
  slotId: 'netflix' | 'prime' | 'movies'
  label: string
  appId: string
  fallbackIds: string[]
  accent?: string
}

export interface PinnedApp {
  id: string
  title: string
}

export interface TVMacroStep {
  type: 'input' | 'app' | 'volume' | 'mute' | 'button' | 'toast' | 'delay'
  value: string
}

export interface TVMacro {
  id: string
  name: string
  steps: TVMacroStep[]
}

export interface QuickAccessMap {
  [digit: string]: {
    label: string
    appId?: string
    channelNumber?: string
  }
}

export interface PointerSettings {
  sensitivity: number // 0.5 to 3.0
  scrollSensitivity: number // 0.5 to 3.0
  acceleration: boolean // Velocity-based cursor acceleration
  motionEnabled: boolean
  motionSensitivity: number // 0.5 to 3.5
  motionDeadZone: number // 0.05 to 1.5 deg/frame
  motionSmoothing: number // 0.1 to 0.9
  invertScroll: boolean
}

export interface AppSettings {
  haptics: boolean
  scrollHaptics: boolean
  buttonSound: boolean
  keepScreenAwake: boolean
  autoConnectOnLaunch: boolean
  autoReconnect: boolean
  reconnectIntervalMs: number
  hardwareVolumeKeys: boolean
  notificationRemote: boolean
  compactRemoteMode: boolean
  autoSwitchKeyboard: boolean
  keyboardHistoryEnabled: boolean
  desktopShortcuts: boolean
  bridgeUrl: string // Optional local LAN companion bridge URL (e.g. http://192.168.1.10:3010)
  accent: 'crimson' | 'ice' | 'amber'
  theme: 'obsidian' | 'graphite'
  pointer: PointerSettings
  shortcuts: ShortcutSlot[]
  pinnedApps: PinnedApp[]
  macros: TVMacro[]
  quickAccess: QuickAccessMap
}

export type DiagnosticLevel = 'info' | 'send' | 'recv' | 'warn' | 'error' | 'success'

export interface DiagnosticLogEntry {
  id: string
  timestamp: number
  level: DiagnosticLevel
  category: string
  message: string
  detail?: string
}

export type WebOSButtonName =
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'ENTER'
  | 'BACK'
  | 'HOME'
  | 'MENU'
  | 'QMENU'
  | 'EXIT'
  | 'INFO'
  | 'GUIDE'
  | 'LIST'
  | 'AD'
  | 'SAP'
  | 'CC'
  | 'ASTERISK'
  | 'DASH'
  | 'MORE'
  | 'INPUT_HUB'
  | 'VOLUMEUP'
  | 'VOLUMEDOWN'
  | 'MUTE'
  | 'CHANNELUP'
  | 'CHANNELDOWN'
  | 'PLAY'
  | 'PAUSE'
  | 'STOP'
  | 'REWIND'
  | 'FASTFORWARD'
  | 'RED'
  | 'GREEN'
  | 'YELLOW'
  | 'BLUE'
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'

export type CompatibilityStatus =
  | 'direct'
  | 'alternative'
  | 'additional'
  | 'hardware'
  | 'unavailable'
  | 'verify'

export interface DiscoveredTV {
  name: string
  host: string
  model?: string
  usn?: string
}

export interface TVStatusSnapshot {
  connectionState: ConnectionState
  connectionError: string | null
  activeTV: SavedTV | null
  pointerConnected: boolean
  keyboardActive: boolean
  keyboardFocused: boolean
  volume: VolumeStatus | null
  soundOutput: SoundOutputMode | null
  currentChannel: TVChannel | null
  foregroundApp: ForegroundAppInfo | null
  powerState: PowerState
  screenOff: boolean
  lastLatencyMs: number | null
  pairingProtocolUsed: 'signed' | 'unsigned' | null
}
