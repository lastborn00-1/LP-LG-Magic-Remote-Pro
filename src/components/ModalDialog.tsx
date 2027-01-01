import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

interface ModalDialogProps {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: React.ReactNode
}

export function ModalDialog({ open, title, subtitle, onClose, children }: ModalDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null)
  const headingId = `dlg_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const handleClose = () => {
    if (ref.current) {
      ref.current.returnValue = ''
    }
    onClose()
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={headingId}
      onClose={handleClose}
      onCancel={(e) => {
        e.preventDefault()
        handleClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          handleClose()
        }
      }}
    >
      <div className="surface-panel rounded-2xl border border-white/12 bg-[#14161b] p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h1 id={headingId} className="text-base font-semibold tracking-tight text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close dialog"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[var(--text-secondary)] transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
