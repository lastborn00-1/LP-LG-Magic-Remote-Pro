import { useEffect } from 'react'
import type { WebOSButtonName } from '../types/webos'

interface ShortcutHandlers {
  enabled: boolean
  connected: boolean
  sendButton: (button: WebOSButtonName) => void
  volumeUp: () => void
  volumeDown: () => void
  toggleMute: () => void
  togglePlayPause: () => void
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  )
}

export function useDesktopShortcuts(handlers: ShortcutHandlers): void {
  useEffect(() => {
    if (!handlers.enabled || !handlers.connected) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditableElement(e.target)) return

      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault()
          handlers.sendButton('UP')
          break
        case 'ArrowDown':
          e.preventDefault()
          handlers.sendButton('DOWN')
          break
        case 'ArrowLeft':
          e.preventDefault()
          handlers.sendButton('LEFT')
          break
        case 'ArrowRight':
          e.preventDefault()
          handlers.sendButton('RIGHT')
          break
        case 'Enter':
          e.preventDefault()
          handlers.sendButton('ENTER')
          break
        case 'Escape':
        case 'Backspace':
          e.preventDefault()
          handlers.sendButton('BACK')
          break
        case 'h':
        case 'H':
          handlers.sendButton('HOME')
          break
        case 'm':
        case 'M':
          handlers.toggleMute()
          break
        case '+':
        case '=':
          handlers.volumeUp()
          break
        case '-':
        case '_':
          handlers.volumeDown()
          break
        case ' ':
          e.preventDefault()
          handlers.togglePlayPause()
          break
        default:
          if (/^[0-9]$/.test(e.key)) {
            handlers.sendButton(e.key as WebOSButtonName)
          }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handlers])
}
