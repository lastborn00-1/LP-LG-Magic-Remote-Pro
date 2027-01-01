import { useState } from 'react'
import { TVProvider, useTV } from './app/TVContext'
import { BottomNav, type MainTab } from './components/BottomNav'
import { ConnectionBar } from './components/ConnectionBar'
import { AddTVModal } from './features/connection/AddTVModal'
import { PairingModal } from './features/pairing/PairingModal'
import { VoiceModal } from './features/voice/VoiceModal'
import { AppsPage } from './pages/AppsPage'
import { DiagnosticsPage } from './pages/DiagnosticsPage'
import { RemotePage } from './pages/RemotePage'
import { SettingsPage } from './pages/SettingsPage'

function AppShell() {
  const [tab, setTab] = useState<MainTab>('remote')
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false)
  const { toastMessage } = useTV()

  return (
    <div className="min-h-dvh">
      <ConnectionBar onOpenDiagnostics={() => setDiagnosticsOpen(true)} />

      <main>
        {diagnosticsOpen ? (
          <DiagnosticsPage onBack={() => setDiagnosticsOpen(false)} />
        ) : (
          <>
            {tab === 'remote' && <RemotePage />}
            {tab === 'apps' && <AppsPage />}
            {tab === 'settings' && (
              <SettingsPage onOpenDiagnostics={() => setDiagnosticsOpen(true)} />
            )}
          </>
        )}
      </main>

      {!diagnosticsOpen && (
        <BottomNav
          active={tab}
          onSelect={(next) => {
            setDiagnosticsOpen(false)
            setTab(next)
          }}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4"
        >
          <div className="max-w-sm rounded-full border border-white/15 bg-[#191c22]/95 px-4 py-2 text-center text-xs font-medium text-white shadow-2xl backdrop-blur-md">
            {toastMessage}
          </div>
        </div>
      )}

      <AddTVModal />
      <PairingModal />
      <VoiceModal />
    </div>
  )
}

export default function App() {
  return (
    <TVProvider>
      <AppShell />
    </TVProvider>
  )
}
