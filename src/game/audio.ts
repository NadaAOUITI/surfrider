// Sound effects generated with the Web Audio API (no audio files).
// The context is created lazily on the first user gesture (browser autoplay rules).

const MUTE_KEY = 'nettoie_muted'

export class Sfx {
  private ctx: AudioContext | null = null
  muted = localStorage.getItem(MUTE_KEY) === '1'

  setMuted(m: boolean) {
    this.muted = m
    localStorage.setItem(MUTE_KEY, m ? '1' : '0')
  }

  /** Call from a user gesture (tap, click, key). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      this.ctx = new AC()
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  private ready(): AudioContext | null {
    return !this.muted && this.ctx && this.ctx.state === 'running' ? this.ctx : null
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'triangle', gain = 0.12, delay = 0, slideTo?: number) {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
    g.gain.setValueAtTime(gain, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  /** Ball on the board / a wall. */
  bounce() {
    this.tone(330, 0.06, 'triangle', 0.08)
  }

  /** Brick hit without breaking. */
  hit() {
    this.tone(520, 0.05, 'square', 0.05)
  }

  /** Brick broken: higher pitch with the combo. */
  pop(combo: number) {
    this.tone(600 + Math.min(combo, 10) * 60, 0.08, 'triangle', 0.1)
  }

  /** Water splash: filtered noise. */
  splash() {
    const ctx = this.ready()
    if (!ctx) return
    const len = Math.floor(ctx.sampleRate * 0.25)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2
    const src = ctx.createBufferSource()
    src.buffer = buf
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1400
    const g = ctx.createGain()
    g.gain.value = 0.25
    src.connect(filter).connect(g).connect(ctx.destination)
    src.start()
  }

  bonus() {
    this.tone(660, 0.08, 'sine', 0.1)
    this.tone(990, 0.12, 'sine', 0.1, 0.08)
  }

  lifeLost() {
    this.tone(300, 0.35, 'sawtooth', 0.06, 0, 110)
  }

  chime() {
    ;[523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 'sine', 0.1, i * 0.12))
  }

  gameOver() {
    ;[392, 330, 262].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.08, i * 0.18))
  }
}
