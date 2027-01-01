import { Mic, MicOff, Send, CornerDownLeft, AlertCircle } from 'lucide-react'
import { useTV } from '../../app/TVContext'
import { ModalDialog } from '../../components/ModalDialog'
import { useVoiceInput } from '../../hooks/useVoiceInput'
import { webosManager } from '../../services/webos/WebOSConnectionManager'

export function VoiceModal() {
  const { voiceModalOpen, setVoiceModalOpen, sendAction, showBanner } = useTV()
  const voice = useVoiceInput()

  const sendText = (submit: boolean) => {
    const trimmed = voice.transcript.trim()
    if (!trimmed) {
      showBanner('Speak or type text first')
      return
    }
    sendAction('Voice Text', async () => {
      await webosManager.keyboard.insertText(trimmed, true)
      if (submit) {
        await webosManager.keyboard.sendEnterKey()
      }
    }, 'medium')
    setVoiceModalOpen(false)
  }

  return (
    <ModalDialog
      open={voiceModalOpen}
      title="Phone Voice-to-Text Input"
      subtitle="Uses your phone's browser speech recognition to type into an active text field on the TV."
      onClose={() => {
        voice.stop()
        setVoiceModalOpen(false)
      }}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>
            Native LG ThinQ microphone streaming requires the original Bluetooth Magic Remote RF link.
            This mode transcribes your voice locally via Web Speech API and sends the text over SSAP keyboard input.
          </span>
        </div>

        <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-black/35 p-5">
          <button
            type="button"
            disabled={!voice.supported}
            onClick={() => (voice.listening ? voice.stop() : voice.start())}
            className={`flex h-16 w-16 items-center justify-center rounded-full border transition ${
              voice.listening
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_0_24px_var(--accent-ring)] animate-pulse'
                : 'border-white/15 bg-white/10 text-white hover:bg-white/15'
            } disabled:opacity-40`}
            aria-label={voice.listening ? 'Stop listening' : 'Start listening'}
          >
            {voice.listening ? <MicOff className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
          </button>
          <span className="text-xs text-[var(--text-secondary)]">
            {!voice.supported
              ? 'Speech recognition unavailable in this browser'
              : voice.listening
                ? 'Listening… speak clearly'
                : 'Tap microphone to dictate'}
          </span>
        </div>

        {voice.error && (
          <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            {voice.error}
          </div>
        )}

        <div>
          <label htmlFor="voice-transcript" className="mb-1 block text-[11px] text-[var(--text-secondary)]">
            Transcribed text (editable)
          </label>
          <input
            id="voice-transcript"
            type="text"
            value={voice.transcript}
            onChange={(e) => voice.setTranscript(e.target.value)}
            placeholder="Your spoken search query appears here…"
            className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => sendText(false)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/8 px-3 py-2.5 text-xs font-semibold text-white hover:bg-white/12"
          >
            <Send className="h-3.5 w-3.5" />
            Type on TV
          </button>
          <button
            type="button"
            onClick={() => sendText(true)}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2.5 text-xs font-semibold text-white hover:brightness-110"
          >
            <CornerDownLeft className="h-3.5 w-3.5" />
            Type & Search
          </button>
        </div>
      </div>
    </ModalDialog>
  )
}
