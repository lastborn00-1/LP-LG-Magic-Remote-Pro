import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { DiscoveredTV } from '../../types/webos'

export type NativeHardwareKey = 'VOLUME_UP' | 'VOLUME_DOWN'
export type NativeRemoteAction = 'play_pause' | 'vol_up' | 'vol_down' | 'mute' | 'power'

interface NativeWebOSPluginInterface {
  wsOpen(options: { socketId: string; url: string }): Promise<void>
  wsSend(options: { socketId: string; data: string }): Promise<void>
  wsClose(options: { socketId: string; code?: number; reason?: string }): Promise<void>
  discoverTVs(options?: { timeoutMs?: number }): Promise<{ devices: DiscoveredTV[] }>
  sendWakeOnLan(options: {
    mac: string
    broadcast?: string
    host?: string
  }): Promise<{ targets?: string[]; bursts?: number } | void>
  vibrate(options: { ms: number }): Promise<void>
  setHardwareVolumeKeys(options: { enabled: boolean }): Promise<void>
  updateNotificationRemote(options: {
    enabled: boolean
    tvName: string
    connected: boolean
    muted: boolean
    volume?: number
    mac?: string
    host?: string
  }): Promise<void>
  addListener(
    eventName: 'wsOpen',
    listener: (data: { socketId: string }) => void,
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'wsMessage',
    listener: (data: { socketId: string; data: string }) => void,
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'wsError',
    listener: (data: { socketId: string; message: string }) => void,
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'wsClose',
    listener: (data: { socketId: string; code: number; reason: string }) => void,
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'hardwareKey',
    listener: (data: { key: NativeHardwareKey }) => void,
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'remoteAction',
    listener: (data: { action: NativeRemoteAction }) => void,
  ): Promise<PluginListenerHandle>
  addListener(
    eventName: 'appLifecycle',
    listener: (data: { state: 'pause' | 'resume' }) => void,
  ): Promise<PluginListenerHandle>
}

export interface SocketLike {
  readonly readyState: number
  onopen: (() => void) | null
  onmessage: ((event: { data: string }) => void) | null
  onerror: ((event: unknown) => void) | null
  onclose: ((event: { code: number; reason: string }) => void) | null
  send(data: string): void
  close(code?: number, reason?: string): void
}

const WS_CONNECTING = 0
const WS_OPEN = 1
const WS_CLOSING = 2
const WS_CLOSED = 3

const NativeWebOS = registerPlugin<NativeWebOSPluginInterface>('NativeWebOS')

let nativeSocketSeq = 0

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform()
}

class NativeWebSocket implements SocketLike {
  readonly socketId = `nws_${++nativeSocketSeq}`
  readyState = WS_CONNECTING
  onopen: (() => void) | null = null
  onmessage: ((event: { data: string }) => void) | null = null
  onerror: ((event: unknown) => void) | null = null
  onclose: ((event: { code: number; reason: string }) => void) | null = null

  private listeners: PluginListenerHandle[] = []
  private closed = false

  constructor(url: string) {
    void this.init(url)
  }

  private async init(url: string): Promise<void> {
    try {
      const [hOpen, hMsg, hErr, hClose] = await Promise.all([
        NativeWebOS.addListener('wsOpen', (e) => {
          if (e.socketId !== this.socketId || this.closed) return
          this.readyState = WS_OPEN
          this.onopen?.()
        }),
        NativeWebOS.addListener('wsMessage', (e) => {
          if (e.socketId !== this.socketId || this.closed) return
          this.onmessage?.({ data: e.data })
        }),
        NativeWebOS.addListener('wsError', (e) => {
          if (e.socketId !== this.socketId || this.closed) return
          this.onerror?.(new Error(e.message))
        }),
        NativeWebOS.addListener('wsClose', (e) => {
          if (e.socketId !== this.socketId || this.closed) return
          this.closed = true
          this.readyState = WS_CLOSED
          this.cleanup()
          this.onclose?.({ code: e.code ?? 1006, reason: e.reason ?? '' })
        }),
      ])
      this.listeners = [hOpen, hMsg, hErr, hClose]
      await NativeWebOS.wsOpen({ socketId: this.socketId, url })
    } catch (err) {
      this.closed = true
      this.readyState = WS_CLOSED
      this.cleanup()
      this.onerror?.(err)
      this.onclose?.({ code: 1006, reason: err instanceof Error ? err.message : String(err) })
    }
  }

