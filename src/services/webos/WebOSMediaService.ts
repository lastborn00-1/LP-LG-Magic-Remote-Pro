import { SSAPSocket } from '../websocket/SSAPSocket'
import { SSAP_URIS } from './constants'
import { WebOSPointerService } from './WebOSPointerService'

export class WebOSMediaService {
  private socket: SSAPSocket
  private pointer: WebOSPointerService

  constructor(socket: SSAPSocket, pointer: WebOSPointerService) {
    this.socket = socket
    this.pointer = pointer
  }

  async play(): Promise<void> {
    await this.invoke(SSAP_URIS.mediaPlay, 'PLAY')
  }

  async pause(): Promise<void> {
    await this.invoke(SSAP_URIS.mediaPause, 'PAUSE')
  }

  async stop(): Promise<void> {
    await this.invoke(SSAP_URIS.mediaStop, 'STOP')
  }

  async rewind(): Promise<void> {
    await this.invoke(SSAP_URIS.mediaRewind, 'REWIND')
  }

  async fastForward(): Promise<void> {
    await this.invoke(SSAP_URIS.mediaFastForward, 'FASTFORWARD')
  }

  private async invoke(
    uri: string,
    fallbackButton: 'PLAY' | 'PAUSE' | 'STOP' | 'REWIND' | 'FASTFORWARD',
  ): Promise<void> {
    try {
      await this.socket.request(uri)
    } catch {
      await this.pointer.sendButton(fallbackButton, this.socket)
    }
  }
}
