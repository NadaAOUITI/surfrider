// Sound effects generated with the Web Audio API (no audio files).
// The context is created lazily on the first user gesture (browser autoplay rules).

const MUTE_KEY = 'nettoie_muted'

export class Sfx {
  private ctx: AudioContext | null = null
  muted = localStorage.getItem(MUTE_KEY) === '1'

  private ambient: { src: AudioBufferSourceNode; out: GainNode } | null = null
  private wantAmbient = false

  setMuted(m: boolean) {
    this.muted = m
    localStorage.setItem(MUTE_KEY, m ? '1' : '0')
    if (m) {
      this.stopAmbientNodes()
      this.stopMusic()
    }
    else if (this.wantAmbient) this.startAmbient()
  }

  /** Pink-ish noise (filtered white noise), the base of every water sound. */
  private noise(ctx: AudioContext, seconds: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds)
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    let b0 = 0
    let b1 = 0
    let b2 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.997 * b0 + w * 0.029
      b1 = 0.985 * b1 + w * 0.032
      b2 = 0.95 * b2 + w * 0.048
      d[i] = (b0 + b1 + b2 + w * 0.02) * 2.2
    }
    return buf
  }

  /** A wave breaking: noise swelling up, crashing bright, then hissing out on the sand (~2.4 s). */
  waveCrash() {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noise(ctx, 2.6)
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.Q.value = 0.7
    f.frequency.setValueAtTime(250, t)
    f.frequency.exponentialRampToValueAtTime(2600, t + 0.7)
    f.frequency.exponentialRampToValueAtTime(700, t + 2.4)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.65)
    g.gain.exponentialRampToValueAtTime(0.18, t + 1.2)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5)
    src.connect(f).connect(g).connect(ctx.destination)
    src.start(t)
    src.stop(t + 2.6)
  }

  /** Soft surf in the background while playing: looped noise, slow swell every ~8 s. */
  startAmbient() {
    this.wantAmbient = true
    const ctx = this.muted ? null : this.ctx // may still be resuming: nodes start with it
    if (!ctx || this.ambient) return
    const src = ctx.createBufferSource()
    src.buffer = this.noise(ctx, 4)
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 650
    const out = ctx.createGain()
    out.gain.value = 0.035
    // LFO on the volume: the surf comes and goes
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.125
    const depth = ctx.createGain()
    depth.gain.value = 0.025
    lfo.connect(depth).connect(out.gain)
    src.connect(f).connect(out).connect(ctx.destination)
    src.start()
    lfo.start()
    src.addEventListener('ended', () => lfo.stop())
    this.ambient = { src, out }
  }

  stopAmbient() {
    this.wantAmbient = false
    this.stopAmbientNodes()
  }

  private stopAmbientNodes() {
    if (!this.ambient) return
    try {
      this.ambient.src.stop()
    } catch {
      // already stopped
    }
    this.ambient.out.disconnect()
    this.ambient = null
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
  // --- Mode Tempête: the sinking --------------------------------------------------------

  /** Music bus: one melody at a time (lock), faded out in 0.15 s on stop. */
  private music: { bus: GainNode; until: number } | null = null

  get musicPlaying() {
    return !!this.music && !!this.ctx && this.ctx.currentTime < this.music.until
  }

  /**
   * An original, hymn-like minor motif (no existing tune) played by a warm
   * triangle + sine voice with vibrato, like a tin whistle over strings.
   * 'short' ≈ 4 s (first hull collapse), 'finale' ≈ 7 s (the ship goes down).
   */
  playSinking(kind: 'short' | 'finale') {
    const ctx = this.ready()
    if (!ctx) return
    if (this.musicPlaying) {
      if (kind === 'short') return // never two melodies at once
      this.stopMusic()
    }
    const t0 = ctx.currentTime + 0.05
    const bus = ctx.createGain()
    bus.gain.value = 0.9
    bus.connect(ctx.destination)
    // D minor; [midi note, beats]; 1 beat = 0.5 s
    const D = 62
    const short: [number, number][] = [
      [D, 1], [D + 3, 1], [D + 7, 1.5], [D + 5, 0.5], [D + 3, 1], [D + 2, 1], [D, 2],
    ]
    const finale: [number, number][] = [
      [D - 5, 1], [D, 1], [D + 3, 1], [D + 2, 0.5], [D, 0.5], [D - 2, 1], [D, 1],
      [D + 3, 1], [D + 7, 1], [D + 8, 1], [D + 7, 0.5], [D + 5, 0.5], [D + 3, 1], [D + 2, 1], [D, 2],
    ]
    const notes = kind === 'short' ? short : finale
    let t = t0
    for (const [midi, beats] of notes) {
      const dur = beats * 0.5
      this.voice(ctx, bus, 440 * 2 ** ((midi - 69) / 12), t, dur)
      t += dur
    }
    // low string drone under the melody
    this.drone(ctx, bus, 73.4, t0, t - t0)
    if (kind === 'finale') {
      this.horn(t0 + 0.2)
      this.horn(t - 1.6)
      this.bigSplash(t - 0.8)
    }
    this.music = { bus, until: t + 0.3 }
  }

  /** Stop the melody with a short fade (pause, mute, quit, replay). */
  stopMusic() {
    const ctx = this.ctx
    if (!ctx || !this.music) return
    const { bus } = this.music
    const now = ctx.currentTime
    bus.gain.cancelScheduledValues(now)
    bus.gain.setValueAtTime(bus.gain.value, now)
    bus.gain.linearRampToValueAtTime(0, now + 0.15)
    setTimeout(() => bus.disconnect(), 250)
    this.music = null
  }

  private voice(ctx: AudioContext, out: AudioNode, freq: number, t: number, dur: number) {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.06)
    g.gain.setValueAtTime(0.1, t + dur * 0.7)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12)
    const vib = ctx.createOscillator()
    vib.frequency.value = 5.5
    const vibDepth = ctx.createGain()
    vibDepth.gain.value = freq * 0.012
    vib.connect(vibDepth)
    for (const [type, mul, level] of [
      ['triangle', 1, 1],
      ['sine', 2, 0.35],
    ] as const) {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = freq * mul
      vibDepth.connect(o.frequency)
      const lv = ctx.createGain()
      lv.gain.value = level
      o.connect(lv).connect(g)
      o.start(t)
      o.stop(t + dur + 0.2)
    }
    vib.start(t)
    vib.stop(t + dur + 0.2)
    g.connect(out)
  }

  private drone(ctx: AudioContext, out: AudioNode, freq: number, t: number, dur: number) {
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = freq
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 320
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.6)
    g.gain.setValueAtTime(0.05, t + dur - 0.6)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3)
    o.connect(f).connect(g).connect(out)
    o.start(t)
    o.stop(t + dur + 0.4)
  }

  /** Ship horn: two detuned low sawtooths (~65 Hz) through a low-pass. */
  horn(at?: number) {
    const ctx = this.ready()
    if (!ctx) return
    const t = at ?? ctx.currentTime
    const out = this.music?.bus ?? ctx.destination
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 260
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.25)
    g.gain.setValueAtTime(0.22, t + 1.3)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8)
    for (const hz of [65, 65.8, 130.5]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = hz
      o.connect(f)
      o.start(t)
      o.stop(t + 1.9)
    }
    f.connect(g).connect(out)
  }

  /** A slab hitting the water: deep thump + noise burst. */
  bigSplash(at?: number) {
    const ctx = this.ready()
    if (!ctx) return
    const t = at ?? ctx.currentTime
    const thump = ctx.createOscillator()
    thump.frequency.setValueAtTime(110, t)
    thump.frequency.exponentialRampToValueAtTime(38, t + 0.4)
    const tg = ctx.createGain()
    tg.gain.setValueAtTime(0.35, t)
    tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
    thump.connect(tg).connect(ctx.destination)
    thump.start(t)
    thump.stop(t + 0.55)
    const src = ctx.createBufferSource()
    src.buffer = this.noise(ctx, 1)
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(2400, t)
    f.frequency.exponentialRampToValueAtTime(400, t + 0.9)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.45, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1)
    src.connect(f).connect(g).connect(ctx.destination)
    src.start(t)
  }

  /** Hull creak: a slow, rough, falling low tone. */
  creak() {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(140, t)
    o.frequency.linearRampToValueAtTime(90, t + 0.7)
    const am = ctx.createOscillator()
    am.frequency.value = 23
    const amg = ctx.createGain()
    amg.gain.value = 0.04
    am.connect(amg)
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 300
    f.Q.value = 4
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.08, t + 0.1)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8)
    amg.connect(g.gain)
    o.connect(f).connect(g).connect(ctx.destination)
    o.start(t)
    am.start(t)
    o.stop(t + 0.85)
    am.stop(t + 0.85)
  }
}
