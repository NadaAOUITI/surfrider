// Breakout engine for "Nettoie le spot" (and the Mode Tempête overlay).
// Plain TypeScript, one <canvas>, delta-time movement with sub-steps (no
// tunnelling even at top speed). Sizes are CSS pixels.

import type { PollutionType } from '../db/types'
import type { Sfx } from './audio'
import {
  drawCurrent,
  drawFoamBall,
  drawLifeRing,
  drawOcean,
  drawPollution,
  drawRider,
  drawSurfboard,
  drawCrab,
  drawDolphin,
  drawJelly,
  drawSafetyLine,
  drawTurtle,
  drawWash,
  TYPE_STYLE,
} from './draw'
import type { Brick, WaveConfig } from './level'

export interface GBrick {
  id: number
  x: number
  y: number
  w: number
  h: number
  hits: number
  maxHits: number
  type: PollutionType | null
  alive: boolean
  /** Data brick drawn on the canvas (main game); absent for Mode Tempête DOM bricks. */
  data?: Brick
  /** Text flashed when the brick breaks ("Signalé le 12/11 · gravité 2"). */
  label?: string
  /** Rest x (the live current sways the piece around it). */
  x0?: number
}

export type Status = 'idle' | 'ready' | 'playing' | 'paused' | 'washing' | 'cleared' | 'won' | 'lost'

export interface Hud {
  score: number
  lives: number
  /** Current wave. */
  broken: number
  total: number
  /** Bricks to break to clear the wave (85 % in the main game). */
  needed: number
  /** All waves. */
  brokenAll: number
  combo: number
  wave: number
  status: Status
}

interface Ball {
  x: number
  y: number
  dx: number
  dy: number
  stuck: boolean
  slowUntil: number
  /** Hydro-Smash: pierces through pieces until then. */
  hydroUntil: number
  trail: { x: number; y: number }[]
}

type DropKind = 'multi' | 'long' | 'heart'
interface Drop {
  kind: DropKind
  x: number
  y: number
}
interface Bubble {
  x: number
  y: number
  phase: number
}
interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  size: number
}
interface Fx {
  kind: 'ripple' | 'tint' | 'smell' | 'label'
  x: number
  y: number
  t0: number
  dur: number
  text?: string
}
/** The trapped sea turtle of the wave (not a brick: not counted in the stats). */
interface Turtle {
  x: number
  x0: number
  y: number
  hits: number
  state: 'net' | 'swim' | 'dive'
  targets: GBrick[]
  heading: number
  t0: number
}
/** Jellyfish (waves 2–3): drifts across, the ball bounces off it. Not breakable. */
interface Jelly {
  x: number
  y: number
  vx: number
  phase: number
}
interface Callout {
  text: string
  t0: number
  prio: number
}

export interface EngineOptions {
  bricks: GBrick[]
  /** Draw the bricks and the ocean (false in Mode Tempête: the page is the wall). */
  drawWorld: boolean
  /** Ceiling (below the HUD). */
  top: number
  reducedMotion: boolean
  tide: boolean
  sfx: Sfx
  onHud: (hud: Hud) => void
  onBreak?: (b: GBrick) => void
  /** A hit that does not break the brick yet (Mode Tempête: the block cracks). */
  onHit?: (b: GBrick) => void
  wave?: WaveConfig
  /** Number of waves (the last one ends the game with "won"). */
  waves?: number
  /** Share of the bricks that clears a wave (default 1 = all). */
  clearAt?: number
  /** Mode Tempête: drawn under the board and ball when drawWorld is false (beach, water…). */
  backdrop?: (ctx: CanvasRenderingContext2D, t: number) => void
  /** Overrides the waterline (Mode Tempête: the water rises). */
  shoreY?: () => number
  /** false: no built-in progress/combo messages (the mode says its own). */
  encourage?: boolean
  /** 'ring': high-contrast orange life-ring ball (readable over light and dark pages). */
  ball?: 'foam' | 'ring'
}

/** Wave-wash transition between waves (s). */
const WASH_S = 2

const BALL_R = 7
const BOARD_H = 15
const LIVES = 3
const MAX_LIVES = 3
/** ~1 broken piece in 5 drops a power-up bubble. */
const BONUS_CHANCE = 0.2
const MAX_BALLS = 6
const WAX_S = 10
const SLOW_S = 3
const KEY_SPEED = 950 // px/s
const MAX_ANGLE = (62 * Math.PI) / 180
/** Never slower than this vertical share of the speed (no endless horizontal bounces). */
const MIN_DY = 0.3
/** Speed ramp: +1 % per brick hit, +0.3 %/s while playing, capped. Total speed ≤ 1.85 × base. */
const RAMP_PER_HIT = 0.01
const RAMP_PER_S = 0.003
const MAX_SPEED_MUL = 1.85
const CALLOUT_S = 0.9
const MAX_CALLOUTS = 2
const MAX_LABELS = 2
/** Surf Cutback: the board dashes up; a hit during the dash is a Hydro-Smash. */
const DASH_S = 0.28
const DASH_LIFT = 20
const CUTBACK_CD = 0.6
const HYDRO_S = 1.4
const TURTLE_SIZE = 34
const TURTLE_SPEED = 420
const TURTLE_KNOCKS = 4
/** Current bands (share of the waterline height) and their direction. */
const CURRENTS = [
  { y: 0.64, dir: 1 },
  { y: 0.82, dir: -1 },
]
const CURRENT_H = 28

const BONUS_STYLE: Record<DropKind, { label: string; fill: string }> = {
  multi: { label: '🫧 Multi-Écume', fill: '#9ee8f5' },
  long: { label: '🛹 Longboard', fill: '#ffc857' },
  heart: { label: '❤️ Cœur', fill: '#ff8fa3' },
}

const COMBO_TEXT: Record<number, string> = {
  3: 'Bien joué !',
  5: 'Vague parfaite ! ×5',
  8: 'Tube parfait ! ×8',
  12: 'Océan sauvé ! ×12',
}

