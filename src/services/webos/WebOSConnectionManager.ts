import type {
  ConnectionState,
  ForegroundAppInfo,
  PowerState,
  SavedTV,
  SoundOutputMode,
  TVCapabilityReport,
  TVChannel,
  TVDeviceInfo,
  TVMacro,
  TVStatusSnapshot,
  VolumeStatus,
  WebOSButtonName,
} from '../../types/webos'
import { diagnosticLogger } from '../../utils/logger'
import { buildWebSocketUrl } from '../../utils/network'
import { tvStorageService } from '../storage/TVStorageService'
import { SSAPSocket } from '../websocket/SSAPSocket'
import { SSAP_URIS, TIMING } from './constants'
import { normalizeVolumePayload, WebOSCommandService } from './WebOSCommandService'
import { WebOSApplicationService } from './WebOSApplicationService'
import { WebOSKeyboardService } from './WebOSKeyboardService'
import { WebOSMediaService } from './WebOSMediaService'
import { WebOSPairingService } from './WebOSPairingService'
import { WebOSPointerService } from './WebOSPointerService'

type SnapshotListener = (snapshot: TVStatusSnapshot) => void

export class WebOSConnectionManager {
  readonly socket = new SSAPSocket()
  readonly pairing = new WebOSPairingService()
  readonly pointer = new WebOSPointerService()
  readonly commands = new WebOSCommandService(this.socket, this.pointer)
  readonly keyboard = new WebOSKeyboardService(this.socket)
  readonly media = new WebOSMediaService(this.socket, this.pointer)
  readonly apps = new WebOSApplicationService(this.socket)

  private connectionState: ConnectionState = 'disconnected'
  private connectionError: string | null = null
  private activeTV: SavedTV | null = null
  private volume: VolumeStatus | null = null
  private soundOutput: SoundOutputMode | null = null
  private currentChannel: TVChannel | null = null
  private foregroundApp: ForegroundAppInfo | null = null
  private powerState: PowerState = 'unknown'
  private screenOff = false
  private pairingProtocolUsed: 'signed' | 'unsigned' | null = null
  private manualDisconnect = false
  private hasEstablishedSession = false
  private reconnectAttempts = 0
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private subscriptionIds: string[] = []
  private pointerConnected = false
  private keyboardActive = false
  private keyboardFocused = false
  private listeners = new Set<SnapshotListener>()

