import { Grid2x2, Settings, Smartphone } from 'lucide-react'

export type MainTab = 'remote' | 'apps' | 'settings'

interface BottomNavProps {
  active: MainTab
  onSelect: (tab: MainTab) => void
}

const ITEMS: Array<{ id: MainTab; label: string; icon: typeof Smartphone }> = [
  { id: 'remote', label: 'Remote', icon: Smartphone },
  { id: 'apps', label: 'Apps', icon: Grid2x2 },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export function BottomNav({ active, onSelect }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="safe-pb fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.07] bg-[#0b0c0f]/92 backdrop-blur-lg"
    >
      <div className="mx-auto grid max-w-md grid-cols-3 px-2 pt-1.5">
        {ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = active === id
          return (
            <button
              key={id}
              type="button"
              id={`nav-tab-${id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelect(id)}
              className={`relative flex flex-col items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
                isActive ? 'text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-8 rounded-full bg-[var(--accent)]"
                />
              )}
              <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.2 : 1.7} />
              <span>{label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
