import { useState } from 'react'
import { AlertTriangle, ExternalLink, Info, Plus, Radar, Trash2, Wifi } from 'lucide-react'
import { useTV } from '../../app/TVContext'
import { ModalDialog } from '../../components/ModalDialog'
import { bridgeClientService } from '../../services/bridge/BridgeClientService'
import { isNativeApp, nativeDiscoverTVs } from '../../services/native/NativeTransport'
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

  const native = isNativeApp()
  const defaultProto: ConnectionProtocol =
    native
      ? 'wss'
      : typeof window !== 'undefined' && window.location.protocol === 'https:'
        ? 'wss'
        : 'ws'

  const [name, setName] = useState('')
  const [host, setHost] = useState('')
  const [protocol, setProtocol] = useState<ConnectionProtocol>(defaultProto)
  const [port, setPort] = useState(String(defaultPortForProtocol(defaultProto)))
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [discovering, setDiscovering] = useState(false)
  const [discovered, setDiscovered] = useState<DiscoveredTV[]>([])
  const [error, setError] = useState<string | null>(null)

  const discoveryInfo = webosDiscoveryService.getCapabilities()
  const mixedContent = !native && isMixedContentRisk(protocol)
  const isHttpsPage = !native && typeof window !== 'undefined' && window.location.protocol === 'https:'

  const handleProtocolChange = (next: ConnectionProtocol) => {
    setProtocol(next)
    setPort(String(defaultPortForProtocol(next)))
  }

  const handleDiscover = async () => {
    setError(null)
    setDiscovering(true)
    try {
      const devices = native
        ? await nativeDiscoverTVs(3000)
        : await bridgeClientService.discoverTVs(settings.bridgeUrl)
      setDiscovered(devices)
      if (devices.length === 0) {
        setError('No LG webOS TVs responded to Wi-Fi scan. Make sure the TV is ON and on the same Wi-Fi.')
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
    const cleanedHost = host.trim().replace(/^(wss?|https?):\/\//i, '').replace(/\/.*$/, '')
    if (!isValidHost(cleanedHost)) {
      setError('Enter a valid IPv4 address (e.g. 192.168.1.53) with no trailing dot or spaces.')
      return
    }
    const parsedPort = Number(port) || defaultPortForProtocol(protocol)
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      setError('Enter a valid port between 1 and 65535.')
      return
    }
    setSubmitting(true)
    try {
      await addAndConnectTV({ name, host: cleanedHost, protocol, port: parsedPort })
      setName('')
    } catch (err) {
      // On native Android, automatically try plaintext ws://3000 if wss://3001 failed
      if (native && protocol === 'wss') {
        try {
          await addAndConnectTV({ name, host: cleanedHost, protocol: 'ws', port: 3000 })
          setName('')
          return
        } catch (fallbackErr) {
          setError(fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr))
          return
        }
      }
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ModalDialog
      open={addTVModalOpen}
      title="Connect LG webOS TV"
      subtitle={
        native
          ? 'Scan your Wi-Fi or enter your LG TV IP address directly — zero ads, no browser limits.'
          : "Just enter your TV's Wi-Fi IP address — port is selected automatically."
      }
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

      {(native || settings.bridgeUrl) && (
        <div className="mb-3 space-y-2">
          <button
            id="btn-scan-wifi"
            type="button"
            disabled={discovering}
            onClick={() => void handleDiscover()}
            className="hw-key flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-white"
          >
            <Radar className={`h-4 w-4 text-[var(--accent)] ${discovering ? 'animate-spin' : ''}`} />
            {discovering
              ? 'Scanning Wi-Fi for LG TVs…'
              : native
                ? 'Scan Wi-Fi for LG TVs'
                : 'Auto-Discover TVs (SSDP Bridge)'}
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
          <label htmlFor="tv-host" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
            TV IP Address
          </label>
          <input
            id="tv-host"
            type="text"
            inputMode="decimal"
            required
            autoFocus
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="192.168.1.53"
            className="tabular w-full rounded-xl border border-white/12 bg-black/45 px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
          />
          <p className="mt-1 text-[10px] text-[var(--text-muted)]">
            Auto-using <code className="text-zinc-300">{protocol}://</code> port{' '}
            <code className="text-zinc-300">{port}</code>
          </p>
        </div>

        {/* Guided 3-step checklist for HTTPS (GitHub Pages) mobile connections */}
        {isHttpsPage && protocol === 'wss' && (
          <div className="space-y-2 rounded-xl border border-sky-500/25 bg-sky-500/[0.08] p-3 text-[11px] leading-relaxed text-sky-100">
            <div className="font-semibold text-sky-200">First-time phone setup (HTTPS):</div>
            <ol className="list-decimal space-y-1 pl-4 text-[10.5px] text-sky-100/90">
              <li>
                On TV: <strong>Settings → Network → LG Connect Apps → On</strong>.
              </li>
              <li>
                Tap the button below, then choose <strong>Advanced → Proceed / Continue</strong>{' '}
                to trust the TV&apos;s local certificate once.
              </li>
              <li>Return here and tap <strong>Connect &amp; Pair</strong>.</li>
            </ol>
            {isValidHost(host) && (
              <a
                href={`https://${host.trim()}:${port || 3001}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/20 px-3 py-2 text-[11px] font-semibold text-white hover:bg-sky-500/30"
              >
                <span>Open https://{host.trim()}:{port || 3001}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            )}
          </div>
        )}

        {mixedContent && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <div>
              GitHub Pages runs over HTTPS, so browsers block insecure <code>ws://:3000</code>.
              Switch back to <code>wss://:3001</code>, or run locally over HTTP if your TV firmware
              does not support port 3001.
            </div>
          </div>
        )}

        {/* Collapsible Advanced Options */}
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="text-[11px] font-medium text-[var(--text-secondary)] underline decoration-white/20 underline-offset-4 hover:text-white"
        >
          {showAdvanced ? 'Hide advanced options' : 'Advanced: nickname, protocol & port'}
        </button>

        {showAdvanced && (
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-black/25 p-3">
            <div>
              <label htmlFor="tv-name" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Nickname (optional)
              </label>
              <input
                id="tv-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Living Room LG UN73006LA"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['ws', 'wss'] as const).map((proto) => (
                <button
                  key={proto}
                  type="button"
                  onClick={() => handleProtocolChange(proto)}
                  className={`rounded-xl border px-3 py-2 text-left text-[11px] transition ${
                    protocol === proto
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
                      : 'border-white/10 bg-white/[0.03] text-[var(--text-secondary)] hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="font-semibold">{proto === 'ws' ? 'ws:// (3000)' : 'wss:// (3001)'}</div>
                  <div className="mt-0.5 text-[9.5px] opacity-80">
                    {proto === 'ws' ? 'HTTP LAN only' : 'HTTPS / GitHub Pages'}
                  </div>
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="tv-port" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                Custom Port
              </label>
              <input
                id="tv-port"
                type="number"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="tabular w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {!native && (
          <div className="space-y-2">
            <a
              href="./LP-LG-Magic-Remote-Pro.apk"
              download="LP-LG-Magic-Remote-Pro.apk"
              className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              Download Android App (.apk) — Bypasses Browser Origin Block
            </a>
            <div className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{discoveryInfo.reason}</span>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs leading-relaxed text-rose-200">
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
