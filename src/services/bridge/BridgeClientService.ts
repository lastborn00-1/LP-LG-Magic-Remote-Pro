import type { DiscoveredTV } from '../../types/webos'

export class BridgeClientService {
  normalizeBaseUrl(raw: string): string {
    return raw.trim().replace(/\/+$/, '')
  }

  async checkHealth(bridgeUrl: string): Promise<{ ok: boolean; version?: string; error?: string }> {
    const base = this.normalizeBaseUrl(bridgeUrl)
    if (!base) return { ok: false, error: 'Bridge URL is empty' }
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 3000)
      const res = await fetch(`${base}/api/health`, { signal: controller.signal })
      clearTimeout(timer)
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` }
      const data = (await res.json()) as { ok?: boolean; version?: string }
      return { ok: Boolean(data.ok), version: data.version }
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach local bridge',
      }
    }
  }

  async discoverTVs(bridgeUrl: string): Promise<DiscoveredTV[]> {
    const base = this.normalizeBaseUrl(bridgeUrl)
    if (!base) throw new Error('Configure a Local Bridge URL in Settings first.')
    const res = await fetch(`${base}/api/discover`)
    if (!res.ok) throw new Error(`Discovery failed (HTTP ${res.status})`)
    const data = (await res.json()) as { devices?: DiscoveredTV[] }
    return Array.isArray(data.devices) ? data.devices : []
  }

  async sendWakeOnLan(bridgeUrl: string, mac: string, broadcast = '255.255.255.255'): Promise<void> {
    const base = this.normalizeBaseUrl(bridgeUrl)
    if (!base) throw new Error('Configure a Local Bridge URL in Settings to send Wake-on-LAN.')
    const res = await fetch(`${base}/api/wol`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mac, broadcast }),
    })
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(data.error ?? `Wake-on-LAN failed (HTTP ${res.status})`)
    }
  }
}

export const bridgeClientService = new BridgeClientService()