  constructor() {
    this.pointer.onStatusChange((connected) => {
      this.pointerConnected = connected
      this.emit()
    })
    this.keyboard.onStateChange((state) => {
      this.keyboardActive = state.active
      this.keyboardFocused = state.focused
      this.emit()
    })

    this.socket.onMessage((msg) => {
      if (msg.type === 'hello' && msg.payload && this.activeTV) {
        const info: Partial<TVDeviceInfo> = {
          deviceOS: typeof msg.payload.deviceOS === 'string' ? msg.payload.deviceOS : undefined,
          deviceOSVersion:
            typeof msg.payload.deviceOSVersion === 'string'
              ? msg.payload.deviceOSVersion
              : undefined,
          deviceOSReleaseVersion:
            typeof msg.payload.deviceOSReleaseVersion === 'string'
              ? msg.payload.deviceOSReleaseVersion
              : undefined,
          deviceUUID:
            typeof msg.payload.deviceUUID === 'string' ? msg.payload.deviceUUID : undefined,
        }
        this.mergeDeviceInfo(info)
      }
    })

    this.socket.onClose(() => {
      this.pointer.disconnect()
      this.keyboard.reset()
      this.subscriptionIds = []
      if (!this.manualDisconnect && this.hasEstablishedSession && this.activeTV) {
        const settings = tvStorageService.getSettings()
        if (settings.autoReconnect) {
          this.scheduleReconnect(settings.reconnectIntervalMs)
          return
        }
      }
      if (this.connectionState !== 'error') {
        this.connectionState = 'disconnected'
      }
      this.emit()
    })
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener)
    listener(this.getSnapshot())
    return () => this.listeners.delete(listener)
  }

  getSnapshot(): TVStatusSnapshot {
    return {
      connectionState: this.connectionState,
      connectionError: this.connectionError,
      activeTV: this.activeTV,
      pointerConnected: this.pointerConnected,
      keyboardActive: this.keyboardActive,
      keyboardFocused: this.keyboardFocused,
      volume: this.volume,
      soundOutput: this.soundOutput,
      currentChannel: this.currentChannel,
      foregroundApp: this.foregroundApp,
      powerState: this.powerState,
      screenOff: this.screenOff,
      lastLatencyMs: this.socket.latencyMs,
      pairingProtocolUsed: this.pairingProtocolUsed,
    }
  }

  async connect(tv: SavedTV): Promise<void> {
    this.clearReconnectTimer()
    this.manualDisconnect = false
    this.hasEstablishedSession = false
    this.activeTV = tv
    this.connectionError = null
    this.connectionState = 'connecting'
    tvStorageService.setActiveTVId(tv.id)
    this.emit()

    const directUrl = buildWebSocketUrl(tv.host, tv.protocol, tv.port)
    const bridgeBase = tvStorageService.getSettings().bridgeUrl.trim().replace(/\/+$/, '')
    const url = bridgeBase
      ? `${bridgeBase.replace(/^http/i, 'ws')}/ws?target=${encodeURIComponent(directUrl)}`
      : directUrl
    diagnosticLogger.log(
      'info',
      'CONN',
      bridgeBase
        ? `Connecting to ${tv.name} via local bridge → ${directUrl}`
        : `Connecting to ${tv.name} at ${directUrl}`,
    )

    try {
      await this.socket.connect(url, TIMING.connectTimeoutMs)

      const pairingResult = await this.pairing.register(
        this.socket,
        tv.clientKey,
        () => {
          this.connectionState = 'awaiting_pairing'
          this.emit()
        },
      )

      this.pairingProtocolUsed = pairingResult.protocolUsed
      const updatedTV: SavedTV = {
        ...tv,
        clientKey: pairingResult.clientKey,
        lastConnectedAt: Date.now(),
      }
      this.activeTV = updatedTV
      tvStorageService.saveTV(updatedTV)

      this.reconnectAttempts = 0
      this.hasEstablishedSession = true
      this.connectionState = 'connected'
      this.connectionError = null
      this.powerState = 'on'
      this.screenOff = false
      this.emit()

      await this.bootstrapPostConnection()
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      this.connectionError = message
      this.connectionState = 'error'
      diagnosticLogger.log('error', 'CONN', message)
      this.socket.disconnect()
      this.emit()
      throw err
    }
  }

  disconnect(): void {
    this.manualDisconnect = true
    this.hasEstablishedSession = false
    this.clearReconnectTimer()
    for (const id of this.subscriptionIds) {
      this.socket.unsubscribe(id)
    }
    this.subscriptionIds = []
    this.pointer.disconnect()
    this.keyboard.reset()
    this.socket.disconnect()
    this.connectionState = 'disconnected'
    this.connectionError = null
    this.emit()
  }

  /**
   * Called on phone unlock / tab foreground (`visibilitychange`).
   * Pings the live socket or reconnects immediately if the OS killed it while sleeping.
   */
  async handleVisibilityResume(): Promise<void> {
    if (this.manualDisconnect || !this.activeTV) return
    if (this.socket.isOpen) {
      try {
        await this.commands.getPowerState()
        if (!this.pointer.isConnected) {
          void this.pointer.connect(this.socket).catch(() => undefined)
        }
      } catch {
        this.socket.disconnect()
      }
      return
    }
    if (this.hasEstablishedSession && tvStorageService.getSettings().autoReconnect) {
      void this.connect(this.activeTV).catch(() => undefined)
    }
  }

  async refreshTVInfo(): Promise<TVDeviceInfo> {
    const [sys, sw, macs, power, sound] = await Promise.allSettled([
      this.commands.getSystemInfo(),
      this.commands.getSoftwareInfo(),
      this.commands.getNetworkMacs(),
      this.commands.getPowerState(),
      this.commands.getSoundOutput(),
    ])

    const merged: Partial<TVDeviceInfo> = {
      ...(sys.status === 'fulfilled' ? sys.value : {}),
      ...(sw.status === 'fulfilled' ? sw.value : {}),
      ...(macs.status === 'fulfilled' ? macs.value : {}),
    }
    if (power.status === 'fulfilled') {
      this.powerState = power.value
      this.screenOff = power.value === 'screen_off'
    }
    if (sound.status === 'fulfilled' && sound.value) {
      this.soundOutput = sound.value
    }

    this.mergeDeviceInfo(merged)
    return this.activeTV?.deviceInfo ?? {}
  }

  async toggleScreenOff(): Promise<boolean> {
    if (this.screenOff) {
      await this.commands.turnOnScreen()
      this.screenOff = false
      this.powerState = 'on'
    } else {
      await this.commands.turnOffScreen()
      this.screenOff = true
      this.powerState = 'screen_off'
    }
    this.emit()
    return this.screenOff
  }

  async setSoundOutput(output: SoundOutputMode): Promise<void> {
    await this.commands.changeSoundOutput(output)
    this.soundOutput = output
    this.emit()
  }

  async probeCapabilities(): Promise<TVCapabilityReport> {
    const check = async (fn: () => Promise<unknown>) => {
      try {
        await fn()
        return true
      } catch {
        return false
      }
    }

    const [
      pointerSocket,
      powerState,
      soundOutput,
      channelList,
      externalInputs,
      appList,
    ] = await Promise.all([
      check(() => this.pointer.connect(this.socket)),
      check(() => this.socket.request(SSAP_URIS.getPowerState)),
      check(() => this.commands.getSoundOutput().then((v) => { if (!v) throw new Error('empty') })),
      check(() => this.socket.request(SSAP_URIS.getChannelList)),
      check(() => this.socket.request(SSAP_URIS.getExternalInputList)),
      check(() => this.socket.request(SSAP_URIS.listLaunchPoints)),
    ])

    const report: TVCapabilityReport = {
      probedAt: Date.now(),
      pointerSocket,
      powerState,
      screenOff: powerState, // Verified cleanly when user triggers Screen Off
      soundOutput,
      channelList,
      externalInputs,
      appList,
      remoteKeyboard: this.keyboardActive,
      toast: this.socket.isOpen,
    }

    if (this.activeTV) {
      const updated: SavedTV = { ...this.activeTV, capabilities: report }
      this.activeTV = updated
      tvStorageService.saveTV(updated)
      this.emit()
    }
    diagnosticLogger.log('info', 'PROBE', 'TV capability probe completed', report)
    return report
  }

  async runMacro(macro: TVMacro): Promise<void> {
    diagnosticLogger.log('info', 'MACRO', `Running scene: ${macro.name}`)
    for (const step of macro.steps) {
      switch (step.type) {
        case 'delay': {
          const ms = Math.min(5000, Math.max(100, Number(step.value) || 400))
          await new Promise((r) => setTimeout(r, ms))
          break
        }
        case 'input':
          await this.apps.switchInput(step.value)
          break
        case 'app':
          await this.apps.launchApp(step.value)
          break
        case 'volume':
          await this.commands.setVolume(Number(step.value), this.activeTV?.volumeCap)
          break
        case 'mute':
          await this.commands.setMute(step.value === 'true')
          break
        case 'button':
          await this.commands.sendButton(step.value as WebOSButtonName)
          break
        case 'toast':
          await this.commands.showToast(step.value)
          break
      }
    }
  }

  private async bootstrapPostConnection(): Promise<void> {
    this.pointer.connect(this.socket).catch((err) => {
      diagnosticLogger.log(
        'warn',
        'POINTER',
        `Pointer socket unavailable: ${err instanceof Error ? err.message : String(err)}`,
      )
    })

    this.keyboard.register()
    void this.refreshTVInfo()

    try {
      const volSub = this.socket.subscribe(SSAP_URIS.getVolume, (payload) => {
        this.volume = normalizeVolumePayload(payload)
        if (this.volume.soundOutput) {
          this.soundOutput = this.volume.soundOutput
        }
        this.emit()
      })
      this.subscriptionIds.push(volSub)
    } catch {
      this.commands
        .getVolume()
        .then((v) => {
          this.volume = v
          this.emit()
        })
        .catch(() => undefined)
    }

    try {
      const appSub = this.socket.subscribe(SSAP_URIS.getForegroundAppInfo, (payload) => {
        if (typeof payload.appId === 'string') {
          this.foregroundApp = {
            appId: payload.appId,
            windowId: typeof payload.windowId === 'string' ? payload.windowId : undefined,
            processId: typeof payload.processId === 'string' ? payload.processId : undefined,
          }
          this.emit()
        }
      })
      this.subscriptionIds.push(appSub)
    } catch {
      // ignore if unsupported
    }

    try {
      const chSub = this.socket.subscribe(SSAP_URIS.getCurrentChannel, (payload) => {
        if (typeof payload.channelId === 'string' || typeof payload.channelNumber === 'string') {
          this.currentChannel = {
            channelId: typeof payload.channelId === 'string' ? payload.channelId : '',
            channelNumber: typeof payload.channelNumber === 'string' ? payload.channelNumber : '',
            channelName: typeof payload.channelName === 'string' ? payload.channelName : 'Live TV',
          }
          this.emit()
        }
      })
      this.subscriptionIds.push(chSub)
    } catch {
      // ignore when not on tuner
    }
  }

  private mergeDeviceInfo(partial: Partial<TVDeviceInfo>): void {
    if (!this.activeTV) return
    const cleanedPartial = Object.fromEntries(
      Object.entries(partial).filter(([, value]) => value !== undefined),
    ) as Partial<TVDeviceInfo>
    if (Object.keys(cleanedPartial).length === 0) return

    const updated: SavedTV = {
      ...this.activeTV,
      deviceInfo: {
        ...(this.activeTV.deviceInfo ?? {}),
        ...cleanedPartial,
      },
    }
    this.activeTV = updated
    tvStorageService.saveTV(updated)
    this.emit()
  }

  private scheduleReconnect(baseIntervalMs: number): void {
    this.clearReconnectTimer()
    this.reconnectAttempts += 1
    const delay = Math.min(
      baseIntervalMs * Math.pow(1.4, Math.min(this.reconnectAttempts - 1, 5)),
      TIMING.maxReconnectDelayMs,
    )
    this.connectionState = 'reconnecting'
    this.connectionError = `Connection lost. Retrying in ${Math.round(delay / 1000)}s…`
    this.emit()

    this.reconnectTimer = setTimeout(() => {
      if (this.manualDisconnect || !this.activeTV) return
      void this.connect(this.activeTV).catch(() => undefined)
    }, delay)
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }

  private emit(): void {
    const snap = this.getSnapshot()
    for (const listener of this.listeners) {
      listener(snap)
    }
  }
}

export const webosManager = new WebOSConnectionManager()
