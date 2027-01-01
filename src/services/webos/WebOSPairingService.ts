import type { SSAPMessage } from '../../types/webos'
import { diagnosticLogger } from '../../utils/logger'
import { SSAPSocket } from '../websocket/SSAPSocket'
import { PAIRING_MANIFEST_BASE, TIMING } from './constants'

export interface PairingResult {
  clientKey: string
  protocolUsed: 'signed' | 'unsigned'
  pairingType: string
}

export class WebOSPairingService {
  /**
   * Registers this client with the LG webOS TV using the official PROMPT flow.
   * Respects TV authorization: never bypasses or suppresses the TV confirmation prompt.
   * Falls back cleanly to a minimal unsigned manifest if newer firmware rejects legacy signatures.
   */
  async register(
    socket: SSAPSocket,
    existingClientKey: string | undefined,
    onPromptDisplayed: () => void,
  ): Promise<PairingResult> {
    try {
      return await this.attemptRegister(socket, existingClientKey, 'PROMPT', 'signed', onPromptDisplayed)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      // Only retry with unsigned manifest if the TV explicitly rejected the manifest/signature before prompting
      if (
        !existingClientKey &&
        /rejected|signature|401|manifest|invalid/i.test(msg)
      ) {
        diagnosticLogger.log(
          'warn',
          'PAIRING',
          'TV rejected initial registration payload; retrying with minimal unsigned manifest',
        )
        return this.attemptRegister(socket, undefined, 'PROMPT', 'unsigned', onPromptDisplayed)
      }
      throw err
    }
  }

  private attemptRegister(
    socket: SSAPSocket,
    clientKey: string | undefined,
    pairingType: 'PROMPT',
    protocolUsed: 'signed' | 'unsigned',
    onPromptDisplayed: () => void,
  ): Promise<PairingResult> {
    const id = `register_${Date.now()}`
    const manifest =
      protocolUsed === 'unsigned'
        ? {
            manifestVersion: 1,
            permissions: [
              'LAUNCH',
              'CLOSE',
              'CONTROL_AUDIO',
              'CONTROL_POWER',
              'CONTROL_INPUT_TV',
              'CONTROL_INPUT_MEDIA_PLAYBACK',
              'CONTROL_INPUT_TEXT',
              'CONTROL_MOUSE_AND_KEYBOARD',
              'READ_INSTALLED_APPS',
              'READ_RUNNING_APPS',
              'READ_CURRENT_CHANNEL',
              'READ_TV_CHANNEL_LIST',
              'READ_INPUT_DEVICE_LIST',
              'READ_NETWORK_STATE',
              'READ_POWER_STATE',
              'WRITE_NOTIFICATION_TOAST',
            ],
          }
        : PAIRING_MANIFEST_BASE

    const payload: Record<string, unknown> = {
      forcePairing: false,
      pairingType,
      manifest,
    }

    if (clientKey) {
      payload['client-key'] = clientKey
    }

    return new Promise((resolve, reject) => {
      let settled = false

      const cleanup = () => {
        clearTimeout(timer)
        offMsg()
        offClose()
      }

      const timer = setTimeout(() => {
        if (settled) return
        settled = true
        cleanup()
        reject(
          new Error(
            'Pairing timed out waiting for approval on the TV screen. Please accept the prompt using your TV button or remote and try again.',
          ),
        )
      }, TIMING.pairingTimeoutMs)

      const offClose = socket.onClose((event) => {
        if (settled) return
        settled = true
        cleanup()
        const detail = event.reason ? ` (${event.reason})` : ''
        if (event.code === 1008) {
          reject(
            new Error(
              `TV rejected browser origin during pairing (code 1008${detail}). Recent LG webOS security updates block third-party website origins on direct browser WebSockets. Use the local bridge (npm run bridge) or a native app wrapper.`,
            ),
          )
          return
        }
        reject(
          new Error(
            `TV closed connection during pairing (code ${event.code}${detail}). If using GitHub Pages, recent LG webOS firmware may reject third-party browser Origin headers — check Diagnostics log or connect via the local bridge (npm run bridge).`,
          ),
        )
      })

      const offMsg = socket.onMessage((message: SSAPMessage) => {
        if (settled) return
        if (message.id !== id && message.type !== 'registered') return

        if (message.type === 'error') {
          settled = true
          cleanup()
          reject(new Error(message.error ?? 'TV rejected pairing request.'))
          return
        }

        if (message.type === 'response') {
          const responsePairing = message.payload?.pairingType
          if (responsePairing === 'PROMPT') {
            diagnosticLogger.log('info', 'PAIRING', 'TV is showing authorization prompt — waiting for user acceptance')
            onPromptDisplayed()
          }
          return
        }

        if (message.type === 'registered') {
          const key = message.payload?.['client-key']
          if (typeof key === 'string' && key.length > 0) {
            settled = true
            cleanup()
            diagnosticLogger.log('success', 'PAIRING', 'Pairing accepted by TV (client-key stored securely)')
            resolve({ clientKey: key, protocolUsed, pairingType })
          } else {
            settled = true
            cleanup()
            reject(new Error('TV responded as registered without issuing a client-key.'))
          }
        }
      })

      try {
        socket.sendRaw({
          id,
          type: 'register',
          payload,
        })
      } catch (err) {
        settled = true
        cleanup()
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })
  }
}
