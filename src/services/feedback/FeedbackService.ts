import { isNativeApp, nativeVibrate } from '../native/NativeTransport'

class FeedbackService {
  private audioCtx: AudioContext | null = null
  private hapticsEnabled = true
  private scrollHapticsEnabled = true
  private soundEnabled = false

  configure(options: { haptics: boolean; scrollHaptics?: boolean; buttonSound: boolean }): void {
    this.hapticsEnabled = options.haptics
    if (options.scrollHaptics !== undefined) {
      this.scrollHapticsEnabled = options.scrollHaptics
    }
    this.soundEnabled = options.buttonSound
  }

  tap(strength: 'light' | 'medium' | 'heavy' = 'light'): void {
    if (this.hapticsEnabled) {
      const ms = strength === 'heavy' ? 28 : strength === 'medium' ? 16 : 9
      this.triggerVibration(ms)
    }

    if (this.soundEnabled) {
      this.playClick(strength === 'heavy' ? 150 : strength === 'medium' ? 220 : 320)
    }
  }

  /**
   * Subtle mechanical detent tick for Magic Wheel and touchpad scroll steps.
   */
  tick(): void {
    if (this.hapticsEnabled && this.scrollHapticsEnabled) {
      this.triggerVibration(6)
    }
    if (this.soundEnabled) {
      this.playClick(460, 0.015, 0.025)
    }
  }

  private triggerVibration(ms: number): void {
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

  private playClick(frequency: number, duration = 0.028, gainLevel = 0.055): void {
    if (typeof window === 'undefined') return
    try {
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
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
      osc.frequency.exponentialRampToValueAtTime(frequency * 0.45, now + duration)
      gain.gain.setValueAtTime(gainLevel, now)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.002)
      osc.connect(gain)
      gain.connect(this.audioCtx.destination)
      osc.start(now)
      osc.stop(now + duration + 0.004)
    } catch {
      // Audio playback blocked or unavailable
    }
  }
}

export const feedbackService = new FeedbackService()
