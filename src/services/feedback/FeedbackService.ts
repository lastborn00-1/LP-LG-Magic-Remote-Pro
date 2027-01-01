import { isNativeApp, nativeVibrate } from '../native/NativeTransport'

class FeedbackService {
  private audioCtx: AudioContext | null = null
  private hapticsEnabled = true
  private soundEnabled = false

  configure(options: { haptics: boolean; buttonSound: boolean }): void {
    this.hapticsEnabled = options.haptics
    this.soundEnabled = options.buttonSound
  }

  tap(strength: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (this.hapticsEnabled) {
      const ms = strength === 'heavy' ? 28 : strength === 'medium' ? 16 : 9
      if (isNativeApp()) {
        void nativeVibrate(ms)
      } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(ms)
        } catch {
          // Ignore browser vibration restrictions
        }
      }
    }

    if (this.soundEnabled) {
      this.playClick(strength === 'heavy' ? 150 : strength === 'medium' ? 220 : 320)
    }
  }

  private playClick(frequency: number): void {
    if (typeof window === 'undefined') return
    try {
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioContextCtor) return
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextCtor()
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume()
      }
      const now = this.audioCtx.currentTime
      const osc = this.audioCtx.createOscillator()
      const gain = this.audioCtx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(frequency, now)
      osc.frequency.exponentialRampToValueAtTime(frequency * 0.45, now + 0.028)
      gain.gain.setValueAtTime(0.055, now)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03)
      osc.connect(gain)
      gain.connect(this.audioCtx.destination)
      osc.start(now)
      osc.stop(now + 0.032)
    } catch {
      // Audio playback blocked or unavailable
    }
  }
}

export const feedbackService = new FeedbackService()
