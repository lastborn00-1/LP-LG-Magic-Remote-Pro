import { useRef, useState } from 'react'
import {
  Activity,
  Copy,
  Download,
  LogOut,
  Plus,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react'
import { useTV } from '../app/TVContext'
import { bridgeClientService } from '../services/bridge/BridgeClientService'
import { isNativeApp, nativeSendWakeOnLan } from '../services/native/NativeTransport'
import { tvStorageService } from '../services/storage/TVStorageService'
import { formatMacAddress, generateWolCommand } from '../utils/network'

interface SettingsPageProps {
  onOpenDiagnostics: () => void
}

export function SettingsPage({ onOpenDiagnostics }: SettingsPageProps) {
  const {
    status,
    savedTVs,
    settings,
    installedApps,
    updateSettings,
    updateTVVolumeCap,
    updateTVMac,
    connectToTV,
    disconnectTV,
    forgetTV,
    setAddTVModalOpen,
    reloadFromStorage,
    showBanner,
  } = useTV()

  const [includeKeysInExport, setIncludeKeysInExport] = useState(false)
  const [bridgeStatus, setBridgeStatus] = useState<string | null>(null)
  const [qaDigit, setQaDigit] = useState('1')
  const [qaAppId, setQaAppId] = useState('netflix')
  const [qaLabel, setQaLabel] = useState('Netflix')
  const [manualMac, setManualMac] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const activeTV =
    savedTVs.find((t) => t.id === status.activeTV?.id) ??
    status.activeTV ??
    savedTVs.find((t) => t.clientKey) ??
    savedTVs[0]
  const primaryMac = activeTV?.deviceInfo?.wifiMac || activeTV?.deviceInfo?.wiredMac

  const copyText = (text: string, label: string) => {
    void navigator.clipboard?.writeText(text).then(() => showBanner(`${label} copied`))
  }

  const handleBridgeCheck = async () => {
    setBridgeStatus('Checking…')
    const res = await bridgeClientService.checkHealth(settings.bridgeUrl)
    setBridgeStatus(res.ok ? `Connected (v${res.version ?? '1.0'})` : `Unreachable: ${res.error}`)
  }

  const handleExport = () => {
    const data = tvStorageService.exportConfig(includeKeysInExport)
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lg-magic-remote-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    showBanner('Configuration backup exported')
  }

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const result = tvStorageService.importConfig(String(reader.result || ''))
        reloadFromStorage()
        showBanner(`Imported ${result.tvsImported} TV profile(s) & settings`)
      } catch (err) {
        showBanner(err instanceof Error ? err.message : 'Invalid backup file')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const handleSaveQuickAccess = (e: React.FormEvent) => {
    e.preventDefault()
    if (!qaAppId.trim()) return
    updateSettings((prev) => ({
      ...prev,
      quickAccess: {
        ...prev.quickAccess,
        [qaDigit]: { label: qaLabel.trim() || qaAppId.trim(), appId: qaAppId.trim() },
      },
    }))
    showBanner(`Hold "${qaDigit}" mapped to ${qaLabel.trim() || qaAppId.trim()}`)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 pb-24 pt-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">Settings</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Manage televisions, calibration, scenes, backup, and optional local bridge.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenDiagnostics}
          className="hw-key flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
        >
          <Activity className="h-3.5 w-3.5 text-[var(--accent)]" />
          Diagnostics
        </button>
      </div>

      {/* Connected Television */}
      <section className="surface-panel rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Connected Television
          </h2>
          <button
            type="button"
            onClick={() => setAddTVModalOpen(true)}
            className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-white hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" />
            Add TV
          </button>
        </div>

        {activeTV ? (
          <div className="space-y-3 text-xs">
            <div className="grid gap-2 rounded-xl border border-white/[0.06] bg-black/30 p-3 sm:grid-cols-2">
              <div>
                <span className="text-[var(--text-muted)]">Status: </span>
                <span className="font-semibold capitalize text-white">
                  {status.connectionState.replace('_', ' ')}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Address: </span>
                <span className="tabular font-medium text-white">
                  {activeTV.protocol}://{activeTV.host}:{activeTV.port}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Model: </span>
                <span className="font-medium text-white">
                  {activeTV.deviceInfo?.modelName ?? 'Awaiting TV info'}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Pairing: </span>
                <span className="font-medium text-white">
                  {activeTV.clientKey ? 'Paired (key stored locally)' : 'Not paired'}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Wi-Fi MAC: </span>
                <span className="tabular font-medium text-white">
                  {formatMacAddress(activeTV.deviceInfo?.wifiMac)}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Wired MAC: </span>
                <span className="tabular font-medium text-white">
                  {formatMacAddress(activeTV.deviceInfo?.wiredMac)}
                </span>
              </div>
            </div>

            {/* Per-TV Safety Volume Cap */}
            <div className="rounded-xl border border-white/[0.06] bg-black/25 p-3">
              <div className="mb-1 flex justify-between">
                <span className="text-[var(--text-secondary)]">Per-TV Volume Safety Cap</span>
                <span className="tabular font-semibold text-white">
                  {activeTV.volumeCap ? `${activeTV.volumeCap}% max` : 'Off (100%)'}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={activeTV.volumeCap ?? 100}
                onChange={(e) => {
                  const val = Number(e.target.value)
                  updateTVVolumeCap(activeTV.id, val >= 100 ? undefined : val)
                }}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            {/* Manual MAC Override for Wake-on-LAN */}
            <div className="rounded-xl border border-white/[0.06] bg-black/25 p-3">
              <div className="mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                Wake-on-LAN MAC Address (auto-read from TV or enter manually)
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualMac}
                  onChange={(e) => setManualMac(e.target.value)}
                  placeholder={primaryMac ? formatMacAddress(primaryMac) : 'AA:BB:CC:DD:EE:FF'}
                  className="tabular min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-xs uppercase text-white placeholder:text-zinc-500 focus:border-[var(--accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    updateTVMac(activeTV.id, manualMac)
                    setManualMac('')
                  }}
                  className="hw-key shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                >
                  Save MAC
                </button>
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
                Find on TV: <strong>Settings → Network → Wi-Fi Connection → Advanced Wi-Fi Settings</strong>.
                Also enable <strong>General → Mobile TV On → Turn On via Wi-Fi</strong>.
              </p>
            </div>

            {primaryMac && (
              <div className="space-y-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 text-[var(--text-secondary)]">
                    <strong className="text-zinc-200">Wake-on-LAN:</strong>{' '}
                    <code className="break-all text-zinc-300">{generateWolCommand(primaryMac)}</code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(generateWolCommand(primaryMac), 'WoL command')}
                    aria-label="Copy Wake-on-LAN command"
                    className="hw-key shrink-0 rounded-lg p-2"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
                {isNativeApp() && (
                  <button
                    type="button"
                    onClick={() => {
                      void nativeSendWakeOnLan(primaryMac, activeTV.host)
                        .then((res) => {
                          const detail =
                            res && Array.isArray(res.targets) && res.targets.length > 0
                              ? `${res.bursts ?? 5}x bursts → ${res.targets.join(', ')}`
                              : 'ports 7 & 9'
                          showBanner(`Test WoL sent (${detail})`)
                        })
                        .catch((err) => showBanner(err instanceof Error ? err.message : String(err)))
                    }}
                    className="hw-key w-full rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white"
                  >
                    Send Test Wake-on-LAN Packet
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {status.connectionState === 'connected' ? (
                <button
                  type="button"
                  onClick={disconnectTV}
                  className="hw-key flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void connectToTV(activeTV).catch(() => undefined)}
                  className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white"
                >
                  <Wifi className="h-3.5 w-3.5" />
                  Reconnect
                </button>
              )}
              <button
                type="button"
                onClick={() => forgetTV(activeTV.id)}
                className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Forget Television
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[var(--text-muted)]">
            No TV selected. Tap Add TV to pair with your LG UN73006LA or another webOS television.
          </p>
        )}
      </section>

      {/* Experience, Input & Power */}
      <section className="surface-panel rounded-2xl p-4 sm:p-5">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Experience, Input & Reliability
        </h2>
        <div className="space-y-3 text-xs">
          {(
            [
              { key: 'autoConnectOnLaunch', label: 'Auto-Connect to Last TV on App Launch' },
              { key: 'hardwareVolumeKeys', label: 'Phone Volume Buttons Control TV (Android)' },
              { key: 'notificationRemote', label: 'Lock-Screen / Notification Mini Remote (Android)' },
              { key: 'compactRemoteMode', label: 'Compact Remote (Hide 0–9 Keypad)' },
              { key: 'haptics', label: 'Haptic Feedback (vibration)' },
              { key: 'scrollHaptics', label: 'Magic Wheel Scroll Haptic Ticks' },
              { key: 'buttonSound', label: 'Tactile Button Sound' },
              { key: 'keepScreenAwake', label: 'Keep Phone Screen Awake (Wake Lock)' },
              { key: 'autoReconnect', label: 'Auto-Reconnect on Drop / Unlock' },
              { key: 'desktopShortcuts', label: 'Desktop Keyboard Shortcuts (Arrows, H, M, +/-, Space)' },
              { key: 'autoSwitchKeyboard', label: 'Auto-Open Keyboard When TV Focuses Input' },
              { key: 'keyboardHistoryEnabled', label: 'Save Local Keyboard Query History' },
            ] as const
          ).map(({ key, label }) => (
            <label key={key} className="flex cursor-pointer items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">{label}</span>
              <input
                type="checkbox"
                checked={settings[key]}
                onChange={(e) => updateSettings((p) => ({ ...p, [key]: e.target.checked }))}
                className="h-4 w-4 shrink-0 accent-[var(--accent)]"
              />
            </label>
          ))}

          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            <div>
              <span className="mb-2 block text-[var(--text-secondary)]">Surface Theme</span>
              <div className="grid grid-cols-2 gap-2">
                {(['obsidian', 'graphite'] as const).map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => updateSettings((p) => ({ ...p, theme }))}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize ${
                      settings.theme === theme
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
                        : 'border-white/10 bg-white/[0.03] text-[var(--text-secondary)]'
                    }`}
                  >
                    {theme}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="mb-2 block text-[var(--text-secondary)]">Accent Color</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'crimson', label: 'Crimson', color: '#e1263b' },
                    { id: 'ice', label: 'Ice', color: '#38bdf8' },
                    { id: 'amber', label: 'Amber', color: '#e5a93b' },
                  ] as const
                ).map(({ id, label, color }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => updateSettings((p) => ({ ...p, accent: id }))}
                    className={`flex items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[11px] font-semibold ${
                      settings.accent === id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
                        : 'border-white/10 bg-white/[0.03] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pointer & Motion Calibration */}
      <section className="surface-panel rounded-2xl p-4 sm:p-5">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Pointer & Motion Calibration
        </h2>
        <div className="space-y-4 text-xs">
          <div>
            <div className="mb-1 flex justify-between">
              <span className="text-[var(--text-secondary)]">Touchpad Sensitivity</span>
              <span className="tabular font-semibold text-white">
                {settings.pointer.sensitivity.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3}
              step={0.1}
              value={settings.pointer.sensitivity}
              onChange={(e) =>
                updateSettings((p) => ({
                  ...p,
                  pointer: { ...p.pointer, sensitivity: Number(e.target.value) },
                }))
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between">
            <span className="text-[var(--text-secondary)]">Velocity-Based Cursor Acceleration</span>
            <input
              type="checkbox"
              checked={settings.pointer.acceleration}
              onChange={(e) =>
                updateSettings((p) => ({
                  ...p,
                  pointer: { ...p.pointer, acceleration: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>

          <div>
            <div className="mb-1 flex justify-between">
              <span className="text-[var(--text-secondary)]">Scroll Wheel Sensitivity</span>
              <span className="tabular font-semibold text-white">
                {settings.pointer.scrollSensitivity.toFixed(2)}×
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3}
              step={0.1}
              value={settings.pointer.scrollSensitivity}
              onChange={(e) =>
                updateSettings((p) => ({
                  ...p,
                  pointer: { ...p.pointer, scrollSensitivity: Number(e.target.value) },
                }))
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between">
              <span className="text-[var(--text-secondary)]">Gyro Motion Dead-Zone</span>
              <span className="tabular font-semibold text-white">
                {settings.pointer.motionDeadZone.toFixed(2)}°
              </span>
            </div>
            <input
              type="range"
              min={0.05}
              max={1.5}
              step={0.05}
              value={settings.pointer.motionDeadZone}
              onChange={(e) =>
                updateSettings((p) => ({
                  ...p,
                  pointer: { ...p.pointer, motionDeadZone: Number(e.target.value) },
                }))
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between">
              <span className="text-[var(--text-secondary)]">Gyro Smoothing</span>
              <span className="tabular font-semibold text-white">
                {Math.round(settings.pointer.motionSmoothing * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.9}
              step={0.05}
              value={settings.pointer.motionSmoothing}
              onChange={(e) =>
                updateSettings((p) => ({
                  ...p,
                  pointer: { ...p.pointer, motionSmoothing: Number(e.target.value) },
                }))
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between pt-1">
            <span className="text-[var(--text-secondary)]">Invert Scroll Direction</span>
            <input
              type="checkbox"
              checked={settings.pointer.invertScroll}
              onChange={(e) =>
                updateSettings((p) => ({
                  ...p,
                  pointer: { ...p.pointer, invertScroll: e.target.checked },
                }))
              }
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
        </div>
      </section>

      {/* Custom Quick Access (Hold 1-9) */}
      <section className="surface-panel rounded-2xl p-4 sm:p-5">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Quick Access (Hold Digits 1–9)
        </h2>
        <form onSubmit={handleSaveQuickAccess} className="grid gap-2 sm:grid-cols-[72px_1fr_1fr_auto]">
          <select
            value={qaDigit}
            onChange={(e) => setQaDigit(e.target.value)}
            className="rounded-xl border border-white/10 bg-black/40 px-2.5 py-2 text-xs text-white"
          >
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <option key={d} value={d}>
                Key {d}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={qaLabel}
            onChange={(e) => setQaLabel(e.target.value)}
            placeholder="Label (e.g. YouTube)"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={qaAppId}
            onChange={(e) => setQaAppId(e.target.value)}
            placeholder="App ID (e.g. youtube.leanback.v4)"
            className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
          />
          <button type="submit" className="hw-key rounded-xl px-3 py-2 text-xs font-semibold">
            Save
          </button>
        </form>
        {Object.keys(settings.quickAccess).length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {Object.entries(settings.quickAccess).map(([digit, info]) => (
              <span
                key={digit}
                className="rounded-lg border border-white/10 bg-black/30 px-2 py-1 text-[10.5px] text-zinc-200"
              >
                Hold <strong>{digit}</strong> → {info.label}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Streaming Shortcuts */}
      <section className="surface-panel rounded-2xl p-4 sm:p-5">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Remote Shortcut Buttons
        </h2>
        <div className="space-y-2.5">
          {settings.shortcuts.map((slot) => (
            <div key={slot.slotId} className="grid gap-2 sm:grid-cols-[120px_1fr] sm:items-center">
              <span className="text-xs font-semibold uppercase tracking-wide text-white">
                {slot.slotId}
              </span>
              {installedApps.length > 0 ? (
                <select
                  value={slot.appId}
                  onChange={(e) => {
                    const selected = installedApps.find((a) => a.id === e.target.value)
                    updateSettings((p) => ({
                      ...p,
                      shortcuts: p.shortcuts.map((s) =>
                        s.slotId === slot.slotId
                          ? { ...s, appId: e.target.value, label: selected?.title ?? s.label }
                          : s,
                      ),
                    }))
                  }}
                  className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
                >
                  {installedApps.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.title} ({app.id})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={slot.appId}
                  onChange={(e) =>
                    updateSettings((p) => ({
                      ...p,
                      shortcuts: p.shortcuts.map((s) =>
                        s.slotId === slot.slotId ? { ...s, appId: e.target.value } : s,
                      ),
                    }))
                  }
                  className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
                />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Optional Local Companion Bridge */}
      <section className="surface-panel space-y-2.5 rounded-2xl p-4 sm:p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Optional Local Companion Bridge
        </h2>
        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          Run <code>node bridge/lg-bridge.mjs</code> on a PC/Raspberry Pi on your Wi-Fi to unlock
          real UDP <strong>Wake-on-LAN</strong> and <strong>SSDP auto-discovery</strong>.
        </p>
        <div className="flex gap-2">
          <input
            type="url"
            value={settings.bridgeUrl}
            onChange={(e) => updateSettings((p) => ({ ...p, bridgeUrl: e.target.value }))}
            placeholder="http://192.168.1.10:3010"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={() => void handleBridgeCheck()}
            className="hw-key rounded-xl px-3 py-2 text-xs font-semibold"
          >
            Test
          </button>
        </div>
        {bridgeStatus && <div className="text-[11px] text-zinc-300">{bridgeStatus}</div>}
      </section>

      {/* Backup Export / Import */}
      <section className="surface-panel space-y-3 rounded-2xl p-4 sm:p-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Backup & Restore Configuration
        </h2>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={includeKeysInExport}
            onChange={(e) => setIncludeKeysInExport(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          <span>Include pairing client keys in exported JSON (sensitive)</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="hw-key flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="hw-key flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Upload className="h-3.5 w-3.5" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </section>

      {/* About */}
      <section className="surface-panel rounded-2xl p-4 text-xs text-[var(--text-secondary)]">
        <div className="font-semibold text-white">LP LG Magic Remote Pro · PWA v1.2</div>
        <div className="mt-0.5 text-[11px] font-medium text-[var(--accent)]">
          By Loopvora Technologies
        </div>
        <p className="mt-1.5 leading-relaxed">
          Built for the 2020 LG UN73006LA (webOS 5.x) with extensible SSAP support for other LG
          webOS TVs. Zero cloud backend, zero Firebase, zero paid APIs. Pairing keys stay strictly
          in your browser storage and are redacted in logs.
        </p>
      </section>
    </div>
  )
}
