import { useMemo, useState } from 'react'
import {
  Cable,
  Home,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Tv,
  XCircle,
} from 'lucide-react'
import { useTV } from '../app/TVContext'
import { webosManager } from '../services/webos/WebOSConnectionManager'
import { WELL_KNOWN_APP_IDS } from '../services/webos/constants'
import { createId } from '../utils/network'

export function AppsPage() {
  const {
    status,
    settings,
    installedApps,
    externalInputs,
    channels,
    appsLoading,
    refreshCatalog,
    sendAction,
    sendButton,
    togglePinApp,
    runMacro,
    saveMacro,
    deleteMacro,
    setAddTVModalOpen,
  } = useTV()
  const [query, setQuery] = useState('')
  const [section, setSection] = useState<'apps' | 'inputs' | 'channels' | 'scenes'>('apps')
  const [macroName, setMacroName] = useState('')
  const [macroAppId, setMacroAppId] = useState('netflix')
  const [macroInputId, setMacroInputId] = useState('')
  const [macroVolume, setMacroVolume] = useState('')

  const filteredApps = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return installedApps
    return installedApps.filter(
      (app) => app.title.toLowerCase().includes(needle) || app.id.toLowerCase().includes(needle),
    )
  }, [installedApps, query])

  const filteredChannels = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return channels
    return channels.filter(
      (ch) =>
        ch.channelName.toLowerCase().includes(needle) ||
        ch.channelNumber.toLowerCase().includes(needle),
    )
  }, [channels, query])

  const handleCreateMacro = (e: React.FormEvent) => {
    e.preventDefault()
    if (!macroName.trim()) return
    const steps: Array<{ type: 'input' | 'app' | 'volume' | 'delay'; value: string }> = []
    if (macroInputId) {
      steps.push({ type: 'input', value: macroInputId })
      steps.push({ type: 'delay', value: '500' })
    }
    if (macroAppId) {
      steps.push({ type: 'app', value: macroAppId })
    }
    if (macroVolume) {
      steps.push({ type: 'delay', value: '450' })
      steps.push({ type: 'volume', value: macroVolume })
    }
    saveMacro({ id: createId('macro'), name: macroName.trim(), steps })
    setMacroName('')
    setMacroInputId('')
    setMacroVolume('')
  }

  const isConnected = status.connectionState === 'connected'

  return (
    <div className="mx-auto max-w-4xl px-4 pb-24 pt-4">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-white">Apps, Inputs & Scenes</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Pin favorite apps to the remote or run multi-step TV scenes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => sendButton('HOME')}
            className="hw-key flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </button>
          <button
            type="button"
            disabled={!isConnected || appsLoading}
            onClick={() => void refreshCatalog()}
            className="hw-key flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${appsLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Section Switcher */}
      <div role="tablist" aria-label="TV content sections" className="mb-4 grid grid-cols-4 rounded-2xl border border-white/[0.08] bg-[#111317] p-1">
        {(
          [
            { id: 'apps', label: `Apps (${installedApps.length})` },
            { id: 'inputs', label: `Inputs (${externalInputs.length})` },
            { id: 'channels', label: `CH (${channels.length})` },
            { id: 'scenes', label: `Scenes (${settings.macros.length})` },
          ] as const
        ).map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={section === id}
            onClick={() => setSection(id)}
            className="mode-tab rounded-xl px-1.5 py-2 text-[11px] font-semibold sm:text-xs"
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'scenes' ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {settings.macros.map((macro) => (
              <div key={macro.id} className="surface-panel flex flex-col justify-between rounded-2xl p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                      {macro.name}
                    </h2>
                    <button
                      type="button"
                      aria-label={`Delete ${macro.name}`}
                      onClick={() => deleteMacro(macro.id)}
                      className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-rose-500/15 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {macro.steps.map((step, i) => (
                      <span
                        key={i}
                        className="rounded-md border border-white/10 bg-black/30 px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                      >
                        {step.type}: {step.value}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => runMacro(macro)}
                  className="mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] py-2 text-xs font-semibold text-white hover:brightness-110"
                >
                  <Play className="h-3.5 w-3.5" />
                  Run Scene
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateMacro} className="surface-panel space-y-3 rounded-2xl p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Create Custom Scene
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                required
                value={macroName}
                onChange={(e) => setMacroName(e.target.value)}
                placeholder="Scene name (e.g. PS5 Gaming)"
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white focus:border-[var(--accent)] focus:outline-none"
              />
              <input
                type="text"
                value={macroInputId}
                onChange={(e) => setMacroInputId(e.target.value)}
                placeholder="Input ID (optional, e.g. HDMI_1)"
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white focus:border-[var(--accent)] focus:outline-none"
              />
              <input
                type="text"
                value={macroAppId}
                onChange={(e) => setMacroAppId(e.target.value)}
                placeholder="App ID (optional, e.g. netflix)"
                className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white focus:border-[var(--accent)] focus:outline-none"
              />
              <input
                type="number"
                min={0}
                max={100}
                value={macroVolume}
                onChange={(e) => setMacroVolume(e.target.value)}
                placeholder="Target volume (optional)"
                className="tabular rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <button type="submit" className="hw-key flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold">
              <Plus className="h-3.5 w-3.5" />
              Save Scene
            </button>
          </form>
        </div>
      ) : !isConnected ? (
        <div className="surface-panel flex flex-col items-center rounded-2xl p-8 text-center">
          <Tv className="mb-3 h-10 w-10 text-[var(--text-muted)]" />
          <h2 className="text-sm font-semibold text-white">Connect to view installed apps</h2>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
            LG Magic Remote Pro queries <code>listLaunchPoints</code>, <code>getExternalInputList</code>, and{' '}
            <code>getChannelList</code> directly from your TV once paired.
          </p>
          <button
            type="button"
            onClick={() => setAddTVModalOpen(true)}
            className="mt-4 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
          >
            Connect LG TV
          </button>
        </div>
      ) : (
        <>
          {(section === 'apps' || section === 'channels') && (
            <div className="relative mb-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={section === 'apps' ? 'Filter installed apps…' : 'Search channels…'}
                className="w-full rounded-xl border border-white/10 bg-[#111317] py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
          )}

          {section === 'apps' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {filteredApps.map((app) => {
                const isRunning = status.foregroundApp?.appId === app.id
                const isPinned = settings.pinnedApps.some((p) => p.id === app.id)
                return (
                  <div
                    key={app.id}
                    className={`surface-panel flex flex-col rounded-2xl p-3 transition ${
                      isRunning ? 'border-[var(--accent)]' : ''
                    }`}
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
                        {app.icon ? (
                          <img
                            src={app.icon}
                            alt=""
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none'
                            }}
                          />
                        ) : (
                          <span className="text-sm font-bold text-zinc-300">
                            {app.title.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={isPinned ? `Unpin ${app.title}` : `Pin ${app.title} to remote`}
                        onClick={() => togglePinApp({ id: app.id, title: app.title })}
                        className={`rounded-lg p-1.5 transition ${
                          isPinned ? 'text-amber-400' : 'text-zinc-600 hover:text-zinc-300'
                        }`}
                      >
                        <Star className="h-4 w-4" fill={isPinned ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <div className="truncate text-xs font-semibold text-white">{app.title}</div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">{app.id}</div>
                    <div className="mt-3 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          sendAction(`Launch ${app.title}`, () => webosManager.apps.launchApp(app.id), 'medium')
                        }
                        className="hw-key flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold"
                      >
                        <Play className="h-3 w-3" />
                        Open
                      </button>
                      {isRunning && (
                        <button
                          type="button"
                          aria-label={`Close ${app.title}`}
                          onClick={() =>
                            sendAction(`Close ${app.title}`, () => webosManager.apps.closeApp(app.id))
                          }
                          className="hw-key flex items-center justify-center rounded-lg px-2 py-1.5 text-rose-400"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {section === 'inputs' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() =>
                  sendAction('Live TV', () => webosManager.apps.launchApp(WELL_KNOWN_APP_IDS.liveTv), 'medium')
                }
                className="surface-panel flex items-center justify-between rounded-2xl p-4 text-left transition hover:border-white/20"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.06]">
                    <Tv className="h-5 w-5 text-[var(--accent)]" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">Live TV</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">Built-in TV tuner</div>
                  </div>
                </div>
                <span className="text-[11px] font-medium text-emerald-400">Open</span>
              </button>

              {externalInputs.map((input) => (
                <button
                  key={input.id}
                  type="button"
                  onClick={() =>
                    sendAction(`Switch to ${input.label}`, () => webosManager.apps.switchInput(input.id), 'medium')
                  }
                  className="surface-panel flex items-center justify-between rounded-2xl p-4 text-left transition hover:border-white/20"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.06]">
                      <Cable className="h-5 w-5 text-zinc-200" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-white">{input.label}</div>
                      <div className="text-[11px] text-[var(--text-secondary)]">{input.id}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      input.connected
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-white/5 text-zinc-500'
                    }`}
                  >
                    {input.connected ? 'Active' : 'Idle'}
                  </span>
                </button>
              ))}
            </div>
          )}

          {section === 'channels' && (
            <div className="space-y-2">
              {filteredChannels.map((ch) => (
                <button
                  key={ch.channelId}
                  type="button"
                  onClick={() =>
                    sendAction(`Channel ${ch.channelNumber}`, () =>
                      webosManager.apps.openChannel({
                        channelId: ch.channelId,
                        channelNumber: ch.channelNumber,
                      }),
                    )
                  }
                  className={`surface-panel flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition hover:border-white/20 ${
                    status.currentChannel?.channelId === ch.channelId ? 'border-[var(--accent)]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="tabular w-12 text-sm font-bold text-[var(--accent)]">
                      {ch.channelNumber}
                    </span>
                    <div>
                      <div className="text-sm font-medium text-white">{ch.channelName}</div>
                      {ch.channelType && (
                        <div className="text-[10px] text-[var(--text-muted)]">{ch.channelType}</div>
                      )}
                    </div>
                  </div>
                  {status.currentChannel?.channelId === ch.channelId && (
                    <span className="text-[10px] font-semibold uppercase text-[var(--accent)]">Now</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
