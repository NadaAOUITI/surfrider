// Breakout engine for "Nettoie le spot" (and the Mode Tempête overlay).
// Plain TypeScript, one <canvas>, delta-time movement. Sizes are CSS pixels.

import type { PollutionType } from '../db/types'
import type { Sfx } from './audio'
import { drawBrick, TYPE_STYLE, waterGradient } from './draw'
import type { Brick } from './level'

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
}

export type Status = 'idle' | 'ready' | 'playing' | 'paused' | 'won' | 'lost'

export interface Hud {
  score: number
  lives: number
  broken: number
  total: number
  combo: number
  status: Status
}

interface Ball {
  x: number
  y: number
  dx: number
  dy: number
  stuck: boolean
  stuckOffset: number
  slowUntil: number
}

type DropKind = 'wax' | 'swell' | 'buoy'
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

export interface EngineOptions {
  bricks: GBrick[]
  /** Draw the bricks and the water background (false in Mode Tempête: the page is the wall). */
  drawWorld: boolean
  /** Ceiling (below the HUD). */
  top: number
  reducedMotion: boolean
  tide: boolean
  sfx: Sfx
  onHud: (hud: Hud) => void
  onBreak?: (b: GBrick) => void
}

const BALL_R = 7
const BOARD_H = 14
const LIVES = 3
const MAX_LIVES = 5
const BONUS_CHANCE = 0.12
const WAX_S = 10
const SLOW_S = 3
const KEY_SPEED = 900 // px/s
const MAX_ANGLE = (65 * Math.PI) / 180

