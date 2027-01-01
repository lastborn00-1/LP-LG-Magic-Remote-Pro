import type {
  PowerState,
  SoundOutputMode,
  TVDeviceInfo,
  VolumeStatus,
  WebOSButtonName,
} from '../../types/webos'
import { SSAPSocket } from '../websocket/SSAPSocket'
import { SSAP_URIS, WELL_KNOWN_APP_IDS } from './constants'
import { WebOSPointerService } from './WebOSPointerService'

export class WebOSCommandService {
  private socket: SSAPSocket
  private pointer: WebOSPointerService

  constructor(socket: SSAPSocket, pointer: WebOSPointerService) {
    this.socket = socket
    this.pointer = pointer
  }

  async getSystemInfo(): Promise<Partial<TVDeviceInfo>> {
    const res = await this.socket.request(SSAP_URIS.getSystemInfo)
    return {
      modelName: asString(res.modelName),
      receiverType: asString(res.receiverType),
      programMode: typeof res.programMode === 'boolean' ? res.programMode : undefined,
      features:
        typeof res.features === 'object' && res.features !== null
          ? (res.features as Record<string, unknown>)
          : undefined,
    }
  }

  async getSoftwareInfo(): Promise<Partial<TVDeviceInfo>> {
    const res = await this.socket.request(SSAP_URIS.getCurrentSWInformation)
    return {
      productName: asString(res.product_name),
      firmwareMajor: asString(res.major_ver),
      firmwareMinor: asString(res.minor_ver),
    }
  }

  async getNetworkMacs(): Promise<{ wiredMac?: string; wifiMac?: string }> {
    let wiredMac: string | undefined
    let wifiMac: string | undefined
    const pickMac = (node: Record<string, unknown> | undefined) =>
      asString(node?.macAddress) ?? asString(node?.mac)

    try {
      const res = await this.socket.request(SSAP_URIS.getConnectionInfo)
      wiredMac = pickMac(asRecord(res.wiredInfo) ?? asRecord(res.wired))
      wifiMac = pickMac(asRecord(res.wifiInfo) ?? asRecord(res.wifi))
    } catch {
      // Fall through to getStatus
    }

    if (!wifiMac && !wiredMac) {
      try {
        const res = await this.socket.request(SSAP_URIS.getConnectionStatus)
        wiredMac = pickMac(asRecord(res.wiredInfo) ?? asRecord(res.wired))
        wifiMac = pickMac(asRecord(res.wifiInfo) ?? asRecord(res.wifi))
      } catch {
        // ignore if unsupported
      }
    }

    return { wiredMac, wifiMac }
  }

  async getPowerState(): Promise<PowerState> {
    try {
      const res = await this.socket.request(SSAP_URIS.getPowerState)
      const raw = asString(res.state)?.toLowerCase() ?? ''
      if (raw.includes('active') || raw === 'on') return 'on'
      if (raw.includes('screen off')) return 'screen_off'
      if (raw.includes('screen saver') || raw.includes('screensaver')) return 'screen_saver'
      if (raw.includes('standby') || raw.includes('suspend')) return 'standby'
      if (raw.includes('off')) return 'off'
      return 'unknown'
    } catch {
      return 'unknown'
    }
  }

  async turnOff(): Promise<void> {
    await this.socket.request(SSAP_URIS.turnOff)
  }

  async turnOffScreen(): Promise<void> {
    await this.socket.request(SSAP_URIS.turnOffScreen, { standbyMode: 'active' })
  }

  async turnOnScreen(): Promise<void> {
    await this.socket.request(SSAP_URIS.turnOnScreen, { standbyMode: 'active' })
  }

  async showToast(message: string): Promise<void> {
    await this.socket.request(SSAP_URIS.createToast, { message })
  }

