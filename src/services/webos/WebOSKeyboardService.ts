import { diagnosticLogger } from '../../utils/logger'
import { SSAPSocket } from '../websocket/SSAPSocket'
import { SSAP_URIS } from './constants'

export interface KeyboardFocusState {
  active: boolean
  focused: boolean
}

export class WebOSKeyboardService {
  private subId: string | null = null
  private state: KeyboardFocusState = { active: false, focused: false }
  private listeners = new Set<(state: KeyboardFocusState) => void>()
  private socket: SSAPSocket

  constructor(socket: SSAPSocket) {
    this.socket = socket
  }

  onStateChange(listener: (state: KeyboardFocusState) => void): () => void {
    this.listeners.add(listener)
    listener(this.state)
    return () => this.listeners.delete(listener)
  }

  register(): void {
    if (!this.socket.isOpen) return
    try {
      this.subId = this.socket.subscribe(SSAP_URIS.registerRemoteKeyboard, (payload) => {
        const currentWidget = payload.currentWidget as Record<string, unknown> | undefined
        const focused = Boolean(currentWidget?.focus)
        this.state = { active: true, focused }
        this.emit()
      })
      this.state = { active: true, focused: false }
      this.emit()
      diagnosticLogger.log('info', 'IME', 'Registered remote keyboard listener')
    } catch (err) {
      diagnosticLogger.log('warn', 'IME', `Could not register remote keyboard: ${String(err)}`)
    }
  }

  reset(): void {
    if (this.subId && this.socket.isOpen) {
      this.socket.unsubscribe(this.subId)
    }
    this.subId = null
    this.state = { active: false, focused: false }
    this.emit()
  }

  async insertText(text: string, replace = false): Promise<void> {
    await this.socket.request(SSAP_URIS.insertText, {
      text,
      replace: replace ? 1 : 0,
    })
  }

  async deleteCharacters(count = 1): Promise<void> {
    await this.socket.request(SSAP_URIS.deleteCharacters, { count })
  }

  async sendEnterKey(): Promise<void> {
    await this.socket.request(SSAP_URIS.sendEnterKey)
  }

  async clearField(): Promise<void> {
    await this.insertText('', true)
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state)
    }
  }
}
