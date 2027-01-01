import type { ConnectionProtocol } from '../types/webos'

const IPV4_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/
const HOSTNAME_REGEX = /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/

export function normalizeHost(raw: string): string {
  return raw
    .trim()
    .replace(/^(wss?|https?):\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
}

export function isValidHost(host: string): boolean {
  const cleaned = normalizeHost(host)
  if (!cleaned) return false
  if (cleaned === 'localhost') return true
  if (/^[\d.]+$/.test(cleaned)) return IPV4_REGEX.test(cleaned)
  return HOSTNAME_REGEX.test(cleaned)
}

export function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535
}

export function buildWebSocketUrl(
  host: string,
  protocol: ConnectionProtocol,
  port: number,
): string {
  return `${protocol}://${normalizeHost(host)}:${port}`
}

export function isMixedContentRisk(protocol: ConnectionProtocol): boolean {
  if (typeof window === 'undefined') return false
  return window.location.protocol === 'https:' && protocol === 'ws'
}

export function isSecureContextAvailable(): boolean {
  if (typeof window === 'undefined') return false
  return window.isSecureContext
}

export function defaultPortForProtocol(protocol: ConnectionProtocol): number {
  return protocol === 'wss' ? 3001 : 3000
}

export function formatMacAddress(mac?: string): string {
  if (!mac) return 'Unavailable'
  const clean = mac.replace(/[^a-fA-F0-9]/g, '').toUpperCase()
  if (clean.length !== 12) return mac
  return clean.match(/.{2}/g)?.join(':') ?? mac
}

export function createId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}

export function generateWolCommand(mac: string, broadcast = '255.255.255.255'): string {
  const formatted = formatMacAddress(mac)
  return `wakeonlan -i ${broadcast} ${formatted}`
}