export class Engine {
  W = 0
  H = 0
  t = 0
  status: Status = 'idle'
  score = 0
  lives = LIVES
  combo = 0
  broken = 0
  brokenAll = 0
  wave = 1
  bricks: GBrick[]
  tide: boolean
  private o: EngineOptions
  private cfg: WaveConfig
  private balls: Ball[] = []
  private board = { x: 0, w: 0, target: 0, v: 0 }
  private longUntil = 0
  private keys = { left: false, right: false }
  private drops: Drop[] = []
  private bubbles: Bubble[] = []
  private particles: Particle[] = []
  private fx: Fx[] = []
  private callouts: Callout[] = []
  private lastCallout = -10
  private milestones = new Set<number>()
  private flashes = new Map<number, number>()
  private shakeUntil = 0
  private freeze = 0
  private ramp = 0
  private driftY = 0
  private pausedFrom: Status = 'playing'
  private dashT0 = -10
  private crouchUntil = 0
  private turtles: Turtle[] = []
  private jellies: Jelly[] = []
  private turtleWave = 0
  private lastSave = -10

  constructor(o: EngineOptions) {
    this.o = o
    this.bricks = o.bricks
    this.tide = o.tide
    this.cfg = o.wave ?? { name: '', speed: 1, drift: 0, current: 0 }
    this.capHits()
  }

  get total() {
    return this.bricks.length
  }
  get cleaned() {
    return this.total ? this.broken / this.total : 0
  }
  get needed() {
    return Math.max(1, Math.ceil(this.total * (this.o.clearAt ?? 1)))
  }
  private washT0 = 0
  private get calm() {
    return this.o.reducedMotion
  }

  // --- Setup ---------------------------------------------------------------------------

  resize(W: number, H: number, rects?: Map<number, { x: number; y: number; w: number; h: number }>) {
    const sx = this.W ? W / this.W : 1
    for (const b of this.balls) b.x *= sx
    this.board.x = this.board.x ? this.board.x * sx : W / 2
    this.board.target = this.board.x
    this.W = W
    this.H = H
    if (!this.board.w) this.board.w = this.baseBoardW()
    if (rects) {
      for (const b of this.bricks) {
        const r = rects.get(b.id)
        if (r) Object.assign(b, r, { y: r.y + this.driftY, x0: r.x })
      }
    }
  }

  private baseBoardW() {
    return Math.max(72, Math.min(150, this.W * 0.2)) * (this.cfg.board ?? 1)
  }

  /** "Jouer": ball on the board, waiting for launch. */
  start() {
    this.status = 'ready'
    this.balls = [this.newStuckBall()]
    if (this.o.drawWorld && this.turtleWave !== this.wave) this.spawnAnimals()
    this.emit()
  }

  /**
   * Sea turtles caught in fishing nets (1 / 2 / 3 per wave), spread under the
   * wall, and from wave 2 jellyfish drifting across the water.
   */
  private spawnAnimals() {
    this.turtleWave = this.wave
    this.turtles = []
    this.jellies = []
    const alive = this.bricks.filter((b) => b.alive)
    if (!alive.length || !this.W) return
    const lowest = Math.max(...alive.map((b) => b.y + b.h))
    const sy = this.shoreY()
    const n = this.cfg.turtles ?? 1
    for (let i = 0; i < n; i++) {
      const x = this.W * ((i + 0.5) / n) + (Math.random() - 0.5) * this.W * (0.3 / n)
      const y = Math.min(lowest + TURTLE_SIZE * 0.9 + (i % 2) * 26, sy * 0.58)
      this.turtles.push({ x, x0: x, y, hits: 2, state: 'net', targets: [], heading: 0, t0: 0 })
    }
    const top = Math.min(lowest + 70, sy * 0.5)
    for (let i = 0; i < (this.cfg.jellies ?? 0); i++) {
      this.jellies.push({
        x: this.W * (0.15 + Math.random() * 0.7),
        y: top + (i / Math.max(1, (this.cfg.jellies ?? 1) - 1)) * Math.max(0, sy * 0.66 - top),
        vx: (i % 2 ? 1 : -1) * (28 + Math.random() * 22) * this.cfg.speed,
        phase: Math.random() * 6,
      })
    }
  }

  /** Next wave: new bricks, a short breather on the speed, same score and lives. */
  loadWave(bricks: GBrick[], cfg: WaveConfig, rects: Map<number, { x: number; y: number; w: number; h: number }>) {
    this.bricks = bricks
    this.cfg = cfg
    this.capHits()
    this.board.w = this.baseBoardW()
    this.wave += 1
    this.broken = 0
    this.driftY = 0
    this.ramp *= 0.5
    this.milestones.clear()
    this.drops = []
    this.bubbles = []
    this.combo = 0
    this.resize(this.W, this.H, rects)
    this.start()
  }

  /** Marée calme: every piece breaks in one hit. */
  private capHits() {
    const max = this.cfg.maxHits
    if (!max) return
    for (const b of this.bricks) {
      b.hits = Math.min(b.hits, max)
      b.maxHits = Math.min(b.maxHits, max)
    }
  }

  private newStuckBall(): Ball {
    return { x: this.board.x, y: 0, dx: 0, dy: -1, stuck: true, slowUntil: 0, hydroUntil: 0, trail: [] }
  }

  launch() {
    this.o.sfx.unlock()
    if (this.status !== 'ready' && this.status !== 'playing') return
    let launched = false
    for (const b of this.balls) {
      if (!b.stuck) continue
      const a = (Math.random() * 0.5 - 0.25) * MAX_ANGLE
      b.dx = Math.sin(a)
      b.dy = -Math.cos(a)
      b.stuck = false
      launched = true
    }
    if (launched) {
      this.status = 'playing'
      if (this.o.drawWorld) this.o.sfx.startAmbient()
      this.emit()
    } else if (this.status === 'playing' && this.o.drawWorld) {
      this.cutback()
    }
  }

  /** Surf Cutback: the board dashes up with a spray arc (0.6 s cooldown). */
  cutback() {
    if (this.status !== 'playing' || this.t - this.dashT0 < CUTBACK_CD) return
    this.dashT0 = this.t
    this.crouchUntil = this.t + DASH_S
    this.o.sfx.splash()
    const by = this.boardY()
    const n = this.calm ? 6 : 18
    for (let i = 0; i < n; i++) {
      // spray fanning out behind the board's movement
      const side = i % 2 ? 1 : -1
      const a = -Math.PI / 2 + side * (0.5 + Math.random() * 0.9)
      const v = 140 + Math.random() * 160
      this.particles.push({
        x: this.board.x + side * this.board.w * 0.35,
        y: by,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0,
        max: 0.4 + Math.random() * 0.3,
        color: Math.random() < 0.5 ? '#ffffff' : '#bff4ff',
        size: 1.5 + Math.random() * 2.5,
      })
    }
  }