  async getSoundOutput(): Promise<SoundOutputMode | null> {
    try {
      const res = await this.socket.request(SSAP_URIS.getSoundOutput)
      return asString(res.soundOutput) ?? null
    } catch {
      try {
        const res = await this.socket.request(SSAP_URIS.getSoundOutputFallback)
        return asString(res.soundOutput) ?? null
      } catch {
        return null
      }
    }
  }

  async changeSoundOutput(output: SoundOutputMode): Promise<void> {
    await this.socket.request(SSAP_URIS.changeSoundOutput, { output })
  }

  async volumeUp(currentVolume?: number, volumeCap?: number): Promise<void> {
    if (volumeCap !== undefined && currentVolume !== undefined && currentVolume >= volumeCap) {
      throw new Error(`Volume capped at ${volumeCap} for this TV`)
    }
    try {
      await this.socket.request(SSAP_URIS.volumeUp)
    } catch {
      await this.pointer.sendButton('VOLUMEUP', this.socket)
    }
  }

  async volumeDown(): Promise<void> {
    try {
      await this.socket.request(SSAP_URIS.volumeDown)
    } catch {
      await this.pointer.sendButton('VOLUMEDOWN', this.socket)
    }
  }

  async getVolume(): Promise<VolumeStatus> {
    const res = await this.socket.request(SSAP_URIS.getVolume)
    return normalizeVolumePayload(res)
  }

  async setVolume(volume: number, volumeCap?: number): Promise<void> {
    const max = volumeCap !== undefined ? Math.min(100, Math.max(10, volumeCap)) : 100
    const clamped = Math.max(0, Math.min(max, Math.round(volume)))
    await this.socket.request(SSAP_URIS.setVolume, { volume: clamped })
  }

  async setMute(mute: boolean): Promise<void> {
    await this.socket.request(SSAP_URIS.setMute, { mute })
  }

  async channelUp(): Promise<void> {
    try {
      await this.socket.request(SSAP_URIS.channelUp)
    } catch {
      await this.pointer.sendButton('CHANNELUP', this.socket)
    }
  }

  async channelDown(): Promise<void> {
    try {
      await this.socket.request(SSAP_URIS.channelDown)
    } catch {
      await this.pointer.sendButton('CHANNELDOWN', this.socket)
    }
  }

  async sendButton(button: WebOSButtonName): Promise<void> {
    await this.pointer.sendButton(button, this.socket)
  }

  async openSettings(target?: 'picture' | 'sound' | 'network' | 'general'): Promise<void> {
    if (!target) {
      try {
        await this.pointer.sendButton('QMENU', this.socket)
        return
      } catch {
        // fallback to launching settings app
      }
    }
    const params = target ? { target } : undefined
    await this.socket.request(SSAP_URIS.launchApp, {
      id: WELL_KNOWN_APP_IDS.settings,
      ...(params ? { params } : {}),
    })
  }
}

export function normalizeVolumePayload(payload: Record<string, unknown>): VolumeStatus {
  const status = asRecord(payload.volumeStatus)
  const volume =
    typeof payload.volume === 'number'
      ? payload.volume
      : typeof status?.volume === 'number'
        ? status.volume
        : 0
  const muted =
    typeof payload.muted === 'boolean'
      ? payload.muted
      : typeof status?.muteStatus === 'boolean'
        ? status.muteStatus
        : typeof status?.muted === 'boolean'
          ? status.muted
          : false
  const maxVolume =
    typeof payload.maxVolume === 'number'
      ? payload.maxVolume
      : typeof status?.maxVolume === 'number'
        ? status.maxVolume
        : 100

  return {
    volume,
    muted,
    maxVolume,
    scenario: asString(payload.scenario) ?? asString(status?.scenario),
    supportvolume:
      typeof payload.supportvolume === 'boolean'
        ? payload.supportvolume
        : typeof status?.supportvolume === 'boolean'
          ? status.supportvolume
          : undefined,
    soundOutput: asString(payload.soundOutput) ?? asString(status?.soundOutput),
  }
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined
}