const BONUS_STYLE: Record<DropKind, { label: string; fill: string; text: string }> = {
  wax: { label: 'Wax', fill: '#ffc857', text: '#0b2545' },
  swell: { label: 'Houle', fill: '#13c4a3', text: '#0b2545' },
  buoy: { label: 'Bouée', fill: '#ff6b4a', text: '#0b2545' },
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
  bricks: GBrick[]
  tide: boolean
  private o: EngineOptions
  private balls: Ball[] = []
  private board = { x: 0, w: 100, targetW: 100, target: 0 }
  private waxUntil = 0
  private keys = { left: false, right: false }
  private drops: Drop[] = []
  private bubbles: Bubble[] = []
  private particles: Particle[] = []
  private fx: Fx[] = []
  private shakeUntil = 0

  constructor(o: EngineOptions) {
    this.o = o
    this.bricks = o.bricks
    this.tide = o.tide
  }

  get total() {
    return this.bricks.length
  }
  get cleaned() {
    return this.total ? this.broken / this.total : 0
  }

  // --- Setup ---------------------------------------------------------------------------

  resize(W: number, H: number, rects?: Map<number, { x: number; y: number; w: number; h: number }>) {
    const sx = this.W ? W / this.W : 1
    for (const b of this.balls) b.x *= sx
    this.board.x = this.board.x ? this.board.x * sx : W / 2
    this.board.target = this.board.x
    this.W = W
    this.H = H
    const base = Math.max(72, Math.min(150, W * 0.2))
    this.board.targetW = this.waxUntil > this.t ? base * 1.6 : base
    if (!this.board.w || this.board.w === 100) this.board.w = this.board.targetW
    if (rects) for (const b of this.bricks) Object.assign(b, rects.get(b.id) ?? {})
  }

  private baseBoardW() {
    return Math.max(72, Math.min(150, this.W * 0.2))
  }

  /** Start (or restart after "Jouer"): ball on the board, waiting for launch. */
  start() {
    this.status = 'ready'
    this.balls = [this.newStuckBall()]
    this.emit()
  }

  private newStuckBall(): Ball {
    return { x: this.board.x, y: 0, dx: 0, dy: -1, stuck: true, stuckOffset: 0, slowUntil: 0 }
  }

  launch() {
    this.o.sfx.unlock()
    if (this.status === 'paused' || this.status === 'idle' || this.status === 'won' || this.status === 'lost') return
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
      this.emit()
    }
  }

  setPaused(p: boolean) {
    if (p && (this.status === 'playing' || this.status === 'ready')) {
      this.pausedFrom = this.status
      this.status = 'paused'
      this.emit()
    } else if (!p && this.status === 'paused') {
      this.status = this.pausedFrom
      this.emit()
    }
  }
  private pausedFrom: Status = 'playing'

  // --- Controls --------------------------------------------------------------------------

  pointerTo(x: number) {
    this.board.target = x
  }
  key(dir: 'left' | 'right', down: boolean) {
    this.keys[dir] = down
  }

  // --- Loop ------------------------------------------------------------------------------

  boardY() {
    const pad = Math.max(44, this.H * 0.08)
    const bob = this.tide && !this.o.reducedMotion ? 6 * Math.sin((2 * Math.PI * this.t) / 4) : 0
    return this.H - pad + bob
  }

  speed() {
    const base = Math.max(280, Math.min(520, Math.min(this.W, this.H) * 0.75))
    return base * (1 + 0.4 * this.cleaned)
  }

  update(dtRaw: number) {
    const dt = Math.min(dtRaw, 1 / 30)
    if (this.status === 'paused') return
    this.t += dt
    this.updateEffects(dt)
    if (this.status !== 'playing' && this.status !== 'ready') return

    // board
    const kd = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0)
    if (kd) this.board.target = this.board.x + kd * KEY_SPEED * dt
    this.board.targetW = this.waxUntil > this.t ? this.baseBoardW() * 1.6 : this.baseBoardW()
    this.board.w += (this.board.targetW - this.board.w) * Math.min(1, dt * 8)
    const half = this.board.w / 2
    this.board.target = Math.max(half, Math.min(this.W - half, this.board.target))
    this.board.x += (this.board.target - this.board.x) * Math.min(1, dt * 25)
    const by = this.boardY()

    // balls
    for (const ball of this.balls) {
      if (ball.stuck) {
        ball.x = this.board.x + ball.stuckOffset
        ball.y = by - BOARD_H / 2 - BALL_R - 1
        continue
      }
      const s = this.speed() * (ball.slowUntil > this.t ? 0.55 : 1)
      const dist = s * dt
      const steps = Math.max(1, Math.ceil(dist / (BALL_R * 0.6)))
      for (let i = 0; i < steps; i++) {
        ball.x += (ball.dx * dist) / steps
        ball.y += (ball.dy * dist) / steps
        this.collideWalls(ball)
        this.collideBoard(ball, by)
        if (this.collideBricks(ball)) break
      }
    }

    // lost balls
    const before = this.balls.length
    this.balls = this.balls.filter((b) => b.y - BALL_R < this.H + 10)
    if (before && !this.balls.length) this.loseLife()

    // falling bubbles and bonuses
    for (const b of this.bubbles) {
      b.y += 70 * dt
      b.phase += dt * 3
    }
    this.bubbles = this.bubbles.filter((b) => {
      if (this.caught(b.x, b.y, 8, by)) {
        this.addScore(25)
        this.o.sfx.bonus()
        this.label(b.x, by - 30, '+25 mousse attrapée')
        return false
      }
      return b.y < this.H + 20
    })
    for (const d of this.drops) d.y += 150 * dt
    this.drops = this.drops.filter((d) => {
      if (this.caught(d.x, d.y, 12, by)) {
        this.applyBonus(d)
        return false
      }
      return d.y < this.H + 20
    })
  }

  private caught(x: number, y: number, r: number, by: number) {
    return y + r >= by - BOARD_H / 2 && y - r <= by + BOARD_H / 2 && Math.abs(x - this.board.x) <= this.board.w / 2 + r
  }

  private collideWalls(b: Ball) {
    if (b.x < BALL_R) {
      b.x = BALL_R
      b.dx = Math.abs(b.dx)
    } else if (b.x > this.W - BALL_R) {
      b.x = this.W - BALL_R
      b.dx = -Math.abs(b.dx)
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
    this.emit()
  }

  private collideBricks(ball: Ball): boolean {
    for (const br of this.bricks) {
      if (!br.alive) continue
      const cx = Math.max(br.x, Math.min(ball.x, br.x + br.w))
      const cy = Math.max(br.y, Math.min(ball.y, br.y + br.h))
      const ex = ball.x - cx
      const ey = ball.y - cy
      if (ex * ex + ey * ey > BALL_R * BALL_R) continue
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
      this.hitBrick(br, ball)
      return true
    }
    return false
  }

  private hitBrick(br: GBrick, ball: Ball) {
    br.hits -= 1
    this.combo += 1
    const cx = br.x + br.w / 2
    const cy = br.y + br.h / 2
    const color = br.type ? TYPE_STYLE[br.type].fill : '#ffffff'
    this.burst(cx, cy, color, br.hits > 0 ? 4 : 10)
    // Film huileux: slows the ball (it turns dark) for 3 s, on every touch.
    if (br.type === 'film_huileux') ball.slowUntil = this.t + SLOW_S
    if (br.hits > 0) {
      this.addScore(5)
      this.o.sfx.hit()
      this.emit()
      return
    }
    br.alive = false
    this.broken += 1
    this.addScore(10 * br.maxHits * this.multiplier())
    this.o.sfx.pop(this.combo)
    this.fx.push({ kind: 'ripple', x: cx, y: cy, t0: this.t, dur: 0.7 })
    if (br.label) this.label(cx, cy, br.label)
    if (br.maxHits > 1 && !this.o.reducedMotion) this.shakeUntil = this.t + 0.18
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
      const kinds: DropKind[] = ['wax', 'swell', 'buoy']
      this.drops.push({ kind: kinds[Math.floor(Math.random() * 3)], x: cx, y: cy })
    }
    this.o.onBreak?.(br)
    if (this.broken === this.total) {
      this.status = 'won'
      this.balls = []
      this.o.sfx.chime()
    }
    this.emit()
  }

  /** ×1, ×2 … ×8: consecutive bricks without touching the board. */
  multiplier() {
    return Math.min(8, Math.max(1, this.combo))
  }

  private addScore(n: number) {
    this.score += n
  }

  private applyBonus(d: Drop) {
    this.o.sfx.bonus()
    const by = this.boardY()
    if (d.kind === 'wax') {
      this.waxUntil = this.t + WAX_S
      this.label(this.board.x, by - 30, 'Wax : planche plus large !')
    } else if (d.kind === 'swell') {
      const src = this.balls.find((b) => !b.stuck) ?? this.balls[0]
      if (src) {
        const a = Math.atan2(src.dx, -src.dy) + 0.5
        this.balls.push({ ...src, stuck: false, dx: Math.sin(a), dy: -Math.abs(Math.cos(a)) })
      }
      this.label(this.board.x, by - 30, 'Houle : une balle de plus !')
    } else {
      this.lives = Math.min(MAX_LIVES, this.lives + 1)
      this.label(this.board.x, by - 30, 'Bouée : une vie en plus !')
    }
    this.emit()
  }

  private loseLife() {
    this.lives -= 1
    this.combo = 0
    this.drops = []
    this.waxUntil = 0
    if (this.lives <= 0) {
      this.status = 'lost'
      this.o.sfx.gameOver()
    } else {
      this.o.sfx.lifeLost()
      this.status = 'ready'
      this.balls = [this.newStuckBall()]
    }
    this.emit()
  }

  private label(x: number, y: number, text: string) {
    this.fx.push({ kind: 'label', x, y, t0: this.t, dur: 1.4, text })
  }

  private burst(x: number, y: number, color: string, n: number) {
    const count = this.o.reducedMotion ? Math.ceil(n / 3) : n
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = 60 + Math.random() * 160
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40,
        life: 0,
        max: 0.5 + Math.random() * 0.4,
        color: Math.random() < 0.4 ? '#f4fbfa' : color,
        size: 2 + Math.random() * 3,
      })
    }
  }

  private updateEffects(dt: number) {
    for (const p of this.particles) {
      p.life += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += 300 * dt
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
      combo: this.combo,
      status: this.status,
    })
  }

  // --- Drawing ---------------------------------------------------------------------------

  draw(ctx: CanvasRenderingContext2D) {
    const { W, H } = this
    ctx.save()
    if (this.o.drawWorld) {
      ctx.fillStyle = waterGradient(ctx, H, this.cleaned)
      ctx.fillRect(0, 0, W, H)
    } else {
      ctx.clearRect(0, 0, W, H)
    }
    if (this.shakeUntil > this.t) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6)

    if (this.o.drawWorld) {
      for (const b of this.bricks) if (b.alive && b.data) drawBrick(ctx, b.data, b, b.hits)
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
      ctx.arc(x, b.y, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(x - 2.5, b.y - 2.5, 2, 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
    }

    for (const d of this.drops) {
      const st = BONUS_STYLE[d.kind]
      ctx.font = '800 12px Inter, system-ui, sans-serif'
      const w = ctx.measureText(st.label).width + 18
      ctx.beginPath()
      ctx.roundRect(d.x - w / 2, d.y - 11, w, 22, 11)
      ctx.fillStyle = st.fill
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = '#0b2545'
      ctx.stroke()
      ctx.fillStyle = st.text
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(st.label, d.x, d.y + 1)
    }

    if (this.status !== 'idle') this.drawBoard(ctx)

    for (const b of this.balls) {
      const slow = b.slowUntil > this.t
      ctx.beginPath()
      ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2)
      ctx.fillStyle = slow ? '#2d2a3e' : '#ffffff'
      ctx.fill()
      ctx.lineWidth = 2.5
      ctx.strokeStyle = slow ? '#ffc857' : '#13c4a3'
      ctx.stroke()
      if (!slow) {
        ctx.beginPath()
        ctx.arc(b.x - 2, b.y - 2, 2, 0, Math.PI * 2)
        ctx.fillStyle = '#d4f4ec'
        ctx.fill()
      }
    }
    ctx.restore()
  }

  /** Surfboard: pointed nose on the right, rounded tail, stringer and fin. */
  private drawBoard(ctx: CanvasRenderingContext2D) {
    const y = this.boardY()
    const w = this.board.w
    const h = BOARD_H
    const x0 = this.board.x - w / 2
    const x1 = this.board.x + w / 2
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(x0 + h * 0.6, y - h / 2)
    ctx.lineTo(x1 - w * 0.22, y - h / 2)
    ctx.quadraticCurveTo(x1 - w * 0.05, y - h / 2, x1, y)
    ctx.quadraticCurveTo(x1 - w * 0.05, y + h / 2, x1 - w * 0.22, y + h / 2)
    ctx.lineTo(x0 + h * 0.6, y + h / 2)
    ctx.quadraticCurveTo(x0, y + h / 2, x0, y)
    ctx.quadraticCurveTo(x0, y - h / 2, x0 + h * 0.6, y - h / 2)
    ctx.closePath()
    ctx.fillStyle = this.waxUntil > this.t ? '#ffc857' : '#ff6b4a'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#0b2545'
    ctx.stroke()
    // stringer
    ctx.beginPath()
    ctx.moveTo(x0 + h * 0.6, y)
    ctx.lineTo(x1 - w * 0.08, y)
    ctx.strokeStyle = '#f4fbfa'
    ctx.lineWidth = 2
    ctx.stroke()
    // fin
    ctx.beginPath()
    ctx.moveTo(x0 + w * 0.12, y + h / 2)
    ctx.lineTo(x0 + w * 0.18, y + h / 2 + 7)
    ctx.lineTo(x0 + w * 0.24, y + h / 2)
    ctx.fillStyle = '#0b2545'
    ctx.fill()
    ctx.restore()
  }

  private drawFx(ctx: CanvasRenderingContext2D, f: Fx) {
    const k = (this.t - f.t0) / f.dur // 0 → 1
    switch (f.kind) {
      case 'ripple': {
        ctx.strokeStyle = `rgba(19,196,163,${0.8 * (1 - k)})`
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
        ctx.strokeStyle = `rgba(190,160,240,${0.9 * (1 - k)})`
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
        ctx.font = '700 13px Inter, system-ui, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const text = f.text ?? ''
        const w = ctx.measureText(text).width + 14
        const x = Math.max(w / 2 + 4, Math.min(this.W - w / 2 - 4, f.x))
        const y = f.y - 18 - k * 16
        ctx.fillStyle = 'rgba(255,255,255,0.95)'
        ctx.beginPath()
        ctx.roundRect(x - w / 2, y - 11, w, 22, 8)
        ctx.fill()
        ctx.fillStyle = '#0b2545'
        ctx.fillText(text, x, y + 1)
        ctx.globalAlpha = 1
        break
      }
    }
  }
}