  /** 0 → 1 → 0 over the dash. */
  private dashK() {
    const k = (this.t - this.dashT0) / DASH_S
    return k >= 0 && k < 1 ? Math.sin(Math.PI * k) : 0
  }

  setPaused(p: boolean) {
    if (p && (this.status === 'playing' || this.status === 'ready')) {
      this.pausedFrom = this.status
      this.status = 'paused'
      this.o.sfx.stopAmbient()
      this.emit()
    } else if (!p && this.status === 'paused') {
      this.status = this.pausedFrom
      if (this.o.drawWorld && this.status === 'playing') this.o.sfx.startAmbient()
      this.emit()
    }
  }

  /**
   * Mode Tempête: a whole hull section detaches. Its remaining bricks count as
   * broken (10 pts each); returns the ids that were still standing.
   */
  collapse(ids: number[]): number[] {
    if (this.status !== 'playing' && this.status !== 'ready') return []
    const gone = this.bricks.filter((b) => ids.includes(b.id) && b.alive)
    for (const b of gone) {
      b.alive = false
      this.broken += 1
      this.brokenAll += 1
      this.score += 10
    }
    if (gone.length && this.broken >= this.needed) this.endWave()
    this.emit()
    return gone.map((b) => b.id)
  }

  /** Foam burst + shake (a slab hitting the water). */
  splash(x: number, y: number, n = 30) {
    this.burst(x, y, '#ffffff', n)
    this.burst(x, y, '#9ee8da', Math.round(n / 2))
    if (!this.calm) this.shakeUntil = this.t + 0.3
  }

  /** "Terminer" after a cleared wave: the run ends as a win. */
  finish() {
    if (this.status !== 'cleared') return
    this.status = 'won'
    this.emit()
  }

  private endWave() {
    this.turtles = []
    this.jellies = []
    this.balls = []
    this.drops = []
    this.bubbles = []
    const last = this.wave >= (this.o.waves ?? 1)
    this.o.sfx.chime()
    if (this.o.drawWorld && !this.calm) {
      // the surfer's wave washes the leftovers away, then the choice card
      this.status = 'washing'
      this.washT0 = this.t
      this.o.sfx.stopAmbient()
      this.o.sfx.waveCrash()
    } else {
      this.afterWash(last)
    }
  }

  private afterWash(last: boolean) {
    for (const b of this.bricks) b.alive = false
    this.status = last ? 'won' : 'cleared'
    this.o.sfx.stopAmbient()
    this.emit()
  }

  // --- Controls --------------------------------------------------------------------------

  pointerTo(x: number) {
    this.board.target = x
  }
  key(dir: 'left' | 'right', down: boolean) {
    this.keys[dir] = down
  }

  // --- Loop ------------------------------------------------------------------------------

  /** y of the beach waterline. */
  shoreY() {
    return this.o.shoreY?.() ?? this.H - Math.max(40, this.H * 0.07)
  }

  boardY() {
    const bob = this.tide && !this.calm ? 6 * Math.sin((2 * Math.PI * this.t) / 4) : 0
    return this.shoreY() - 22 + bob - DASH_LIFT * this.dashK()
  }

  /** px/s: base from the screen height, × wave, × ramp (capped). */
  speed() {
    const base = Math.max(380, Math.min(560, this.H * 0.62))
    return base * Math.min(MAX_SPEED_MUL, this.cfg.speed * (1 + this.ramp))
  }

  update(dtRaw: number) {
    const dt = Math.min(dtRaw, 1 / 30)
    if (this.status === 'paused') return
    this.t += dt
    this.updateEffects(dt)
    if (this.freeze > 0) {
      // hit-stop: a few ms of stillness on heavy impacts
      this.freeze -= dt
      return
    }
    if (this.status === 'washing') {
      const k = (this.t - this.washT0) / WASH_S
      const front = -0.25 * this.W + k * 1.55 * this.W
      for (const b of this.bricks) {
        if (b.alive && b.x + b.w / 2 < front) {
          b.alive = false
          this.burst(b.x + b.w / 2, b.y + b.h / 2, '#ffffff', 4)
        }
      }
      if (k >= 1) this.afterWash(this.wave >= (this.o.waves ?? 1))
      return
    }
    if (this.status !== 'playing' && this.status !== 'ready') return

    // board (with tilt from its speed)
    const kd = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0)
    if (kd) this.board.target = this.board.x + kd * KEY_SPEED * dt
    const targetW = this.longUntil > this.t ? this.baseBoardW() * 1.45 : this.baseBoardW()
    this.board.w += (targetW - this.board.w) * Math.min(1, dt * 8)
    const half = this.board.w / 2
    this.board.target = Math.max(half, Math.min(this.W - half, this.board.target))
    const prevX = this.board.x
    this.board.x += (this.board.target - this.board.x) * Math.min(1, dt * 25)
    this.board.v += ((this.board.x - prevX) / dt - this.board.v) * Math.min(1, dt * 10)
    const by = this.boardY()

    if (this.status === 'playing') {
      if (!this.cfg.easy) this.ramp = Math.min(MAX_SPEED_MUL - 1, this.ramp + RAMP_PER_S * dt)
      // Courant fort / Marée noire: the wall drifts down, never past ~mid-screen
      if (this.cfg.drift > 0) {
        const lowest = Math.max(0, ...this.bricks.filter((b) => b.alive).map((b) => b.y + b.h))
        const step = this.cfg.drift * dt
        if (lowest + step < this.shoreY() * 0.6) {
          this.driftY += step
          for (const b of this.bricks) b.y += step
          for (const tu of this.turtles) tu.y += step
        }
      }
      // live current: the floating pieces sway left/right with the swells
      const amp = this.cfg.current ?? 0
      if (amp > 0 && this.o.drawWorld) {
        for (const b of this.bricks) {
          if (!b.alive || b.x0 === undefined) continue
          const a = Math.min(amp, b.w * 0.45)
          b.x = b.x0 + a * Math.sin(this.t * 0.9 + b.y * 0.05)
        }
        for (const tu of this.turtles) if (tu.state === 'net') tu.x = tu.x0 + amp * Math.sin(this.t * 0.9 + tu.y * 0.05)
      }
      this.updateTurtles(dt)
      for (const j of this.jellies) {
        // pulses forward, turns back at the edges
        j.phase += dt * 3
        j.x += j.vx * dt * (0.6 + 0.4 * Math.max(0, Math.sin(j.phase)))
        if (j.x < 24) j.vx = Math.abs(j.vx)
        if (j.x > this.W - 24) j.vx = -Math.abs(j.vx)
      }
    }

