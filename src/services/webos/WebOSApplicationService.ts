import type {
  ForegroundAppInfo,
  ShortcutSlot,
  TVApp,
  TVChannel,
  TVInput,
} from '../../types/webos'
import { SSAPSocket } from '../websocket/SSAPSocket'
import { SSAP_URIS } from './constants'

export class WebOSApplicationService {
  private socket: SSAPSocket

  constructor(socket: SSAPSocket) {
    this.socket = socket
  }

  async listLaunchPoints(): Promise<TVApp[]> {
    const res = await this.socket.request(SSAP_URIS.listLaunchPoints)
    const rawList = Array.isArray(res.launchPoints) ? res.launchPoints : []
    const mapped: TVApp[] = []
    for (const item of rawList) {
      const obj = item as Record<string, unknown>
      const id = typeof obj.id === 'string' ? obj.id : ''
      if (!id) continue
      mapped.push({
        id,
        title: typeof obj.title === 'string' ? obj.title : id,
        icon: typeof obj.icon === 'string' ? obj.icon : undefined,
        largeIcon: typeof obj.largeIcon === 'string' ? obj.largeIcon : undefined,
        systemApp: typeof obj.systemApp === 'boolean' ? obj.systemApp : undefined,
        visible: typeof obj.visible === 'boolean' ? obj.visible : true,
        vendor: typeof obj.vendor === 'string' ? obj.vendor : undefined,
        type: typeof obj.type === 'string' ? obj.type : undefined,
        removable: typeof obj.removable === 'boolean' ? obj.removable : undefined,
      })
    }
    return mapped.sort((a, b) => a.title.localeCompare(b.title))
  }

  async getForegroundApp(): Promise<ForegroundAppInfo | null> {
    try {
      const res = await this.socket.request(SSAP_URIS.getForegroundAppInfo)
      if (typeof res.appId !== 'string') return null
      return {
        appId: res.appId,
        windowId: typeof res.windowId === 'string' ? res.windowId : undefined,
        processId: typeof res.processId === 'string' ? res.processId : undefined,
      }
    } catch {
      return null
    }
  }

  async launchApp(id: string, params?: Record<string, unknown>): Promise<void> {
    await this.socket.request(SSAP_URIS.launchApp, {
      id,
      ...(params ? { params } : {}),
    })
  }

  async closeApp(id: string): Promise<void> {
    await this.socket.request(SSAP_URIS.closeApp, { id })
  }

  async openUrl(url: string): Promise<void> {
    await this.socket.request(SSAP_URIS.openUrl, { target: url })
  }

  async getExternalInputs(): Promise<TVInput[]> {
    const res = await this.socket.request(SSAP_URIS.getExternalInputList)
    const devices = Array.isArray(res.devices) ? res.devices : []
    const mapped: TVInput[] = []
    for (const item of devices) {
      const obj = item as Record<string, unknown>
      const id = typeof obj.id === 'string' ? obj.id : ''
      if (!id) continue
      mapped.push({
        id,
        label: typeof obj.label === 'string' ? obj.label : id,
        appId: typeof obj.appId === 'string' ? obj.appId : undefined,
        connected: typeof obj.connected === 'boolean' ? obj.connected : undefined,
        favorite: typeof obj.favorite === 'boolean' ? obj.favorite : undefined,
        icon: typeof obj.icon === 'string' ? obj.icon : undefined,
        port: typeof obj.port === 'number' ? obj.port : undefined,
      })
    }
    return mapped
  }

  async switchInput(inputId: string): Promise<void> {
    await this.socket.request(SSAP_URIS.switchInput, { inputId })
  }

  async getCurrentChannel(): Promise<TVChannel | null> {
    try {
      const res = await this.socket.request(SSAP_URIS.getCurrentChannel)
      if (typeof res.channelId !== 'string' && typeof res.channelNumber !== 'string') {
        return null
      }
      return {
        channelId: typeof res.channelId === 'string' ? res.channelId : '',
        channelNumber: typeof res.channelNumber === 'string' ? res.channelNumber : '',
        channelName: typeof res.channelName === 'string' ? res.channelName : 'Live TV',
        channelType: typeof res.channelType === 'string' ? res.channelType : undefined,
      }
    } catch {
      return null
    }
  }

  async getChannelList(): Promise<TVChannel[]> {
    const res = await this.socket.request(SSAP_URIS.getChannelList)
    const list = Array.isArray(res.channelList) ? res.channelList : []
    const mapped: TVChannel[] = []
    for (const item of list) {
      const obj = item as Record<string, unknown>
      const channelId = typeof obj.channelId === 'string' ? obj.channelId : ''
      const invisible = typeof obj.invisible === 'boolean' ? obj.invisible : false
      if (!channelId || invisible) continue
      mapped.push({
        channelId,
        channelNumber: typeof obj.channelNumber === 'string' ? obj.channelNumber : '',
        channelName: typeof obj.channelName === 'string' ? obj.channelName : 'Channel',
        channelType: typeof obj.channelType === 'string' ? obj.channelType : undefined,
        radio: typeof obj.Radio === 'boolean' ? obj.Radio : undefined,
        scrambled: typeof obj.scrambled === 'boolean' ? obj.scrambled : undefined,
        invisible,
      })
    }
    return mapped
  }

  async openChannel(channel: { channelId?: string; channelNumber?: string }): Promise<void> {
    await this.socket.request(SSAP_URIS.openChannel, channel)
  }

  /**
   * Resolves a shortcut slot against the TV's actual installed launch points,
   * avoiding hardcoded unverified IDs when the TV provides real app metadata.
   */
  resolveShortcutAppId(slot: ShortcutSlot, installedApps: TVApp[]): string {
    if (installedApps.length === 0) return slot.appId

    const exact = installedApps.find((app) => app.id === slot.appId)
    if (exact) return exact.id

    for (const fallback of slot.fallbackIds) {
      const match = installedApps.find((app) => app.id === fallback)
      if (match) return match.id
    }

    const labelNeedle = slot.label.toLowerCase().replace(/\s+/g, '')
    const fuzzy = installedApps.find((app) =>
      app.title.toLowerCase().replace(/\s+/g, '').includes(labelNeedle),
    )
    return fuzzy?.id ?? slot.appId
  }
}
