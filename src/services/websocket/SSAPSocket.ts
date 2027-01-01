import type { SSAPMessage } from '../../types/webos'
import { diagnosticLogger } from '../../utils/logger'
import { createWebOSSocket, isNativeApp, type SocketLike } from '../native/NativeTransport'
import { TIMING } from '../webos/constants'

interface PendingRequest {
  resolve: (payload: Record<string, unknown>) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
  startedAt: number
}

type MessageHandler = (message: SSAPMessage) => void
type CloseHandler = (event: { code: number; reason: string }) => void

export class SSAPError extends Error {
  readonly code?: string
  readonly raw?: SSAPMessage

  constructor(message: string, code?: string, raw?: SSAPMessage) {
    super(message)
    this.name = 'SSAPError'
    this.code = code
    this.raw = raw
  }
}

export class SSAPSocket {
  private ws: SocketLike | null = null
  private requestCounter = 0
  private pending = new Map<string, PendingRequest>()
  private subscriptions = new Map<string, (payload: Record<string, unknown>) => void>()
  private messageHandlers = new Set<MessageHandler>()
  private closeHandlers = new Set<CloseHandler>()
  private lastLatencyMs: number | null = null

  get isOpen(): boolean {
    return this.ws !== null && this.ws.readyState === 1
  }

  get latencyMs(): number | null {
    return this.lastLatencyMs
  }

  connect(url: string, timeoutMs: number = TIMING.connectTimeoutMs): Promise<void> {
    this.disconnect()

    return new Promise((resolve, reject) => {
      let settled = false
      const ws = createWebOSSocket(url)
      this.ws = ws

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true
          diagnosticLogger.log('error', 'WS', `Connection timed out after ${timeoutMs}ms: ${url}`)
          try {
            ws.close()
          } catch {
            // ignore
          }
          reject(new Error(`Connection timed out (${timeoutMs}ms). Check TV IP, power, and Wi-Fi.`))
        }
      }, timeoutMs)