    // balls
    for (const ball of this.balls) {
      if (ball.stuck) {
        ball.x = this.board.x
        ball.y = by - BOARD_H / 2 - BALL_R - 1
        continue
      }
      ball.trail.push({ x: ball.x, y: ball.y })
      if (ball.trail.length > 8) ball.trail.shift()
      const s = this.speed() * (ball.slowUntil > this.t && ball.hydroUntil <= this.t ? 0.55 : 1)
      this.applyCurrents(ball, dt)
      const dist = s * dt
      const steps = Math.max(1, Math.ceil(dist / (BALL_R * 0.6)))
      for (let i = 0; i < steps; i++) {
        ball.x += (ball.dx * dist) / steps
        ball.y += (ball.dy * dist) / steps
        this.collideWalls(ball)
        this.collideBoard(ball, by)
        if (this.collideTurtle(ball)) break
        this.collideJellies(ball)
        if (this.collideBricks(ball)) break
      }
      if (this.status !== 'playing') break
    }

    // Marée calme: a lifeline of buoys along the shore sends the ball back (nobody loses wave 1)
    if (this.cfg.easy && this.status === 'playing') {
      const lineY = this.shoreY() - 2
      for (const b of this.balls) {
        if (b.stuck || b.y + BALL_R < lineY || b.dy <= 0) continue
        b.y = lineY - BALL_R
        b.dy = -Math.abs(b.dy)
        this.fixAngle(b)
        this.burst(b.x, lineY, '#ffffff', 6)
        this.o.sfx.bounce()
        if (this.t - this.lastSave > 4) {
          this.lastSave = this.t
          this.say('Rattrapée par la bouée ! 🛟', 1)
        }
      }
    }

    // lost balls
    const before = this.balls.length
    this.balls = this.balls.filter((b) => b.y - BALL_R < this.H + 10)
    if (before && !this.balls.length && this.status === 'playing') this.loseLife()

