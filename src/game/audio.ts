// Sound effects generated with the Web Audio API (no audio files).
// The context is created lazily on the first user gesture (browser autoplay rules).

const MUTE_KEY = 'nettoie_muted'

/**
 * "Nearer, My God, to Thee", tune BETHANY by Lowell Mason (1856), public
 * domain: the hymn the Titanic's band is said to have played as the ship
 * sank. One verse (80 beats), melody + one harmony line, same rhythm:
 * [melody midi, harmony midi, beats]. Transcribed from a public-domain MIDI.
 */
const A_PHRASE: [number, number, number][] = [
  [71, 55, 2], [69, 54, 1], [67, 55, 1], [67, 60, 1.5], [64, 55, 0.5], [64, 55, 2],
  [62, 55, 1], [67, 59, 1], [66, 57, 1], [69, 60, 1], [67, 59, 4],
]
const B_PHRASE: [number, number, number][] = [
  [71, 55, 2], [69, 54, 1], [67, 55, 1], [67, 60, 1.5], [64, 55, 0.5], [64, 55, 2],
  [62, 59, 2], [67, 55, 1], [71, 55, 1], [69, 54, 4],
]
const C_PHRASE: [number, number, number][] = [
  [74, 59, 2], [76, 60, 1], [74, 59, 1], [74, 59, 1.5], [71, 55, 0.5], [74, 59, 2],
  [74, 59, 2], [76, 60, 1], [74, 59, 1], [74, 57, 1.5], [71, 55, 0.5], [69, 54, 2],
]
export const HYMN: [number, number, number][] = [...A_PHRASE, ...B_PHRASE, ...A_PHRASE, ...C_PHRASE, ...A_PHRASE]
/** Seconds per beat (100 bpm in the source, a little slower here, like a band on deck). */
const HYMN_BEAT = 0.62
const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12)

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
  private loopTimer = 0

  /**
   * The hymn on a loop, non-stop, until stopMusic() (pause, mute, quit):
   * flute voice on the melody, soft strings on the harmony, a low drone.
   * Notes are scheduled 1.5 s ahead by a timer (seamless, no gap between verses
   * except a breath). Does nothing if it is already playing.
   */
  playHymnLoop() {
    const ctx = this.ready()
    if (!ctx || (this.music && this.loopTimer)) return
    this.stopMusic()
    const bus = ctx.createGain()
    bus.gain.setValueAtTime(0.0001, ctx.currentTime)
    bus.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 0.6)
    bus.connect(ctx.destination)
    this.music = { bus, until: Infinity }
    let next = ctx.currentTime + 0.1
    let i = 0
    const schedule = () => {
      if (this.music?.bus !== bus) return
      while (next < ctx.currentTime + 1.5) {
        const [mel, harm, beats] = HYMN[i]
        const dur = beats * HYMN_BEAT
        if (i === 0) this.drone(ctx, bus, 98, next, 80 * HYMN_BEAT) // low G under the whole verse
        this.voice(ctx, bus, midiHz(mel), next, dur * 0.94)
        this.pad(ctx, bus, midiHz(harm), next, dur)
        next += dur
        i = (i + 1) % HYMN.length
        if (i === 0) next += HYMN_BEAT // a breath between verses
      }
    }
    schedule()
    this.loopTimer = window.setInterval(schedule, 250)
  }

  /** Soft bowed-string note (harmony). */
  private pad(ctx: AudioContext, out: AudioNode, freq: number, t: number, dur: number) {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 1100
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.18)
    g.gain.setValueAtTime(0.04, t + dur * 0.8)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2)
    for (const [type, det] of [
      ['sawtooth', -4],
      ['triangle', 4],
    ] as const) {
      const o = ctx.createOscillator()
      o.type = type
      o.frequency.value = freq
      o.detune.value = det
      o.connect(f)
      o.start(t)
      o.stop(t + dur + 0.25)
    }
    f.connect(g).connect(out)
  }

  get musicPlaying() {
    return !!this.music && !!this.ctx && this.ctx.currentTime < this.music.until
  }

  /**
   * An original, hymn-like minor motif (no existing tune) played by a
   * tin-whistle/flute voice (sine + soft triangle, breath, delayed vibrato)
   * over a low string drone, with the ship horn and a splash.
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
    if (kind === 'short') this.horn(t0 + 0.1)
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
    clearInterval(this.loopTimer)
    this.loopTimer = 0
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
    // smooth flute-like attack and release
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.13, t + 0.09)
    g.gain.setValueAtTime(0.11, t + dur * 0.75)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.18)
    // vibrato only once the note is held (like a player)
    const vib = ctx.createOscillator()
    vib.frequency.value = 5.2
    const vibDepth = ctx.createGain()
    vibDepth.gain.setValueAtTime(0, t)
    vibDepth.gain.linearRampToValueAtTime(freq * (dur > 0.6 ? 0.014 : 0.006), t + Math.min(0.5, dur * 0.6))
    vib.connect(vibDepth)
    // a puff of breath at the start of each note
    const breath = ctx.createBufferSource()
    breath.buffer = this.noise(ctx, 0.2)
    const bf = ctx.createBiquadFilter()
    bf.type = 'bandpass'
    bf.frequency.value = freq * 2
    bf.Q.value = 2
    const bg = ctx.createGain()
    bg.gain.setValueAtTime(0.05, t)
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.15)
    breath.connect(bf).connect(bg).connect(out)
    breath.start(t)
    for (const [type, mul, level] of [
      ['sine', 1, 1],
      ['triangle', 1, 0.3],
      ['sine', 2, 0.12],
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