  send(data: string): void {
    if (this.readyState !== WS_OPEN) return
    void NativeWebOS.wsSend({ socketId: this.socketId, data }).catch((err) => {
      this.onerror?.(err)
    })
  }

  close(code = 1000, reason = 'Client disconnect'): void {
    if (this.closed) return
    this.closed = true
    this.readyState = WS_CLOSING
    void NativeWebOS.wsClose({ socketId: this.socketId, code, reason })
      .catch(() => undefined)
      .finally(() => {
        this.readyState = WS_CLOSED
        this.cleanup()
        this.onclose?.({ code, reason })
      })
  }

  private cleanup(): void {
    for (const handle of this.listeners) {
      void handle.remove().catch(() => undefined)
    }
    this.listeners = []
  }
}

export function createWebOSSocket(url: string): SocketLike {
  if (isNativeApp()) {
    return new NativeWebSocket(url)
  }
  return new WebSocket(url) as unknown as SocketLike
}

export async function nativeDiscoverTVs(timeoutMs = 2800): Promise<DiscoveredTV[]> {
  if (!isNativeApp()) {
    throw new Error('Native SSDP discovery is only available in the Android app.')
  }
  const res = await NativeWebOS.discoverTVs({ timeoutMs })
  return Array.isArray(res.devices) ? res.devices : []
}

export async function nativeSendWakeOnLan(
  mac: string,
  host?: string,
  broadcast = '255.255.255.255',
): Promise<{ targets?: string[]; bursts?: number } | void> {
  if (!isNativeApp()) {
    throw new Error('Native Wake-on-LAN is only available in the Android app.')
  }
  return await NativeWebOS.sendWakeOnLan({ mac, host, broadcast })
}

export async function nativeVibrate(ms: number): Promise<void> {
  if (!isNativeApp()) return
  await NativeWebOS.vibrate({ ms }).catch(() => undefined)
}

export async function nativeSetHardwareVolumeKeys(enabled: boolean): Promise<void> {
  if (!isNativeApp()) return
  await NativeWebOS.setHardwareVolumeKeys({ enabled }).catch(() => undefined)
}

export async function nativeUpdateNotificationRemote(options: {
  enabled: boolean
  tvName: string
  connected: boolean
  muted: boolean
  volume?: number
  mac?: string
  host?: string
}): Promise<void> {
  if (!isNativeApp()) return
  await NativeWebOS.updateNotificationRemote(options).catch(() => undefined)
}

export async function nativeSubscribeHardwareKey(
  handler: (key: NativeHardwareKey) => void,
): Promise<() => void> {
  if (!isNativeApp()) return () => undefined
  const handle = await NativeWebOS.addListener('hardwareKey', (e) => handler(e.key))
  return () => {
    void handle.remove().catch(() => undefined)
  }
}

export async function nativeSubscribeRemoteAction(
  handler: (action: NativeRemoteAction) => void,
): Promise<() => void> {
  if (!isNativeApp()) return () => undefined
  const handle = await NativeWebOS.addListener('remoteAction', (e) => handler(e.action))
  return () => {
    void handle.remove().catch(() => undefined)
  }
}

export async function nativeSubscribeAppLifecycle(
  handler: (state: 'pause' | 'resume') => void,
): Promise<() => void> {
  if (!isNativeApp()) return () => undefined
  const handle = await NativeWebOS.addListener('appLifecycle', (e) => handler(e.state))
  return () => {
    void handle.remove().catch(() => undefined)
  }
}
