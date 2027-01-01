import type { WebOSButtonName } from '../../types/webos'
import { diagnosticLogger } from '../../utils/logger'
import { createWebOSSocket, type SocketLike } from '../native/NativeTransport'
import { tvStorageService } from '../storage/TVStorageService'
import { SSAPSocket } from '../websocket/SSAPSocket'
import { SSAP_URIS, TIMING } from './constants'

export class WebOSPointerService {
  private pointerWs: SocketLike | null = null
  private connectingPromise: Promise<void> | null = null
  private lastButtonAt = 0
  private lastMoveAt = 0
  private statusListeners = new Set<(connected: boolean) => void>()

  get isConnected(): boolean {
    return this.pointerWs !== null && this.pointerWs.readyState === 1
  }

  onStatusChange(listener: (connected: boolean) => void): () => void {
    this.statusListeners.add(listener)
    listener(this.isConnected)
    return () => this.statusListeners.delete(listener)
  }

  async connect(ssapSocket: SSAPSocket): Promise<void> {
    if (this.isConnected) return
    if (this.connectingPromise) return this.connectingPromise

    this.connectingPromise = (async () => {
      try {
        const res = await ssapSocket.request(SSAP_URIS.getPointerInputSocket)
        const rawSocketPath = typeof res.socketPath === 'string' ? res.socketPath : ''
        if (!rawSocketPath) {
          throw new Error('TV did not return a socketPath for getPointerInputSocket.')
        }
        const bridgeBase = tvStorageService.getSettings().bridgeUrl.trim().replace(/\/+$/, '')
        const socketPath = bridgeBase
          ? `${bridgeBase.replace(/^http/i, 'ws')}/ws?target=${encodeURIComponent(rawSocketPath)}`
          : rawSocketPath

        await new Promise<void>((resolve, reject) => {
          const ws = createWebOSSocket(socketPath)
          let settled = false
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true
              try {
                ws.close()
              } catch {
                // ignore
              }
              reject(new Error('Pointer socket handshake timed out.'))
            }
          }, TIMING.connectTimeoutMs)

          ws.onopen = () => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            this.pointerWs = ws
            diagnosticLogger.log('success', 'POINTER', 'PointerInputSocket connected')
            this.emitStatus(true)
            resolve()
          }

          ws.onerror = () => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            diagnosticLogger.log('warn', 'POINTER', 'PointerInputSocket connection error')
            reject(new Error('Failed to open PointerInputSocket (check certificate trust on wss://).'))
          }

          ws.onclose = () => {
            clearTimeout(timer)
            if (this.pointerWs === ws) {
              this.pointerWs = null
              this.emitStatus(false)
              diagnosticLogger.log('warn', 'POINTER', 'PointerInputSocket closed')
            }
          }
        })
      } finally {
        this.connectingPromise = null
      }
    })()

    return this.connectingPromise
  }

  disconnect(): void {
    const ws = this.pointerWs
    this.pointerWs = null
    this.connectingPromise = null
    if (ws && (ws.readyState === 1 || ws.readyState === 0)) {
      try {
        ws.close(1000, 'Disconnect')
      } catch {
        // ignore
      }
    }
    this.emitStatus(false)
  }

  async sendButton(button: WebOSButtonName, ssapSocket?: SSAPSocket): Promise<void> {
    const now = performance.now()
    if (now - this.lastButtonAt < TIMING.minButtonIntervalMs) {
      return
    }
    this.lastButtonAt = now

    if (!this.isConnected && ssapSocket?.isOpen) {
      await this.connect(ssapSocket)
    }

    this.sendFrame(`type:button\nname:${button}\n\n`, `button:${button}`)
  }

  sendMove(dx: number, dy: number, dragDown = false): void {
    if (!this.isConnected) return
    const now = performance.now()
    if (now - this.lastMoveAt < TIMING.pointerMoveThrottleMs) return
    this.lastMoveAt = now

    const rx = Math.round(dx)
    const ry = Math.round(dy)
    if (rx === 0 && ry === 0) return

    this.sendFrame(`type:move\ndx:${rx}\ndy:${ry}\ndown:${dragDown ? 1 : 0}\n\n`, undefined, true)
  }

  sendClick(): void {
    if (!this.isConnected) return
    this.sendFrame('type:click\n\n', 'click')
  }

  sendScroll(dx: number, dy: number): void {
    if (!this.isConnected) return
    const rx = Math.round(dx)
    const ry = Math.round(dy)
    if (rx === 0 && ry === 0) return
    this.sendFrame(`type:scroll\ndx:${rx}\ndy:${ry}\n\n`, `scroll:${rx},${ry}`, true)
  }

  private sendFrame(frame: string, logLabel?: string, quiet = false): void {
    if (!this.pointerWs || this.pointerWs.readyState !== 1) {
      throw new Error('Pointer socket is not connected')
    }
    this.pointerWs.send(frame)
    if (!quiet && logLabel) {
      diagnosticLogger.log('send', 'POINTER', logLabel)
    }
  }

  private emitStatus(connected: boolean): void {
    for (const listener of this.statusListeners) {
      listener(connected)
    }
  }
}
