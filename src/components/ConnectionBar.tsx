import { ChevronDown, Radio, Tv, Wifi, WifiOff } from 'lucide-react'
import { useTV } from '../app/TVContext'

interface ConnectionBarProps {
  onOpenDiagnostics: () => void
}

export function ConnectionBar({ onOpenDiagnostics }: ConnectionBarProps) {
  const { status, setAddTVModalOpen } = useTV()
  const { connectionState, activeTV, lastLatencyMs } = status

  const stateMeta = {
    connected: {
      dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]',
      label: activeTV?.deviceInfo?.modelName || activeTV?.name || 'Connected',
      sub: lastLatencyMs ? `${activeTV?.host} · ${lastLatencyMs}ms` : activeTV?.host ?? 'Online',
      icon: Wifi,
    },
    connecting: {
      dot: 'bg-amber-400 animate-pulse',
      label: 'Connecting…',
      sub: activeTV?.host ?? 'Opening WebSocket',
      icon: Radio,
    },
    awaiting_pairing: {
      dot: 'bg-amber-400 animate-pulse',
      label: 'Accept on TV',
      sub: 'Confirm pairing prompt',
      icon: Tv,
    },
    reconnecting: {
      dot: 'bg-amber-400 animate-pulse',
      label: 'Reconnecting…',
      sub: activeTV?.host ? `${activeTV.host} · Resuming` : 'Resuming connection…',
      icon: Radio,
    },
    error: {
      dot: 'bg-rose-500',
      label: 'Connection Error',
      sub: activeTV?.host ?? 'Tap to configure',
      icon: WifiOff,
    },
    disconnected: {
      dot: 'bg-zinc-500',
      label: 'No TV Connected',
      sub: 'Tap to connect LG webOS',
      icon: WifiOff,
    },
  }[connectionState]

  return (
    <header className="safe-pt sticky top-0 z-30 border-b border-white/[0.06] bg-[#0b0c0f]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 pb-2.5">
        <button
          type="button"
          id="btn-tv-selector"
          onClick={() => setAddTVModalOpen(true)}
          className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-1.5 text-left transition hover:bg-white/[0.08]"
        >
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${stateMeta.dot}`} />
          <div className="min-w-0">
            <div className="flex items-center gap-1 text-xs font-semibold tracking-tight text-white">
              <span className="truncate">{stateMeta.label}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            </div>
            <div className="tabular truncate text-[10px] text-[var(--text-secondary)]">
              {stateMeta.sub}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-2">
          {status.volume && connectionState === 'connected' && (
            <div className="tabular hidden items-center rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] sm:flex">
              {status.volume.muted ? 'MUTED' : `VOL ${status.volume.volume}`}
            </div>
          )}
          <button
            type="button"
            id="btn-open-diagnostics"
            onClick={onOpenDiagnostics}
            className="rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:bg-white/[0.09] hover:text-white"
          >
            Diagnostics
          </button>
        </div>
      </div>
    </header>
  )
}