    // falling bubbles and bonuses
    for (const b of this.bubbles) {
      b.y += 70 * dt
      b.phase += dt * 3
    }
    this.bubbles = this.bubbles.filter((b) => {
      if (this.caught(b.x, b.y, 8, by)) {
        this.score += 25 * this.wave
        this.o.sfx.bonus()
        this.label(b.x, by - 30, `+${25 * this.wave} mousse attrapée`)
        this.emit()
        return false
      }
      return b.y < this.H + 20
    })
    for (const d of this.drops) d.y += 150 * dt
    this.drops = this.drops.filter((d) => {
      if (this.caught(d.x, d.y, 15, by)) {
        this.applyBonus(d)
        return false
      }
      return d.y < this.H + 20
    })
  }

  private caught(x: number, y: number, r: number, by: number) {
    return y + r >= by - BOARD_H / 2 && y - r <= by + BOARD_H / 2 && Math.abs(x - this.board.x) <= this.board.w / 2 + r
  }

  /** Keep a minimum vertical speed so the ball never bounces forever left/right. */
  private fixAngle(b: Ball) {
    if (Math.abs(b.dy) < MIN_DY) {
      b.dy = (b.dy < 0 ? -1 : 1) * MIN_DY
      b.dx = (b.dx < 0 ? -1 : 1) * Math.sqrt(1 - MIN_DY * MIN_DY)
    }
  }

  private collideWalls(b: Ball) {
    if (b.x < BALL_R) {
      b.x = BALL_R
      b.dx = Math.abs(b.dx)
      this.fixAngle(b)
    } else if (b.x > this.W - BALL_R) {
      b.x = this.W - BALL_R
      b.dx = -Math.abs(b.dx)
      this.fixAngle(b)
    }
    if (b.y < this.o.top + BALL_R) {
      b.y = this.o.top + BALL_R
      b.dy = Math.abs(b.dy)
    }
  }

  private collideBoard(b: Ball, by: number) {
    if (b.dy <= 0) return
    const topY = by - BOARD_H / 2
    if (b.y + BALL_R < topY || b.y - BALL_R > by + BOARD_H / 2) return
    const half = this.board.w / 2
    if (Math.abs(b.x - this.board.x) > half + BALL_R) return
    // angle depends on where the ball lands on the board
    const off = Math.max(-1, Math.min(1, (b.x - this.board.x) / half))
    const a = off * MAX_ANGLE
    b.dx = Math.sin(a)
    b.dy = -Math.cos(a)
    b.y = topY - BALL_R
    this.combo = 0
    this.o.sfx.bounce()
    if (this.o.drawWorld && this.t - this.dashT0 < DASH_S + 0.06) {
      b.hydroUntil = this.t + HYDRO_S
      b.slowUntil = 0
      this.crouchUntil = this.t + 0.25
      this.say('Cutback Smash !', 2)
      this.burst(b.x, b.y, '#7ff0ff', 14)
    }
    this.emit()
  }

  /** Current bands nudge the ball sideways (it curves while crossing them). */
  private applyCurrents(ball: Ball, dt: number) {
    const amp = this.cfg.current ?? 0
    if (!amp || !this.o.drawWorld) return
    const strength = Math.min(1, amp / 22)
    const sy = this.shoreY()
    for (const c of CURRENTS) {
      if (Math.abs(ball.y - sy * c.y) > CURRENT_H / 2) continue
      ball.dx += c.dir * strength * 3.5 * dt
      const n = Math.hypot(ball.dx, ball.dy) || 1
      ball.dx /= n
      ball.dy /= n
      this.fixAngle(ball)
    }
  }

  /** Net around the turtle: 2 hits (a Hydro-Smash tears it at once). */
  private collideTurtle(ball: Ball): boolean {
    for (const tu of this.turtles) if (tu.state === 'net' && this.collideOneTurtle(ball, tu)) return true
    return false
  }

  private collideOneTurtle(ball: Ball, tu: Turtle): boolean {
    const R = TURTLE_SIZE * 0.55
    const ex = ball.x - tu.x
    const ey = ball.y - tu.y
    const d = Math.hypot(ex, ey)
    if (d > R + BALL_R) return false
    const hydro = ball.hydroUntil > this.t
    if (!hydro) {
      // bounce off the net (reflect on the normal)
      const nx = ex / (d || 1)
      const ny = ey / (d || 1)
      const dot = ball.dx * nx + ball.dy * ny
      if (dot < 0) {
        ball.dx -= 2 * dot * nx
        ball.dy -= 2 * dot * ny
      }
      ball.x = tu.x + nx * (R + BALL_R + 0.5)
      ball.y = tu.y + ny * (R + BALL_R + 0.5)
      this.fixAngle(ball)
    }
    tu.hits = hydro ? 0 : tu.hits - 1
    this.burst(tu.x, tu.y, '#e8dfc4', 8)
    if (tu.hits > 0) {
      this.o.sfx.hit()
      return true
    }
    this.freeTurtle(tu)
    return !hydro
  }

  /** Jellyfish: the ball bounces off the bell (a Hydro-Smash goes through). */
  private collideJellies(ball: Ball) {
    if (ball.hydroUntil > this.t) return
    for (const j of this.jellies) {
      const R = 15
      const ex = ball.x - j.x
      const ey = ball.y - j.y
      const d = Math.hypot(ex, ey)
      if (d > R + BALL_R) continue
      const nx = ex / (d || 1)
      const ny = ey / (d || 1)
      const dot = ball.dx * nx + ball.dy * ny
      if (dot < 0) {
        ball.dx -= 2 * dot * nx
        ball.dy -= 2 * dot * ny
      }
      ball.x = j.x + nx * (R + BALL_R + 0.5)
      ball.y = j.y + ny * (R + BALL_R + 0.5)
      this.fixAngle(ball)
      this.burst(j.x, j.y, '#ff9ecf', 5)
      this.o.sfx.bounce()
      this.say('Boing ! Une méduse', 0)
    }
  }

  private freeTurtle(tu: Turtle) {
    tu.state = 'swim'
    tu.t0 = this.t
    this.score += 50 * this.wave
    this.o.sfx.bonus()
    this.say('Tortue libérée ! 🐢', 2)
    this.burst(tu.x, tu.y, '#9ee8da', 18)
    // it swims through the 3–4 nearest pieces and knocks them out (not ones another turtle is after)
    const taken = new Set(this.turtles.flatMap((o) => (o === tu ? [] : o.targets)))
    tu.targets = this.bricks
      .filter((b) => b.alive && !taken.has(b))
      .sort((a, b) => Math.hypot(a.x + a.w / 2 - tu.x, a.y + a.h / 2 - tu.y) - Math.hypot(b.x + b.w / 2 - tu.x, b.y + b.h / 2 - tu.y))
      .slice(0, TURTLE_KNOCKS)
    this.emit()
  }

  private updateTurtles(dt: number) {
    if (this.status !== 'playing') return
    for (const tu of [...this.turtles]) this.updateTurtle(tu, dt)
    this.turtles = this.turtles.filter((tu) => !(tu.state === 'dive' && this.t - tu.t0 > 0.9))
  }

  private updateTurtle(tu: Turtle, dt: number) {
    if (this.status !== 'playing') return
    if (tu.state === 'swim') {
      while (tu.targets.length && !tu.targets[0].alive) tu.targets.shift()
      const tg = tu.targets[0]
      if (!tg) {
        tu.state = 'dive'
        tu.t0 = this.t
        return
      }
      const tx = tg.x + tg.w / 2
      const ty = tg.y + tg.h / 2
      const dx = tx - tu.x
      const dy = ty - tu.y
      const d = Math.hypot(dx, dy)
      tu.heading = Math.atan2(dy, dx)
      const step = TURTLE_SPEED * dt
      if (d <= step + 6) {
        tu.x = tx
        tu.y = ty
        tu.targets.shift()
        tg.hits = 1
        this.hitBrick(tg)
      } else {
        tu.x += (dx / d) * step
        tu.y += (dy / d) * step
      }
    } else if (tu.state === 'dive') {
      // dives away: keeps swimming forward while sinking out of sight
      tu.x += Math.cos(tu.heading) * 160 * dt
      tu.y += Math.sin(tu.heading) * 160 * dt
    }
  }

  private collideBricks(ball: Ball): boolean {
    const hydro = ball.hydroUntil > this.t
    for (const br of this.bricks) {
      if (!br.alive) continue
      const cx = Math.max(br.x, Math.min(ball.x, br.x + br.w))
      const cy = Math.max(br.y, Math.min(ball.y, br.y + br.h))
      const ex = ball.x - cx
      const ey = ball.y - cy
      if (ex * ex + ey * ey > BALL_R * BALL_R) continue
      if (hydro) {
        // Hydro-Smash: breaks the piece in one go and keeps going (no bounce)
        br.hits = 1
        this.hitBrick(br, ball)
        if (this.status !== 'playing') return true
        continue
      }
      // bounce on the side with the smallest penetration
      const penX = Math.min(Math.abs(ball.x + BALL_R - br.x), Math.abs(br.x + br.w - (ball.x - BALL_R)))
      const penY = Math.min(Math.abs(ball.y + BALL_R - br.y), Math.abs(br.y + br.h - (ball.y - BALL_R)))
      if (penX < penY) {
        ball.dx = ball.x < br.x + br.w / 2 ? -Math.abs(ball.dx) : Math.abs(ball.dx)
        ball.x += ball.dx * penX
      } else {
        ball.dy = ball.y < br.y + br.h / 2 ? -Math.abs(ball.dy) : Math.abs(ball.dy)
        ball.y += ball.dy * penY
      }
      this.fixAngle(ball)
      this.hitBrick(br, ball)
      return true
    }
    return false
  }

  private hitBrick(br: GBrick, ball?: Ball) {
    br.hits -= 1
    this.combo += 1
    if (!this.cfg.easy) this.ramp = Math.min(MAX_SPEED_MUL - 1, this.ramp + RAMP_PER_HIT)
    this.flashes.set(br.id, this.t)
    const cx = br.x + br.w / 2
    const cy = br.y + br.h / 2
    const color = br.type ? TYPE_STYLE[br.type].fill : '#ffffff'
    this.burst(cx, cy, color, br.hits > 0 ? 5 : 14)
    // Film huileux: slows the ball (it turns dark) for 3 s, on every touch.
    if (ball && br.type === 'film_huileux' && ball.hydroUntil <= this.t) ball.slowUntil = this.t + SLOW_S
    if (br.hits > 0) {
      this.score += 5 * this.wave
      this.o.sfx.hit()
      this.o.onHit?.(br)
      this.emit()
      return
    }
    br.alive = false
    this.crouchUntil = Math.max(this.crouchUntil, this.t + 0.15)
    this.broken += 1
    this.brokenAll += 1
    this.score += 10 * br.maxHits * this.multiplier() * this.wave
    this.o.sfx.pop(this.combo)
    this.fx.push({ kind: 'ripple', x: cx, y: cy, t0: this.t, dur: 0.7 })
    if (br.label) this.label(cx, cy, br.label)
    if (br.maxHits > 1 && !this.calm) {
      this.shakeUntil = this.t + 0.18
      this.freeze = 0.045
    }
    switch (br.type) {
      case 'mousse':
        this.bubbles.push({ x: cx - br.w / 4, y: cy, phase: 0 }, { x: cx + br.w / 4, y: cy, phase: Math.PI })
        break
      case 'couleur_eau':
        this.fx.push({ kind: 'tint', x: cx, y: cy, t0: this.t, dur: 2 })
        break
      case 'odeur':
        this.fx.push({ kind: 'smell', x: cx, y: cy, t0: this.t, dur: 1.4 })
        break
    }
    if (Math.random() < BONUS_CHANCE) {
      const kinds: DropKind[] = ['multi', 'long', 'heart']
      this.drops.push({ kind: kinds[Math.floor(Math.random() * 3)], x: cx, y: cy })
    }
    if (this.o.encourage !== false) this.encourage(br)
    this.o.onBreak?.(br)
    if (this.broken >= this.needed) this.endWave()
    this.emit()
  }

  /** ×1, ×2 … ×8: consecutive bricks without touching the board. */
  multiplier() {
    return Math.min(8, Math.max(1, this.combo))
  }

  // --- Encouragement ------------------------------------------------------------------

  /** Big centred message. Max 2 on screen, 0.5 s cooldown; important ones (prio 2) always pass. */
  say(text: string, prio = 1) {
    if (prio < 2 && this.t - this.lastCallout < 0.5) return
    this.callouts = this.callouts.filter((c) => this.t - c.t0 < CALLOUT_S)
    if (this.callouts.length >= MAX_CALLOUTS) {
      const weakest = this.callouts.reduce((a, c) => (c.prio <= a.prio ? c : a))
      if (weakest.prio > prio) return
      this.callouts = this.callouts.filter((c) => c !== weakest)
    }
    this.callouts.push({ text, t0: this.t, prio })
    this.lastCallout = this.t
  }

  private encourage(br: GBrick) {
    const left = this.needed - this.broken
    const progress = this.broken / this.needed
    const ocean = this.o.drawWorld
    if (left <= 0) return this.say(ocean ? 'Vague nettoyée !' : 'Site démoli !', 2)
    if (left === 1) return this.say(ocean ? 'Dernier déchet !' : 'Dernier morceau !', 2)
    for (const [k, text] of [
      [0.75, ocean ? 'Plus que quelques déchets !' : 'Le site s’effondre !'],
      [0.5, ocean ? 'La moitié ! L’eau s’éclaircit' : 'La moitié du site à terre !'],
      [0.25, ocean ? '25 % du spot nettoyé !' : 'Ça commence à craquer !'],
    ] as const) {
      if (progress >= k && !this.milestones.has(k)) {
        this.milestones.add(k)
        return this.say(text, 2)
      }
    }
    const c = COMBO_TEXT[this.combo] ?? (this.combo > 12 && this.combo % 4 === 0 ? `Incroyable ! ×${this.combo}` : null)
    if (c) return this.say(c, 1)
    if (br.maxHits >= 3) this.say('Tenace, celui-là !', 0)
  }

  private applyBonus(d: Drop) {
    this.o.sfx.bonus()
    const by = this.boardY()
    if (d.kind === 'long') {
      this.longUntil = this.t + WAX_S
      this.label(this.board.x, by - 30, 'Longboard : planche +45 % !')
    } else if (d.kind === 'multi') {
      // every moving ball splits in 3 (capped so it stays readable)
      for (const src of this.balls.filter((b) => !b.stuck)) {
        const a = Math.atan2(src.dx, -src.dy)
        for (const da of [-0.45, 0.45]) {
          if (this.balls.length >= MAX_BALLS) break
          const n = a + da
          this.balls.push({ ...src, trail: [], dx: Math.sin(n), dy: -Math.abs(Math.cos(n)) })
        }
      }
      this.label(this.board.x, by - 30, 'Multi-Écume : 3 balles !')
    } else {
      this.lives = Math.min(MAX_LIVES, this.lives + 1)
      this.label(this.board.x, by - 30, 'Cœur bonus !')
    }
    this.emit()
  }

  private loseLife() {
    this.lives -= 1
    this.combo = 0
    this.drops = []
    this.longUntil = 0
    this.ramp *= 0.4 // breather after a lost board
    if (this.lives <= 0) {
      this.status = 'lost'
      this.o.sfx.stopAmbient()
      this.o.sfx.gameOver()
    } else {
      this.o.sfx.lifeLost()
      this.say(this.lives > 1 ? 'Pas grave, on y retourne !' : 'Dernière planche, concentre-toi !', 2)
      this.status = 'ready'
      this.balls = [this.newStuckBall()]
    }
    this.emit()
  }

  private label(x: number, y: number, text: string) {
    // data labels: keep only the newest ones so they never cover the game
    const labels = this.fx.filter((f) => f.kind === 'label')
    if (labels.length >= MAX_LABELS) this.fx = this.fx.filter((f) => f !== labels[0])
    this.fx.push({ kind: 'label', x, y, t0: this.t, dur: 1.2, text })
  }

  private burst(x: number, y: number, color: string, n: number) {
    const count = this.calm ? Math.ceil(n / 3) : n
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = 60 + Math.random() * 180
      const water = Math.random() < 0.45
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 50,
        life: 0,
        max: 0.45 + Math.random() * 0.4,
        color: water ? (Math.random() < 0.5 ? '#ffffff' : '#9ee8da') : color,
        size: water ? 1.5 + Math.random() * 2.5 : 2 + Math.random() * 3,
      })
    }
  }

  private updateEffects(dt: number) {
    for (const p of this.particles) {
      p.life += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += 320 * dt
    }
    this.particles = this.particles.filter((p) => p.life < p.max)
    this.fx = this.fx.filter((f) => this.t - f.t0 < f.dur)
  }

  private emit() {
    this.o.onHud({
      score: this.score,
      lives: this.lives,
      broken: this.broken,
      total: this.total,
      needed: this.needed,
      brokenAll: this.brokenAll,
      combo: this.combo,
      wave: this.wave,
      status: this.status,
    })
  }

  // --- Drawing ---------------------------------------------------------------------------

  draw(ctx: CanvasRenderingContext2D) {
    const { W, H } = this
    ctx.save()
    if (this.o.drawWorld) {
      // water clears with the wave progress; fish flee as the surfer's wave passes
      const progress = Math.min(1, this.broken / this.needed)
      const washK = Math.min(1, (this.t - this.washT0) / WASH_S)
      const flee = this.status === 'washing' ? washK : this.status === 'cleared' ? 1 : 0
      drawOcean(ctx, W, H, this.t, progress, this.shoreY(), this.calm, flee)
      const amp = this.cfg.current ?? 0
      if (amp > 0 && (this.status === 'playing' || this.status === 'ready' || this.status === 'paused')) {
        const sy = this.shoreY()
        for (const c of CURRENTS) drawCurrent(ctx, W, sy * c.y, CURRENT_H, c.dir, this.calm ? 0 : this.t, Math.min(1, amp / 22))
      }
      if (!this.calm) {
        // a dolphin leaps across the bay every few seconds (decor, no collision)
        const cycle = Math.floor(this.t / 6)
        const k = (this.t % 6) / 2.4
        if (k < 1 && this.status !== 'washing') {
          const dir = cycle % 2 ? 1 : -1
          const sy = this.shoreY()
          const baseY = sy * (0.3 + ((cycle * 0.37) % 0.35))
          const x = dir > 0 ? -40 + k * (W + 80) : W + 40 - k * (W + 80)
          const y = baseY - Math.sin(Math.PI * k) * 46
          drawDolphin(ctx, x, y, dir, Math.cos(Math.PI * k) * -0.9 * dir, 0.75 + 0.35 * (baseY / sy), k)
        }
        drawCrab(ctx, ((this.t * 18) % (W + 60)) - 30, this.shoreY() + (H - this.shoreY()) * 0.6, this.t)
      }
      if (this.cfg.easy && this.status !== 'washing') drawSafetyLine(ctx, W, this.shoreY() - 2, this.calm ? 0 : this.t)
    }
    else {
      ctx.clearRect(0, 0, W, H)
      this.o.backdrop?.(ctx, this.t)
    }
    if (this.shakeUntil > this.t) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6)

    if (this.o.drawWorld) {
      for (const b of this.bricks) {
        if (!b.alive || !b.data) continue
        const since = this.t - (this.flashes.get(b.id) ?? -1)
        const depth = Math.max(0, Math.min(1, (b.y + b.h / 2) / this.shoreY()))
        drawPollution(ctx, b.data, b, b.hits, b.maxHits, this.t, since < 0.1 ? 0.7 * (1 - since / 0.1) : 0, this.calm, depth)
      }
      for (const j of this.jellies) drawJelly(ctx, j.x, j.y, this.calm ? 0 : this.t + j.phase)
      for (const tu of this.turtles) {
        ctx.save()
        if (tu.state === 'dive') {
          // sinks: fades and shrinks
          const k = Math.min(1, (this.t - tu.t0) / 0.9)
          ctx.globalAlpha = 1 - k
          ctx.translate(tu.x, tu.y)
          ctx.scale(1 - 0.5 * k, 1 - 0.5 * k)
          ctx.translate(-tu.x, -tu.y)
        }
        drawTurtle(ctx, tu.x, tu.y, TURTLE_SIZE, tu.state === 'net' ? -Math.PI / 2 + 0.2 * Math.sin(this.t * 2) : tu.heading, this.calm ? 0 : this.t, tu.state === 'net', tu.hits)
        ctx.restore()
      }
    }

    for (const f of this.fx) this.drawFx(ctx, f)

    for (const p of this.particles) {
      ctx.globalAlpha = 1 - p.life / p.max
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1

    for (const b of this.bubbles) {
      const x = b.x + Math.sin(b.phase) * 8
      ctx.strokeStyle = '#f4fbfa'
      ctx.fillStyle = 'rgba(244,251,250,0.35)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, b.y, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x - 3, b.y - 3, 2.2, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
    }

    for (const d of this.drops) {
      // a power-up bubble: glossy sphere with a coloured rim, wobbling as it falls
      const st = BONUS_STYLE[d.kind]
      const r = 15
      const x = d.x + (this.calm ? 0 : Math.sin(this.t * 6 + d.x) * 3)
      const bub = ctx.createRadialGradient(x - 5, d.y - 6, 2, x, d.y, r)
      bub.addColorStop(0, 'rgba(255,255,255,0.95)')
      bub.addColorStop(0.5, 'rgba(255,255,255,0.35)')
      bub.addColorStop(1, st.fill)
      ctx.fillStyle = bub
      ctx.beginPath()
      ctx.arc(x, d.y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = st.fill
      ctx.stroke()
      const [icon, ...words] = st.label.split(' ')
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '16px system-ui, sans-serif'
      ctx.fillText(icon, x, d.y + 1)
      // name under the bubble
      ctx.font = '800 11px Inter, system-ui, sans-serif'
      ctx.lineWidth = 3
      ctx.strokeStyle = '#0b2545'
      ctx.strokeText(words.join(' '), x, d.y + r + 9)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(words.join(' '), x, d.y + r + 9)
    }

    // encouragement: under the board and the ball, never hiding them
    this.drawCallouts(ctx)

    if (this.status !== 'idle') {
      const tilt = this.calm ? 0 : Math.max(-0.15, Math.min(0.15, this.board.v / 3000))
      const by = this.boardY()
      if (this.o.drawWorld) {
        // the board's shadow stays on the water when it dashes up
        const lift = by - (this.shoreY() - 22)
        ctx.fillStyle = 'rgba(0,25,40,0.22)'
        ctx.beginPath()
        ctx.ellipse(this.board.x + 6, this.shoreY() - 22 + 8, this.board.w * 0.5 * (1 + lift / 120), 5, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      drawSurfboard(ctx, this.board.x, by, this.board.w, BOARD_H, tilt, this.longUntil > this.t)
      if (this.o.drawWorld) {
        const lean = this.calm ? 0 : Math.max(-0.3, Math.min(0.3, this.board.v / 1600))
        const crouch = Math.max(0, Math.min(1, (this.crouchUntil - this.t) / 0.2))
        ctx.save()
        // stands on the back of the board, leaving the middle free for the ball
        ctx.translate(this.board.x - this.board.w * 0.28, by - BOARD_H * 0.25)
        ctx.scale(0.85, 0.85)
        drawRider(ctx, 0, 0, lean, crouch, this.dashK())
        ctx.restore()
      }
    }
    for (const b of this.balls) {
      if (this.o.drawWorld) {
        // soft shadow on the water under the ball
        ctx.fillStyle = 'rgba(0,25,40,0.22)'
        ctx.beginPath()
        ctx.ellipse(b.x + 5, b.y + 9, BALL_R, BALL_R * 0.45, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      if (b.hydroUntil > this.t) {
        // Hydro-Smash: glowing cyan ball
        const pulse = this.calm ? 1 : 1 + 0.15 * Math.sin(this.t * 30)
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, BALL_R * 3.2 * pulse)
        g.addColorStop(0, 'rgba(160,250,255,0.95)')
        g.addColorStop(0.4, 'rgba(60,220,255,0.55)')
        g.addColorStop(1, 'rgba(60,220,255,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(b.x, b.y, BALL_R * 3.2 * pulse, 0, Math.PI * 2)
        ctx.fill()
      }
      if (this.o.ball === 'ring') drawLifeRing(ctx, b.x, b.y, BALL_R + 2, b.stuck ? [] : b.trail, this.t)
      else drawFoamBall(ctx, b.x, b.y, BALL_R, b.stuck ? [] : b.trail, b.slowUntil > this.t)
    }
    if (this.status === 'washing') {
      drawWash(ctx, W, H, Math.min(1, (this.t - this.washT0) / WASH_S), this.t)
    }
    ctx.restore()
  }

  private drawCallouts(ctx: CanvasRenderingContext2D) {
    const live = this.callouts.filter((c) => this.t - c.t0 < CALLOUT_S)
    const baseY = this.shoreY() * 0.66
    live.forEach((c, i) => {
      const k = (this.t - c.t0) / CALLOUT_S
      const pop = this.calm ? 1 : k < 0.15 ? 0.7 + 2 * k : 1
      ctx.save()
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1
      ctx.translate(this.W / 2, baseY - i * 40 - (this.calm ? 0 : k * 18))
      ctx.scale(pop, pop)
      ctx.font = `800 ${this.W < 420 ? 22 : 28}px "Bricolage Grotesque", Inter, system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      ctx.lineWidth = 6
      ctx.strokeStyle = '#0b2545'
      ctx.strokeText(c.text, 0, 0)
      ctx.fillStyle = c.prio >= 2 ? '#ffc857' : '#ffffff'
      ctx.fillText(c.text, 0, 0)
      ctx.restore()
    })
  }

  private drawFx(ctx: CanvasRenderingContext2D, f: Fx) {
    const k = (this.t - f.t0) / f.dur // 0 → 1
    switch (f.kind) {
      case 'ripple': {
        ctx.strokeStyle = `rgba(158,232,218,${0.85 * (1 - k)})`
        ctx.lineWidth = 3
        for (const r of [10 + 50 * k, 4 + 30 * k]) {
          ctx.beginPath()
          ctx.ellipse(f.x, f.y, r * 1.4, r * 0.7, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
        break
      }
      case 'tint': {
        // Couleur de l'eau: murky stain, fades out over 2 s (no flashing)
        const a = 0.55 * Math.min(1, (1 - k) * 2)
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 110)
        g.addColorStop(0, `rgba(122,96,30,${a})`)
        g.addColorStop(1, 'rgba(122,96,30,0)')
        ctx.fillStyle = g
        ctx.fillRect(f.x - 110, f.y - 110, 220, 220)
        break
      }
      case 'smell': {
        ctx.strokeStyle = `rgba(170,200,70,${0.9 * (1 - k)})`
        ctx.lineWidth = 3
        for (const dx of [-14, 0, 14]) {
          ctx.beginPath()
          for (let i = 0; i <= 20; i++) {
            const yy = f.y - i * 4 - k * 40
            const xx = f.x + dx + Math.sin(i * 0.7 + this.t * 8) * 5
            if (i) ctx.lineTo(xx, yy)
            else ctx.moveTo(xx, yy)
          }
          ctx.stroke()
        }
        break
      }
      case 'label': {
        ctx.globalAlpha = Math.min(1, (1 - k) * 2)
        ctx.font = '700 12px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const text = f.text ?? ''
        const w = ctx.measureText(text).width + 14
        const x = Math.max(w / 2 + 4, Math.min(this.W - w / 2 - 4, f.x))
        const y = f.y - 18 - k * 14
        ctx.fillStyle = 'rgba(255,255,255,0.95)'
        ctx.beginPath()
        ctx.roundRect(x - w / 2, y - 10, w, 20, 8)
        ctx.fill()
        ctx.fillStyle = '#0b2545'
        ctx.fillText(text, x, y + 1)
        ctx.globalAlpha = 1
        break
      }
    }
  }
}
