import { useState } from 'react'
import { AlertTriangle, ExternalLink, Info, Plus, Radar, Trash2, Wifi } from 'lucide-react'
import { useTV } from '../../app/TVContext'
import { ModalDialog } from '../../components/ModalDialog'
import { bridgeClientService } from '../../services/bridge/BridgeClientService'
import { webosDiscoveryService } from '../../services/webos/WebOSDiscoveryService'
import type { ConnectionProtocol, DiscoveredTV } from '../../types/webos'
import { defaultPortForProtocol, isMixedContentRisk, isValidHost } from '../../utils/network'

export function AddTVModal() {
  const {
    addTVModalOpen,
    setAddTVModalOpen,
    savedTVs,
    settings,
    status,
    connectToTV,
    addAndConnectTV,
    forgetTV,
  } = useTV()

  const defaultProto: ConnectionProtocol =
    typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss' : 'ws'

  const [name, setName] = useState('')
  const [host, setHost] = useState('192.168.1.')
  const [protocol, setProtocol] = useState<ConnectionProtocol>(defaultProto)
  const [port, setPort] = useState(String(defaultPortForProtocol(defaultProto)))
  const [submitting, setSubmitting] = useState(false)
  const [discovering, setDiscovering] = useState(false)
  const [discovered, setDiscovered] = useState<DiscoveredTV[]>([])
  const [error, setError] = useState<string | null>(null)

  const discoveryInfo = webosDiscoveryService.getCapabilities()
  const mixedContent = isMixedContentRisk(protocol)

  const handleProtocolChange = (next: ConnectionProtocol) => {
    setProtocol(next)
    setPort(String(defaultPortForProtocol(next)))
  }

  const handleDiscover = async () => {
    setError(null)
    setDiscovering(true)
    try {
      const devices = await bridgeClientService.discoverTVs(settings.bridgeUrl)
      setDiscovered(devices)
      if (devices.length === 0) {
        setError('No LG webOS TVs responded to SSDP discovery. Ensure TV is powered on.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setDiscovering(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!isValidHost(host)) {
      setError('Enter a valid IPv4 address (e.g. 192.168.1.50) or hostname.')
      return
    }
    const parsedPort = Number(port)
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      setError('Enter a valid port between 1 and 65535.')
      return
    }
    setSubmitting(true)
    try {
      await addAndConnectTV({ name, host, protocol, port: parsedPort })
      setName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalDialog
      open={addTVModalOpen}
      title="Connect LG webOS TV"
      subtitle="Pair directly over local Wi-Fi using LG's SSAP WebSocket protocol. No cloud server is used."
      onClose={() => setAddTVModalOpen(false)}
    >
      {savedTVs.length > 0 && (
        <div className="mb-4">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Saved Televisions
          </div>
          <div className="space-y-1.5">
            {savedTVs.map((tv) => {
              const isCurrent =
                status.activeTV?.id === tv.id && status.connectionState === 'connected'
              return (
                <div
                  key={tv.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAddTVModalOpen(false)
                      void connectToTV(tv).catch(() => undefined)
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <Wifi
                      className={`h-4 w-4 shrink-0 ${
                        isCurrent ? 'text-emerald-400' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-white">
                        {tv.deviceInfo?.modelName || tv.name}
                      </div>
                      <div className="tabular truncate text-[10px] text-[var(--text-secondary)]">
                        {tv.protocol}://{tv.host}:{tv.port}
                        {tv.clientKey ? ' · Paired' : ' · Unpaired'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Forget ${tv.name}`}
                    onClick={() => forgetTV(tv.id)}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {settings.bridgeUrl && (
        <div className="mb-3 space-y-2">
          <button
            type="button"
            disabled={discovering}
            onClick={() => void handleDiscover()}
            className="hw-key flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold"
          >
            <Radar className={`h-4 w-4 text-[var(--accent)] ${discovering ? 'animate-spin' : ''}`} />
            {discovering ? 'Scanning LAN via Bridge…' : 'Auto-Discover TVs (SSDP Bridge)'}
          </button>
          {discovered.length > 0 && (
            <div className="space-y-1">
              {discovered.map((tv) => (
                <button
                  key={tv.host}
                  type="button"
                  onClick={() => {
                    setHost(tv.host)
                    setName(tv.name)
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-left text-xs text-emerald-100"
                >
                  <span>{tv.name}</span>
                  <span className="tabular text-[10px] opacity-80">{tv.host}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="tv-name" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
            Label (optional)
          </label>
          <input
            id="tv-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Living Room LG UN73006LA"
            className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-[1fr_92px] gap-2.5">
          <div>
            <label htmlFor="tv-host" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              TV IP Address or Host
            </label>
            <input
              id="tv-host"
              type="text"
              inputMode="decimal"
              required
              autoFocus
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="192.168.1.50"
              className="tabular w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="tv-port" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
              Port
            </label>
            <input
              id="tv-port"
              type="number"
              min={1}
              max={65535}
              value={port}
              onChange={(e) => setPort(e.target.value)}
              className="tabular w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-[var(--text-secondary)]">
            WebSocket Protocol
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(['ws', 'wss'] as const).map((proto) => (
              <button
                key={proto}
                type="button"
                onClick={() => handleProtocolChange(proto)}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  protocol === proto
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
                    : 'border-white/10 bg-white/[0.03] text-[var(--text-secondary)] hover:bg-white/[0.06]'
                }`}
              >
                <div className="font-semibold">{proto === 'ws' ? 'ws:// (Port 3000)' : 'wss:// (Port 3001)'}</div>
                <div className="mt-0.5 text-[10px] opacity-80">
                  {proto === 'ws' ? 'HTTP LAN · webOS 5.x' : 'HTTPS / GitHub Pages'}
                </div>
              </button>
            ))}
          </div>
        </div>

        {mixedContent && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              This page is loaded over HTTPS. Browsers block insecure <code>ws://</code> connections.
              Switch to <code>wss://:3001</code> (and trust the TV certificate once) or run locally over HTTP.
            </div>
          </div>
        )}

        {protocol === 'wss' && isValidHost(host) && (
          <a
            href={`https://${host.trim()}:${port || 3001}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200 hover:bg-sky-500/15"
          >
            <span>Open TV certificate page once to trust self-signed WSS</span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </a>
        )}

        <div className="flex items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] p-2.5 text-[10.5px] leading-relaxed text-[var(--text-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <div>
            <strong className="text-zinc-300">About auto-discovery:</strong> {discoveryInfo.reason}{' '}
            {discoveryInfo.guidance}
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          id="btn-connect-tv"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:brightness-110 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          {submitting ? 'Connecting…' : 'Connect & Pair'}
        </button>
      </form>
    </ModalDialog>
  )
}
