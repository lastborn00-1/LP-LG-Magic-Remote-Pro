import { useState } from 'react'
import { CornerDownLeft, Delete, Eraser, Mic, Send, Space } from 'lucide-react'
import { useTV } from '../../app/TVContext'
import { webosManager } from '../../services/webos/WebOSConnectionManager'

const LETTER_ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm'],
]

const SYMBOL_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['@', '#', '$', '_', '&', '-', '+', '(', ')', '/'],
  ['*', '"', "'", ':', ';', '!', '?', '.', ','],
]

export function VirtualKeyboard() {
  const { status, settings, keyboardHistory, recordKeyboardText, clearKeyboardHistory, sendAction, setVoiceModalOpen } = useTV()
  const [text, setText] = useState('')
  const [shift, setShift] = useState(false)
  const [symbols, setSymbols] = useState(false)
  const [liveSync, setLiveSync] = useState(false)

  const handleInputChange = (next: string) => {
    setText(next)
    if (liveSync && status.connectionState === 'connected') {
      void webosManager.keyboard.insertText(next, true).catch(() => undefined)
    }
  }

  const pressKey = (key: string) => {
    const out = !symbols && shift ? key.toUpperCase() : key
    const next = text + out
    setText(next)
    if (shift && !symbols) setShift(false)
    if (status.connectionState === 'connected') {
      sendAction(`Type "${out}"`, () => webosManager.keyboard.insertText(out, false))
    }
  }

  const handleBackspace = () => {
    setText((prev) => prev.slice(0, -1))
    sendAction('Backspace', () => webosManager.keyboard.deleteCharacters(1))
  }

  const handleClear = () => {
    setText('')
    sendAction('Clear Text', () => webosManager.keyboard.clearField())
  }

  const handleSendAll = (submit: boolean, override?: string) => {
    const payload = override ?? text
    if (override !== undefined) setText(override)
    recordKeyboardText(payload)
    sendAction(
      submit ? 'Send & Enter' : 'Send Text',
      async () => {
        if (payload.length > 0) {
          await webosManager.keyboard.insertText(payload, true)
        }
        if (submit) {
          await webosManager.keyboard.sendEnterKey()
        }
      },
      'medium',
    )
  }

  const rows = symbols ? SYMBOL_ROWS : LETTER_ROWS

  return (
    <div className="remote-chassis mx-auto w-full max-w-[440px] rounded-[2rem] p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">TV Keyboard</h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {status.keyboardFocused
              ? 'TV text field focused — ready to type'
              : 'Focus a search bar on the TV before typing'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setLiveSync((v) => !v)}
          className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-semibold transition ${
            liveSync
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-white'
              : 'border-white/10 bg-white/[0.04] text-[var(--text-secondary)]'
          }`}
        >
          Live Sync {liveSync ? 'On' : 'Off'}
        </button>
      </div>

      {/* Native Phone Keyboard Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          handleSendAll(true)
        }}
        className="mb-3 space-y-2"
      >
        <div className="relative">
          <input
            id="tv-keyboard-input"
            type="text"
            value={text}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="Type with phone keyboard or tap keys below…"
            className="w-full rounded-xl border border-white/12 bg-black/45 py-2.5 pl-3.5 pr-10 text-sm text-white placeholder:text-zinc-600 focus:border-[var(--accent)] focus:outline-none"
          />
          <button
            type="button"
            aria-label="Voice input"
            onClick={() => setVoiceModalOpen(true)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--accent)]"
          >
            <Mic className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleClear}
            className="hw-key flex h-9 items-center justify-center gap-1 rounded-xl text-[11px] font-medium text-[var(--text-secondary)]"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleSendAll(false)}
            className="hw-key flex h-9 items-center justify-center gap-1 rounded-xl text-[11px] font-semibold"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
          <button
            type="submit"
            className="flex h-9 items-center justify-center gap-1 rounded-xl bg-[var(--accent)] text-[11px] font-semibold text-white hover:brightness-110"
          >
            <CornerDownLeft className="h-3.5 w-3.5" />
            Enter
          </button>
        </div>
      </form>

      {/* On-screen Tactile Key Grid */}
      <div className="space-y-1.5">
        {rows.map((row, idx) => (
          <div key={idx} className="flex justify-center gap-1">
            {idx === 2 && (
              <button
                type="button"
                onClick={() => setShift((v) => !v)}
                className={`hw-key flex h-10 min-w-[40px] items-center justify-center rounded-lg px-2 text-[11px] font-semibold ${
                  shift && !symbols ? 'border-[var(--accent)] text-[var(--accent)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                {symbols ? '#+=' : '⇧'}
              </button>
            )}
            {row.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => pressKey(key)}
                className="hw-key flex h-10 flex-1 items-center justify-center rounded-lg text-[13px] font-medium"
              >
                {!symbols && shift ? key.toUpperCase() : key}
              </button>
            ))}
            {idx === 2 && (
              <button
                type="button"
                aria-label="Backspace"
                onClick={handleBackspace}
                className="hw-key flex h-10 min-w-[42px] items-center justify-center rounded-lg px-2 text-[var(--text-secondary)]"
              >
                <Delete className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}

        {/* Bottom Space Row */}
        <div className="flex gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => setSymbols((v) => !v)}
            className="hw-key flex h-10 w-16 items-center justify-center rounded-lg text-[11px] font-semibold text-[var(--text-secondary)]"
          >
            {symbols ? 'ABC' : '123'}
          </button>
          <button
            type="button"
            onClick={() => pressKey(' ')}
            className="hw-key flex h-10 flex-1 items-center justify-center gap-1 rounded-lg text-[11px] font-medium text-[var(--text-secondary)]"
          >
            <Space className="h-3.5 w-3.5" />
            Space
          </button>
          <button
            type="button"
            onClick={() => sendAction('Enter', () => webosManager.keyboard.sendEnterKey())}
            className="hw-key flex h-10 w-16 items-center justify-center rounded-lg text-[11px] font-semibold text-white"
          >
            GO
          </button>
        </div>
      </div>

      {settings.keyboardHistoryEnabled && keyboardHistory.length > 0 && (
        <div className="mt-3 rounded-xl border border-white/[0.06] bg-black/25 p-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Recent Queries</span>
            <button
              type="button"
              onClick={clearKeyboardHistory}
              className="text-[10px] font-medium text-[var(--text-secondary)] hover:text-white"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {keyboardHistory.slice(0, 6).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => handleSendAll(true, item)}
                className="hw-key max-w-[160px] truncate rounded-lg px-2 py-1 text-[10.5px] text-zinc-200"
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
        Powered by <code>com.webos.service.ime</code>. Works in webOS Browser, YouTube, and standard
        inputs. Some apps with custom DRM keyboards (such as older Netflix search screens) restrict remote text injection.
      </p>
    </div>
  )
}
