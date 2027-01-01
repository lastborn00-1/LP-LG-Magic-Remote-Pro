import { CheckCircle2, Tv } from 'lucide-react'
import { useTV } from '../../app/TVContext'
import { ModalDialog } from '../../components/ModalDialog'

export function PairingModal() {
  const { pairingModalOpen, setPairingModalOpen, disconnectTV, status } = useTV()

  return (
    <ModalDialog
      open={pairingModalOpen}
      title="Accept Pairing on Your LG TV"
      subtitle="Waiting for official LG webOS authorization confirmation."
      onClose={() => {
        setPairingModalOpen(false)
        if (status.connectionState === 'awaiting_pairing') {
          disconnectTV()
        }
      }}
    >
      <div className="space-y-4">
        <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-black/40 p-5 text-center">
          <div className="relative mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--accent-ring)] bg-[var(--accent-soft)]">
            <Tv className="h-7 w-7 text-[var(--accent)]" />
            <span className="absolute -right-1 -top-1 h-3 w-3 animate-ping rounded-full bg-[var(--accent)]" />
          </div>
          <p className="text-sm font-medium text-white">
            Look at your {status.activeTV?.name ?? 'LG TV'} screen
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Select <strong className="text-white">Yes / Accept</strong> on the pairing prompt shown on the television.
            Once accepted, your client key is stored locally for automatic reconnection.
          </p>
        </div>

        <ol className="space-y-2 text-xs text-[var(--text-secondary)]">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>Keep your phone and TV on the same Wi-Fi network.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>Use your TV button or original remote to press Accept once.</span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => {
            setPairingModalOpen(false)
            disconnectTV()
          }}
          className="w-full rounded-xl border border-white/12 bg-white/5 px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-white/10 hover:text-white"
        >
          Cancel Pairing
        </button>
      </div>
    </ModalDialog>
  )
}