      ws.onopen = () => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        diagnosticLogger.log('success', 'WS', `WebSocket opened: ${url}`)
        resolve()
      }

      ws.onerror = () => {
        if (!settled) {
          settled = true
          clearTimeout(timer)
          diagnosticLogger.log('error', 'WS', `WebSocket handshake failed: ${url}`)
          const isHttpsOrigin =
            !isNativeApp() &&
            typeof window !== 'undefined' &&
            window.location.protocol === 'https:'
          const httpCertUrl = url.replace(/^wss:/i, 'https:')
          const reason = isNativeApp()
            ? `Unable to connect to ${url}. Ensure the TV is on, on the same Wi-Fi, and LG Connect Apps is enabled.`
            : url.startsWith('ws:') && isHttpsOrigin
              ? `Blocked by browser HTTPS Mixed Content policy (${url}). Switch to wss:// (port 3001) on GitHub Pages, or use the Android app / local HTTP.`
              : url.startsWith('wss:')
                ? `WSS handshake failed for ${url}. First open ${httpCertUrl} in a new browser tab and tap "Advanced → Proceed" to trust the TV's self-signed certificate, and confirm LG Connect Apps is On.`
                : `Unable to connect to ${url}. Ensure the TV is on, on the same Wi-Fi, and LG Connect Apps is enabled.`
          reject(new Error(reason))
        }
      }

      ws.onmessage = (event) => {
        this.handleRawMessage(event.data)
      }

      ws.onclose = (event) => {
        clearTimeout(timer)
        this.ws = null
        this.rejectAllPending(new Error(`Connection closed (code ${event.code})`))
        this.subscriptions.clear()
        diagnosticLogger.log('warn', 'WS', `WebSocket closed (code ${event.code})`, event.reason || undefined)
        for (const handler of this.closeHandlers) {
          handler(event)
        }
        if (!settled) {
          settled = true
          reject(new Error(`Connection closed before opening (code ${event.code})`))
        }
      }
    })
  }

  disconnect(): void {
    const ws = this.ws
    this.ws = null
    this.rejectAllPending(new Error('Disconnected by user'))
    this.subscriptions.clear()
    if (ws && (ws.readyState === 1 || ws.readyState === 0)) {
      try {
        ws.close(1000, 'Client disconnect')
      } catch {
        // ignore
      }
    }
  }

  onMessage(handler: MessageHandler): () => void {
    this.messageHandlers.add(handler)
    return () => this.messageHandlers.delete(handler)
  }

  onClose(handler: CloseHandler): () => void {
    this.closeHandlers.add(handler)
    return () => this.closeHandlers.delete(handler)
  }

  sendRaw(message: SSAPMessage): void {
    if (!this.isOpen || !this.ws) {
      throw new Error('Not connected to TV')
    }
    const encoded = JSON.stringify(message)
    diagnosticLogger.log('send', 'SSAP', `${message.type} ${message.uri ?? ''}`.trim(), encoded)
    this.ws.send(encoded)
  }

  request(
    uri: string,
    payload: Record<string, unknown> = {},
    timeoutMs: number = TIMING.requestTimeoutMs,
  ): Promise<Record<string, unknown>> {
    if (!this.isOpen || !this.ws) {
      return Promise.reject(new Error('Not connected to TV'))
    }

    const id = `req_${++this.requestCounter}`
    const startedAt = performance.now()
    const msg: SSAPMessage = { id, type: 'request', uri, payload }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Request timed out: ${uri}`))
      }, timeoutMs)

      this.pending.set(id, { resolve, reject, timer, startedAt })
      try {
        this.sendRaw(msg)
      } catch (err) {
        clearTimeout(timer)
        this.pending.delete(id)
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })
  }

  subscribe(
    uri: string,
    onUpdate: (payload: Record<string, unknown>) => void,
    payload: Record<string, unknown> = {},
  ): string {
    if (!this.isOpen || !this.ws) {
      throw new Error('Not connected to TV')
    }
    const id = `sub_${++this.requestCounter}`
    this.subscriptions.set(id, onUpdate)
    this.sendRaw({ id, type: 'subscribe', uri, payload })
    return id
  }

  unsubscribe(id: string): void {
    this.subscriptions.delete(id)
    if (this.isOpen) {
      try {
        this.sendRaw({ id, type: 'unsubscribe' as SSAPMessage['type'] })
      } catch {
        // ignore
      }
    }
  }

  private handleRawMessage(raw: unknown): void {
    if (typeof raw !== 'string') return
    let message: SSAPMessage
    try {
      message = JSON.parse(raw) as SSAPMessage
    } catch {
      diagnosticLogger.log('warn', 'SSAP', 'Received non-JSON frame', raw)
      return
    }

    diagnosticLogger.log('recv', 'SSAP', `${message.type} ${message.id ?? ''}`.trim(), raw)

    for (const handler of this.messageHandlers) {
      handler(message)
    }

    const id = message.id
    if (!id) return

    if (message.type === 'error') {
      const pending = this.pending.get(id)
      if (pending) {
        clearTimeout(pending.timer)
        this.pending.delete(id)
        pending.reject(new SSAPError(message.error ?? 'SSAP error', message.error, message))
      }
      return
    }

    if (message.type === 'response') {
      const payload = message.payload ?? {}
      const pending = this.pending.get(id)
      if (pending) {
        clearTimeout(pending.timer)
        this.pending.delete(id)
        this.lastLatencyMs = Math.max(1, Math.round(performance.now() - pending.startedAt))
        if (payload.returnValue === false) {
          const errText =
            typeof payload.errorText === 'string'
              ? payload.errorText
              : typeof payload.errorCode === 'string'
                ? payload.errorCode
                : 'TV returned returnValue: false'
          pending.reject(new SSAPError(errText, String(payload.errorCode ?? ''), message))
        } else {
          pending.resolve(payload)
        }
      }

      const sub = this.subscriptions.get(id)
      if (sub) {
        sub(payload)
      }
    }
  }

  private rejectAllPending(error: Error): void {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer)
      entry.reject(error)
      this.pending.delete(id)
    }
  }
}
