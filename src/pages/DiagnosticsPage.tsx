import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Info,
  MessageSquare,
  Play,
  ScanSearch,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react'
import { useTV } from '../app/TVContext'
import { webosManager } from '../services/webos/WebOSConnectionManager'
import type { ConnectionProtocol, DiagnosticLogEntry, TVCapabilityReport } from '../types/webos'
import { diagnosticLogger } from '../utils/logger'
import { defaultPortForProtocol, isValidHost } from '../utils/network'

interface DiagnosticsPageProps {
  onBack: () => void
}

interface TestResult {
  name: string
  status: 'pending' | 'pass' | 'fail'
  detail: string
}

const CAPABILITY_LABELS: Array<{ key: keyof TVCapabilityReport; label: string }> = [
  { key: 'pointerSocket', label: 'Pointer Socket' },
  { key: 'powerState', label: 'Power State' },
  { key: 'soundOutput', label: 'Sound Output' },
  { key: 'channelList', label: 'Channel List' },
  { key: 'externalInputs', label: 'External Inputs' },
  { key: 'appList', label: 'Installed Apps' },
  { key: 'remoteKeyboard', label: 'Remote Keyboard' },
  { key: 'toast', label: 'Toast Alerts' },
]

export function DiagnosticsPage({ onBack }: DiagnosticsPageProps) {
  const { status, addAndConnectTV, showBanner } = useTV()
  const defaultProto: ConnectionProtocol =
    status.activeTV?.protocol ??
    (typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss' : 'ws')
  const [host, setHost] = useState(status.activeTV?.host ?? '192.168.1.')
  const [protocol, setProtocol] = useState<ConnectionProtocol>(defaultProto)
  const [port, setPort] = useState(String(status.activeTV?.port ?? defaultPortForProtocol(defaultProto)))
  const [logs, setLogs] = useState<DiagnosticLogEntry[]>(() => diagnosticLogger.getEntries())
  const [results, setResults] = useState<TestResult[]>([])
  const [capReport, setCapReport] = useState<TVCapabilityReport | null>(
    status.activeTV?.capabilities ?? null,
  )
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    return diagnosticLogger.subscribe(setLogs)
  }, [])

  const recordResult = (name: string, ok: boolean, detail: string) => {
    setResults((prev) => [
      { name, status: ok ? 'pass' : 'fail', detail },
      ...prev.filter((r) => r.name !== name),
    ])
  }

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValidHost(host)) {
      recordResult('Connection', false, 'Invalid IP or hostname')
      return
    }
    setBusy(true)
    try {
      await addAndConnectTV({
        host,
        protocol,
        port: Number(port) || defaultPortForProtocol(protocol),
      })
      recordResult('Connection & Pairing', true, `Connected via ${protocol}://${host}:${port}`)
    } catch (err) {
      recordResult('Connection & Pairing', false, err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const runCheck = async (label: string, fn: () => Promise<string>) => {
    setBusy(true)
    try {
      const detail = await fn()
      recordResult(label, true, detail)
    } catch (err) {
      recordResult(label, false, err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const handleProbe = async () => {
    setBusy(true)
    try {
      const report = await webosManager.probeCapabilities()
      setCapReport(report)
      recordResult('Capability Probe', true, 'Updated compatibility checklist for this TV')
    } catch (err) {
      recordResult('Capability Probe', false, err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  const exportLogs = () => {
    const text = logs
      .map(
        (l) =>
          `[${new Date(l.timestamp).toISOString()}] [${l.level.toUpperCase()}] [${l.category}] ${l.message}${
            l.detail ? ` | ${l.detail}` : ''
          }`,
      )
      .join('\n')
    void navigator.clipboard?.writeText(text).then(() => showBanner('Sanitized logs copied'))
  }

  const connected = status.connectionState === 'connected'

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 pb-24 pt-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="hw-key flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <h1 className="text-base font-semibold tracking-tight text-white">
          Connection Diagnostics
        </h1>
        <div className="w-16" />
      </div>

      {/* Step 1: Connect */}
      <form onSubmit={handleConnect} className="surface-panel space-y-3 rounded-2xl p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          1. Target TV Endpoint
        </h2>
        <div className="grid gap-2.5 sm:grid-cols-[1fr_110px_90px_auto]">
          <input
            type="text"
            aria-label="Diagnostic TV IP"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="192.168.1.50"
            className="tabular rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white focus:border-[var(--accent)] focus:outline-none"
          />
          <select
            aria-label="Protocol"
            value={protocol}
            onChange={(e) => {
              const p = e.target.value as ConnectionProtocol
              setProtocol(p)
              setPort(String(defaultPortForProtocol(p)))
            }}
            className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-2 text-sm text-white focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="ws">ws://</option>
            <option value="wss">wss://</option>
          </select>
          <input
            type="number"
            aria-label="Port"
            value={port}
            onChange={(e) => setPort(e.target.value)}
            className="tabular rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            {busy ? 'Testing…' : 'Connect & Pair'}
          </button>
        </div>

        <div className="flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
          <span>
            State: <strong className="text-white">{status.connectionState}</strong>
          </span>
          <span>
            Pointer Socket:{' '}
            <strong className={status.pointerConnected ? 'text-emerald-400' : 'text-zinc-400'}>
              {status.pointerConnected ? 'OPEN' : 'CLOSED'}
            </strong>
          </span>
          <span>
            Handshake:{' '}
            <strong className="text-white">{status.pairingProtocolUsed ?? '—'}</strong>
          </span>
          <span>
            Latency:{' '}
            <strong className="tabular text-white">
              {status.lastLatencyMs ? `${status.lastLatencyMs}ms` : '—'}
            </strong>
          </span>
        </div>
      </form>

      {/* Step 2: Command Verification & Capability Probe */}
      <section className="surface-panel space-y-3 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            2. Real Command Verification
          </h2>
          <button
            type="button"
            disabled={!connected || busy}
            onClick={() => void handleProbe()}
            className="hw-key flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold disabled:opacity-40"
          >
            <ScanSearch className="h-3.5 w-3.5 text-[var(--accent)]" />
            Probe Capabilities
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <button
            type="button"
            disabled={!connected || busy}
            onClick={() =>
              void runCheck('TV Info', async () => {
                const info = await webosManager.refreshTVInfo()
                return `${info.modelName ?? 'Unknown'} · FW ${info.firmwareMajor ?? '?'}.${info.firmwareMinor ?? '?'}`
              })
            }
            className="hw-key flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-medium disabled:opacity-40"
          >
            <Info className="h-3.5 w-3.5" />
            TV Info
          </button>

          <button
            type="button"
            disabled={!connected || busy}
            onClick={() =>
              void runCheck('Navigation (UP)', async () => {
                await webosManager.commands.sendButton('UP')
                return 'Sent type:button name:UP'
              })
            }
            className="hw-key flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-medium disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            Send UP
          </button>

          <button
            type="button"
            disabled={!connected || busy}
            onClick={() =>
              void runCheck('Volume Up', async () => {
                await webosManager.commands.volumeUp()
                const v = await webosManager.commands.getVolume()
                return `Volume is now ${v.volume}`
              })
            }
            className="hw-key flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-medium disabled:opacity-40"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Vol +1
          </button>

          <button
            type="button"
            disabled={!connected || busy}
            onClick={() =>
              void runCheck('Volume Down', async () => {
                await webosManager.commands.volumeDown()
                const v = await webosManager.commands.getVolume()
                return `Volume is now ${v.volume}`
              })
            }
            className="hw-key flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-medium disabled:opacity-40"
          >
            <Volume2 className="h-3.5 w-3.5" />
            Vol −1
          </button>

          <button
            type="button"
            disabled={!connected || busy}
            onClick={() =>
              void runCheck('TV Toast', async () => {
                await webosManager.commands.showToast('LP LG Magic Remote Pro connected!')
                return 'Toast banner displayed on TV'
              })
            }
            className="hw-key flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-xs font-medium disabled:opacity-40"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Test Toast
          </button>
        </div>

        {capReport && (
          <div className="grid grid-cols-2 gap-1.5 pt-1 sm:grid-cols-4">
            {CAPABILITY_LABELS.map(({ key, label }) => {
              const supported = Boolean(capReport[key])
              return (
                <div
                  key={key}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ${
                    supported
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                      : 'border-white/10 bg-black/25 text-zinc-400'
                  }`}
                >
                  {supported ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  )}
                  <span className="truncate">{label}</span>
                </div>
              )
            })}
          </div>
        )}

        {results.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {results.map((r) => (
              <div
                key={r.name}
                className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2 text-xs"
              >
                {r.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                )}
                <div>
                  <span className="font-semibold text-white">{r.name}: </span>
                  <span className="text-[var(--text-secondary)]">{r.detail}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Step 3: Sanitized Wire Log */}
      <section className="surface-panel rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              3. Sanitized SSAP Trace Log
            </h2>
            <p className="text-[10.5px] text-[var(--text-secondary)]">
              Pairing client keys and secrets are automatically replaced with [REDACTED].
            </p>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={exportLogs}
              aria-label="Copy logs"
              className="hw-key rounded-lg p-2"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => diagnosticLogger.clear()}
              aria-label="Clear logs"
              className="hw-key rounded-lg p-2"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="max-h-[320px] space-y-1 overflow-y-auto rounded-xl border border-white/[0.07] bg-black/50 p-3 font-mono text-[10.5px]">
          {logs.length === 0 ? (
            <div className="text-zinc-500">No events logged yet. Connect to a TV to inspect traffic.</div>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="leading-relaxed">
                <span className="text-zinc-500">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>{' '}
                <span
                  className={
                    entry.level === 'error'
                      ? 'text-rose-400'
                      : entry.level === 'success'
                        ? 'text-emerald-400'
                        : entry.level === 'warn'
                          ? 'text-amber-400'
                          : entry.level === 'send'
                            ? 'text-sky-400'
                            : 'text-zinc-300'
                  }
                >
                  [{entry.category}]
                </span>{' '}
                <span className="text-zinc-200">{entry.message}</span>
                {entry.detail && (
                  <div className="break-all pl-4 text-zinc-500">{entry.detail}</div>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  )
}
