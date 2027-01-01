import type { ConnectionProtocol, SavedTV } from '../../types/webos'
import { createId, defaultPortForProtocol, isValidHost, normalizeHost } from '../../utils/network'

export interface DiscoveryCapabilities {
  ssdpMulticastSupported: boolean
  mdnsSupported: boolean
  reason: string
  guidance: string
}

export class WebOSDiscoveryService {
  getCapabilities(): DiscoveryCapabilities {
    return {
      ssdpMulticastSupported: false,
      mdnsSupported: false,
      reason:
        'Web browsers block raw UDP multicast (SSDP 239.255.255.250:1900 / mDNS), so automatic LG webOS LAN discovery is not permitted in a pure browser PWA.',
      guidance:
        'Find your TV IP address under LG TV Settings → General → Network → Wi-Fi Connection → Advanced Wi-Fi Settings (or your router client list), then add it manually below.',
    }
  }

  createTVEntry(input: {
    name?: string
    host: string
    protocol: ConnectionProtocol
    port?: number
  }): SavedTV {
    const cleanedHost = normalizeHost(input.host)
    if (!isValidHost(cleanedHost)) {
      throw new Error('Please enter a valid IPv4 address (e.g. 192.168.1.50) or hostname.')
    }
    const port = input.port ?? defaultPortForProtocol(input.protocol)
    return {
      id: createId('tv'),
      name: input.name?.trim() || `LG TV (${cleanedHost})`,
      host: cleanedHost,
      protocol: input.protocol,
      port,
      createdAt: Date.now(),
    }
  }

  /**
   * Probes whether a single specific TV WebSocket endpoint answers quickly.
   * Does not scan arbitrary IP ranges silently or fabricate devices.
   */
  probeEndpoint(host: string, protocol: ConnectionProtocol, port: number, timeoutMs = 2500): Promise<boolean> {
    const cleanedHost = normalizeHost(host)
    if (!isValidHost(cleanedHost)) return Promise.resolve(false)

    const url = `${protocol}://${cleanedHost}:${port}`
    return new Promise((resolve) => {
      let settled = false
      let ws: WebSocket | null = null

      const finish = (ok: boolean) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (ws) {
          try {
            ws.close()
          } catch {
            // ignore
          }
        }
        resolve(ok)
      }

      const timer = setTimeout(() => finish(false), timeoutMs)
      try {
        ws = new WebSocket(url)
        ws.onopen = () => finish(true)
        ws.onerror = () => finish(false)
        ws.onclose = () => finish(false)
      } catch {
        finish(false)
      }
    })
  }
}

export const webosDiscoveryService = new WebOSDiscoveryService()
