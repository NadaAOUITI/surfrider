// Canvas drawing for "Nettoie le spot": the ocean and the beach, the pollution
// floating on the water, the surfboard and the drop of foam.
// Everything is drawn in code (no image assets).

import type { PollutionType } from '../db/types'
import type { Brick } from './level'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface WallGeometry {
  top: number
  pad: number
  gap: number
  brickW: number
  brickH: number
}

/** Room left above the wall for the HUD. */
export const HUD_H = 56

/** Bricks fill the width; the wall never takes more than ~half the height (landscape phones). */
export function wallGeometry(width: number, cols: number, height = Infinity, rows = 1): WallGeometry {
  const pad = width < 500 ? 8 : 16
  const gap = width < 500 ? 5 : 8
  const top = HUD_H + 14
  const brickW = (width - 2 * pad - gap * (cols - 1)) / cols
  const fitH = (height * 0.48 - top) / Math.max(1, rows) - gap
  const brickH = Math.max(14, Math.min(36, brickW * 0.55, fitH))
  return { top, pad, gap, brickW, brickH }
}

export function brickRect(b: Pick<Brick, 'col' | 'row'>, g: WallGeometry): Rect {
  return { x: g.pad + b.col * (g.brickW + g.gap), y: g.top + b.row * (g.brickH + g.gap), w: g.brickW, h: g.brickH }
}

/** Main colour per type (particles, legend). */
export const TYPE_STYLE: Record<PollutionType, { fill: string }> = {
  dechets: { fill: '#7cc4f0' },
  film_huileux: { fill: '#2d2a3e' },
  mousse: { fill: '#f4fbfa' },
  couleur_eau: { fill: '#8a6d1d' },
  odeur: { fill: '#9bbf3a' },
  animaux_morts: { fill: '#8a94a3' },
}

// --- Ocean and beach -------------------------------------------------------------------

const mix = (a: number[], b: number[], k: number, alpha = 1) =>
  `rgba(${a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(',')},${alpha})`

/** Wave line used for swells and the shore. */
function wavePath(ctx: CanvasRenderingContext2D, W: number, y: number, amp: number, len: number, phase: number) {
  ctx.moveTo(0, y + Math.sin(phase) * amp)
  for (let x = 8; x <= W + 8; x += 8) ctx.lineTo(x, y + Math.sin((x / len) * Math.PI * 2 + phase) * amp)
}

/**
 * Top-down view of the spot, built in layers: deep Atlantic blue far out →
 * turquoise shallows → sandy beach. Translucent swells roll toward the shore,
 * sunlight caustics shimmer, and foam laps up and down on the sand.
 * The water is murky while polluted and clears up as the player cleans.
 * Returns the y of the waterline (the board rides just above it).
 */
export function drawOcean(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  clean: number,
  shoreY: number,
  calm: boolean,
  /** 0 → 1 while the surfer's wave passes: the fish swim away. */
  flee = 0,
): number {
  const tt = calm ? 0 : t
  // ease so the change is visible from the first pieces cleaned
  const c = Math.min(1, Math.max(0, clean)) ** 0.8

  // 1. depth: murky brownish-olive when polluted → crystal-clear turquoise when clean
  const g = ctx.createLinearGradient(0, 0, 0, shoreY)
  g.addColorStop(0, mix([52, 54, 38], [0, 92, 138], c))
  g.addColorStop(0.45, mix([74, 74, 46], [0, 136, 168], c))
  g.addColorStop(0.8, mix([98, 94, 58], [22, 184, 188], c))
  g.addColorStop(1, mix([118, 110, 70], [84, 224, 210], c))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  // sea life, deep under the surface: appears once the wave is 75 % clean
  const life = Math.min(1, Math.max(0, (clean - 0.75) / 0.25)) * 0.45
  if (life > 0.01) drawSeaLife(ctx, W, shoreY, tt, life, flee)
  clean = c
  // darker patches (rocks / deep holes), soft
  for (const [px, py, r] of [
    [0.18, 0.3, 0.32],
    [0.82, 0.55, 0.28],
  ]) {
    const rg = ctx.createRadialGradient(px * W, py * shoreY, 0, px * W, py * shoreY, r * W)
    rg.addColorStop(0, 'rgba(0,20,40,0.18)')
    rg.addColorStop(1, 'rgba(0,20,40,0)')
    ctx.fillStyle = rg
    ctx.fillRect(0, 0, W, shoreY)
  }

  // 2. sunlight caustics: a moving net of thin bright lines (two crossing layers)
  ctx.lineCap = 'round'
  for (let layer = 0; layer < 2; layer++) {
    const dir = layer ? -1 : 1
    ctx.strokeStyle = `rgba(255,255,255,${0.035 + 0.045 * clean})`
    ctx.lineWidth = 1.2
    for (let i = 0; i < 9; i++) {
      const y0 = ((i / 9 + tt * 0.01 * dir + layer * 0.05) % 1) * shoreY * 0.95
      ctx.beginPath()
      for (let x = 0; x <= W + 10; x += 10) {
        const y = y0 + Math.sin(x / (38 + layer * 14) + tt * 1.1 * dir + i) * 6 + Math.sin(x / 17 + i * 2 + tt * 0.7) * 2.5
        if (x) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.stroke()
    }
  }
  // glints of sun on the surface
  if (clean > 0.15) {
    for (let i = 0; i < 18; i++) {
      const a = Math.sin(tt * 2.3 + i * 1.7)
      if (a < 0.6) continue
      const x = (i * 131.7 + tt * 6) % W
      const y = (i * 59.1) % Math.max(1, shoreY - 40)
      ctx.strokeStyle = `rgba(255,255,255,${(a - 0.6) * 2 * clean})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x - 5, y)
      ctx.lineTo(x + 5, y)
      ctx.stroke()
    }
  }

  // 3. swells: translucent bands with a lit face, a dark trough and foam near the shore
  const spacing = Math.max(80, shoreY / 5.5)
  const offset = (tt * 20) % spacing
  for (let y = -spacing + offset; y < shoreY - 6; y += spacing) {
    const k = Math.max(0, Math.min(1, y / shoreY)) // 0 far → 1 near shore
    const amp = 4 + 6 * k
    const phase = tt * 0.7 + y * 0.015
    const len = 170 - 40 * k
    // trough (shadow behind the crest)
    ctx.fillStyle = `rgba(0,25,45,${0.05 + 0.08 * k})`
    ctx.beginPath()
    wavePath(ctx, W, y - 18 - 6 * k, amp, len, phase)
    ctx.lineTo(W, y)
    ctx.lineTo(0, y)
    ctx.closePath()
    ctx.fill()
    // lit face of the swell
    const face = ctx.createLinearGradient(0, y - 4, 0, y + 16 + 8 * k)
    face.addColorStop(0, `rgba(190,245,235,${0.1 + 0.22 * k})`)
    face.addColorStop(1, 'rgba(190,245,235,0)')
    ctx.fillStyle = face
    ctx.beginPath()
    wavePath(ctx, W, y, amp, len, phase)
    ctx.lineTo(W, y + 22 + 8 * k)
    ctx.lineTo(0, y + 22 + 8 * k)
    ctx.closePath()
    ctx.fill()
    // crest line, breaking into foam as it gets close to the beach
    ctx.strokeStyle = `rgba(255,255,255,${0.12 + 0.5 * k * k})`
    ctx.lineWidth = 1.5 + 2.5 * k
    if (k > 0.55) ctx.setLineDash([10 + 20 * k, 6])
    ctx.beginPath()
    wavePath(ctx, W, y, amp, len, phase)
    ctx.stroke()
    ctx.setLineDash([])
  }

  // 4. beach: wet sand at the edge, dry sand further up
  const swash = calm ? 0 : Math.sin((tt * Math.PI * 2) / 5) * 8
  const line = shoreY + swash
  const sand = ctx.createLinearGradient(0, shoreY - 10, 0, H)
  // dull, ashy sand when polluted → warm golden sand when clean
  sand.addColorStop(0, mix([120, 114, 98], [201, 160, 96], clean)) // wet sand
  sand.addColorStop(0.3, mix([150, 144, 128], [236, 200, 128], clean))
  sand.addColorStop(1, mix([172, 166, 150], [248, 226, 170], clean))
  ctx.fillStyle = sand
  ctx.fillRect(0, shoreY - 10, W, H - shoreY + 10)
  ctx.fillStyle = 'rgba(150,110,55,0.28)'
  for (let i = 0; i < 50; i++) {
    const x = (i * 97.3) % W
    const y = shoreY + 16 + ((i * 53.7) % Math.max(1, H - shoreY - 18))
    ctx.fillRect(x, y, 2, 2)
  }
  // wet mark left by the last wash (slightly above the waterline)
  ctx.fillStyle = 'rgba(120,90,45,0.18)'
  ctx.beginPath()
  ctx.moveTo(0, shoreY - 12)
  wavePath(ctx, W, shoreY + 10, 3, 140, 1.3)
  ctx.lineTo(W, shoreY - 12)
  ctx.closePath()
  ctx.fill()

  // 5. shallow water sliding up the sand, translucent so the sand shows through
  const shallow = ctx.createLinearGradient(0, shoreY - 40, 0, line + 6)
  shallow.addColorStop(0, mix([118, 110, 70], [84, 224, 210], clean, 1))
  shallow.addColorStop(1, mix([140, 130, 96], [150, 238, 222], clean, 0.55))
  ctx.fillStyle = shallow
  ctx.beginPath()
  ctx.moveTo(0, shoreY - 40)
  wavePath(ctx, W, line, 5, 120, tt * 1.6)
  ctx.lineTo(W, shoreY - 40)
  ctx.closePath()
  ctx.fill()

  // 6. lacy foam on the edge: a bright line + bubbles + a second fading line behind
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'
  ctx.lineWidth = 3
  ctx.beginPath()
  wavePath(ctx, W, line, 5, 120, tt * 1.6)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  for (let x = 4; x < W; x += 9) {
    const yy = line + Math.sin((x / 120) * Math.PI * 2 + tt * 1.6) * 5
    const r = 1.2 + 1.6 * Math.abs(Math.sin(x * 0.37 + tt * 0.9))
    ctx.beginPath()
    ctx.arc(x, yy - 3 - (x % 5), r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 2
  ctx.beginPath()
  wavePath(ctx, W, line - 9, 3, 70, tt * 2.1 + 1)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'
  ctx.beginPath()
  wavePath(ctx, W, line - 20, 3, 90, tt * 1.4 + 2)
  ctx.stroke()
  return line
}

const FISH = [
  { y: 0.34, speed: 34, size: 11, body: '#ffb347', fin: '#ff6b4a', dir: 1, off: 0 },
  { y: 0.46, speed: 26, size: 9, body: '#ffe066', fin: '#f4a300', dir: -1, off: 120 },
  { y: 0.52, speed: 40, size: 8, body: '#7ad7f0', fin: '#2a8fbd', dir: 1, off: 260 },
  { y: 0.6, speed: 30, size: 12, body: '#ff8fab', fin: '#d6336c', dir: -1, off: 60 },
  { y: 0.68, speed: 22, size: 8, body: '#b8f2a0', fin: '#4caf50', dir: 1, off: 330 },
  { y: 0.4, speed: 28, size: 7, body: '#ffffff', fin: '#ffc857', dir: 1, off: 190 },
]

/**
 * Seabed seen through the water: seaweed swaying along the bottom of the
 * water and small fish swimming. Soft and faded (alpha ≤ 0.45) so it reads
 * as deep under the surface and never competes with the ball or the board.
 */
function drawSeaLife(ctx: CanvasRenderingContext2D, W: number, shoreY: number, t: number, alpha: number, flee: number) {
  ctx.save()
  // seaweed (algues), rooted just above the shallows
  ctx.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    const x = ((i + 0.5) / 6) * W + Math.sin(i * 7.3) * 18
    const base = shoreY - 26 - (i % 2) * 14
    const h = 60 + (i % 3) * 26
    const sway = Math.sin(t * 1.2 + i) * 12
    ctx.globalAlpha = alpha * (1 - flee * 0.5)
    ctx.strokeStyle = i % 2 ? '#2f9e5b' : '#56c26b'
    for (const [dx, k] of [
      [0, 1],
      [7, 0.75],
      [-6, 0.6],
    ]) {
      ctx.lineWidth = 5 * k
      ctx.beginPath()
      ctx.moveTo(x + dx, base)
      ctx.bezierCurveTo(x + dx - 10, base - h * k * 0.4, x + dx + sway + 10, base - h * k * 0.7, x + dx + sway * 1.4, base - h * k)
      ctx.stroke()
    }
  }
  // fish (poissons): swim across, dart off-screen when the surfer's wave comes
  for (const f of FISH) {
    const span = W + 80
    let x = ((f.off + t * f.speed) % span) - 40
    if (f.dir < 0) x = W - x
    x += f.dir * flee * flee * W * 1.6
    const y = f.y * shoreY + Math.sin(t * 2 + f.off) * 6
    ctx.globalAlpha = alpha
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(f.dir, 1)
    const s = f.size
    const wag = Math.sin(t * 9 + f.off) * 0.35
    // tail
    ctx.fillStyle = f.fin
    ctx.beginPath()
    ctx.moveTo(-s * 0.8, 0)
    ctx.lineTo(-s * 1.6, -s * 0.6 + wag * s)
    ctx.lineTo(-s * 1.6, s * 0.6 + wag * s)
    ctx.closePath()
    ctx.fill()
    // body
    ctx.fillStyle = f.body
    ctx.beginPath()
    ctx.ellipse(0, 0, s, s * 0.55, 0, 0, Math.PI * 2)
    ctx.fill()
    // eye
    ctx.fillStyle = '#0b2545'
    ctx.beginPath()
    ctx.arc(s * 0.5, -s * 0.12, s * 0.12, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

// --- Wave-wash transition ----------------------------------------------------------------

/**
 * Between two waves: a big foaming turquoise wave washes across the screen
 * from left to right with a smiling surfer riding its crest. k: 0 → 1.
 */
export function drawWash(ctx: CanvasRenderingContext2D, W: number, H: number, k: number, t: number) {
  const front = -0.25 * W + k * 1.55 * W // x of the breaking front
  const tail = front - W * 1.1
  ctx.save()
  // body of the wave: deep turquoise behind, light near the front, fading out at the tail
  const body = ctx.createLinearGradient(tail, 0, front, 0)
  body.addColorStop(0, 'rgba(20,150,160,0)')
  body.addColorStop(0.35, 'rgba(20,150,160,0.75)')
  body.addColorStop(0.85, 'rgba(60,205,195,0.92)')
  body.addColorStop(1, 'rgba(170,245,235,0.95)')
  ctx.fillStyle = body
  ctx.beginPath()
  ctx.moveTo(tail, 0)
  for (let y = 0; y <= H; y += 12) ctx.lineTo(front + Math.sin(y / 40 + t * 6) * 10 + Math.sin(y / 13) * 4, y)
  ctx.lineTo(tail, H)
  ctx.closePath()
  ctx.fill()
  // foam streaks inside the wave
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 3
  for (let i = 0; i < 8; i++) {
    const y = ((i + 0.5) / 8) * H
    ctx.beginPath()
    ctx.moveTo(front - 40 - i * 13, y)
    ctx.bezierCurveTo(front - 140, y + 18, front - 230, y - 18, front - 330 - (i % 3) * 30, y)
    ctx.stroke()
  }
  // thick white foam on the front edge
  ctx.fillStyle = 'rgba(255,255,255,0.95)'
  for (let y = -10; y <= H + 10; y += 9) {
    const x = front + Math.sin(y / 40 + t * 6) * 10 + Math.sin(y / 13) * 4
    const r = 7 + 6 * Math.abs(Math.sin(y * 0.21 + t * 4))
    ctx.beginPath()
    ctx.arc(x - 4, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // spray droplets flying ahead of the front
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  for (let i = 0; i < 26; i++) {
    const life = (t * 1.6 + i * 0.137) % 1
    const y = (i * 0.618 * H) % H
    const x = front + 8 + life * 60
    ctx.globalAlpha = 1 - life
    ctx.beginPath()
    ctx.arc(x, y - life * 22, 2 + (i % 3), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  // the surfer rides just behind the crest, mid-screen
  const s = Math.max(46, Math.min(84, Math.min(W, H) * 0.16))
  drawSurfer(ctx, front - s * 0.55, H * 0.42 + Math.sin(t * 5) * 8, s, Math.sin(t * 3) * 0.08)
  ctx.restore()
}

/** A smiling surfer crouched on a board, facing right. s = board length. */
export function drawSurfer(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, tilt: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-0.12 + tilt)
  const u = s / 80 // unit
  // board
  ctx.fillStyle = '#ff6b4a'
  ctx.strokeStyle = '#0b2545'
  ctx.lineWidth = 2.5 * u
  ctx.beginPath()
  ctx.ellipse(0, 0, s / 2, 7 * u, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#fff4e0'
  ctx.lineWidth = 2 * u
  ctx.beginPath()
  ctx.moveTo(-s / 2 + 8 * u, 0)
  ctx.lineTo(s / 2 - 6 * u, 0)
  ctx.stroke()
  // legs (crouched), wetsuit
  ctx.strokeStyle = '#0b2545'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 7 * u
  ctx.beginPath()
  ctx.moveTo(-14 * u, -4 * u)
  ctx.lineTo(-8 * u, -20 * u)
  ctx.lineTo(-2 * u, -30 * u)
  ctx.moveTo(14 * u, -4 * u)
  ctx.lineTo(6 * u, -18 * u)
  ctx.lineTo(-2 * u, -30 * u)
  ctx.stroke()
  // torso leaning forward
  ctx.lineWidth = 10 * u
  ctx.beginPath()
  ctx.moveTo(-2 * u, -30 * u)
  ctx.lineTo(8 * u, -46 * u)
  ctx.stroke()
  // arms out for balance (skin)
  ctx.strokeStyle = '#e0a47a'
  ctx.lineWidth = 5 * u
  ctx.beginPath()
  ctx.moveTo(4 * u, -42 * u)
  ctx.lineTo(-14 * u, -50 * u)
  ctx.lineTo(-26 * u, -46 * u)
  ctx.moveTo(8 * u, -42 * u)
  ctx.lineTo(24 * u, -40 * u)
  ctx.lineTo(34 * u, -46 * u)
  ctx.stroke()
  // head
  const hx = 12 * u
  const hy = -56 * u
  ctx.fillStyle = '#e0a47a'
  ctx.beginPath()
  ctx.arc(hx, hy, 8 * u, 0, Math.PI * 2)
  ctx.fill()
  // hair
  ctx.fillStyle = '#ffc857'
  ctx.beginPath()
  ctx.arc(hx - 1 * u, hy - 2 * u, 8.5 * u, Math.PI * 0.95, Math.PI * 2.05)
  ctx.fill()
  // eye + big smile
  ctx.fillStyle = '#0b2545'
  ctx.beginPath()
  ctx.arc(hx + 4 * u, hy - 1 * u, 1.3 * u, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#0b2545'
  ctx.lineWidth = 1.6 * u
  ctx.beginPath()
  ctx.arc(hx + 3 * u, hy + 1.5 * u, 3.8 * u, 0.15 * Math.PI, 0.85 * Math.PI)
  ctx.stroke()
  ctx.restore()
}


// --- Pollution sprites -----------------------------------------------------------------

/** Pseudo-random but stable per brick. */
const rnd = (id: number, k: number) => {
  const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453
  return x - Math.floor(x)
}

function blob(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, id: number, bumps = 7) {
  ctx.beginPath()
  for (let i = 0; i <= 32; i++) {
    const a = (i / 32) * Math.PI * 2
    const wob = 1 + 0.13 * Math.sin(a * bumps + id) + 0.07 * Math.sin(a * 3 + id * 2)
    const x = cx + Math.cos(a) * rx * wob
    const y = cy + Math.sin(a) * ry * wob
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  }
  ctx.closePath()
}

const BOTTLE_COLORS = [
  { body: 'rgba(170,215,245,0.92)', cap: '#1f5c99', label: '#ff6b4a' },
  { body: 'rgba(150,215,170,0.9)', cap: '#0b6b5a', label: '#ffc857' },
  { body: 'rgba(230,240,250,0.92)', cap: '#d7263d', label: '#134074' },
]

function drawBottle(ctx: CanvasRenderingContext2D, r: Rect, id: number) {
  const c = BOTTLE_COLORS[id % BOTTLE_COLORS.length]
  const h = r.h * 0.62
  const y0 = r.y + (r.h - h) / 2
  const x0 = r.x + r.w * 0.06
  const bodyEnd = r.x + r.w * 0.72
  const neckEnd = r.x + r.w * 0.86
  ctx.beginPath()
  ctx.moveTo(x0 + h * 0.3, y0)
  ctx.lineTo(bodyEnd, y0)
  ctx.quadraticCurveTo(bodyEnd + r.w * 0.08, y0, neckEnd - r.w * 0.02, y0 + h * 0.3)
  ctx.lineTo(neckEnd, y0 + h * 0.3)
  ctx.lineTo(neckEnd, y0 + h * 0.7)
  ctx.lineTo(neckEnd - r.w * 0.02, y0 + h * 0.7)
  ctx.quadraticCurveTo(bodyEnd + r.w * 0.08, y0 + h, bodyEnd, y0 + h)
  ctx.lineTo(x0 + h * 0.3, y0 + h)
  ctx.quadraticCurveTo(x0, y0 + h, x0, y0 + h / 2)
  ctx.quadraticCurveTo(x0, y0, x0 + h * 0.3, y0)
  ctx.closePath()
  ctx.fillStyle = c.body
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = 'rgba(11,37,69,0.65)'
  ctx.stroke()
  // ridges + label
  ctx.fillStyle = c.label
  ctx.fillRect(r.x + r.w * 0.3, y0 + 1, r.w * 0.2, h - 2)
  ctx.strokeStyle = 'rgba(11,37,69,0.25)'
  ctx.lineWidth = 1
  for (const k of [0.16, 0.22, 0.58, 0.64]) {
    ctx.beginPath()
    ctx.moveTo(r.x + r.w * k, y0 + 2)
    ctx.lineTo(r.x + r.w * k, y0 + h - 2)
    ctx.stroke()
  }
  // cap
  ctx.fillStyle = c.cap
  ctx.beginPath()
  ctx.roundRect(neckEnd, y0 + h * 0.22, r.w * 0.09, h * 0.56, 2)
  ctx.fill()
  // shine
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x0 + h * 0.4, y0 + h * 0.25)
  ctx.lineTo(bodyEnd - 2, y0 + h * 0.25)
  ctx.stroke()
}

function drawOil(ctx: CanvasRenderingContext2D, r: Rect, id: number, t: number) {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  blob(ctx, cx, cy, r.w * 0.47, r.h * 0.45, id, 5)
  ctx.fillStyle = '#17151f'
  ctx.fill()
  // iridescent sheen sliding over it
  const s = (t * 0.3 + rnd(id, 1)) % 1
  const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h)
  g.addColorStop(Math.max(0, s - 0.25), 'rgba(19,196,163,0)')
  g.addColorStop(s, 'rgba(120,80,220,0.45)')
  g.addColorStop(Math.min(1, s + 0.12), 'rgba(19,196,163,0.4)')
  g.addColorStop(Math.min(1, s + 0.3), 'rgba(255,200,87,0)')
  ctx.fillStyle = g
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = 'rgba(255,200,87,0.5)'
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.ellipse(cx - r.w * 0.18, cy - r.h * 0.15, r.w * 0.08, r.h * 0.07, -0.3, 0, Math.PI * 2)
  ctx.fill()
}

function drawFoam(ctx: CanvasRenderingContext2D, r: Rect, id: number) {
  const n = 7
  for (let i = 0; i < n; i++) {
    const x = r.x + r.w * (0.15 + 0.7 * rnd(id, i))
    const y = r.y + r.h * (0.25 + 0.5 * rnd(id, i + 9))
    const rad = r.h * (0.16 + 0.14 * rnd(id, i + 20))
    ctx.beginPath()
    ctx.arc(x, y, rad, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(244,251,250,0.95)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(120,170,190,0.7)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,1)'
    ctx.beginPath()
    ctx.arc(x - rad * 0.35, y - rad * 0.35, rad * 0.25, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawMurky(ctx: CanvasRenderingContext2D, r: Rect, id: number, t: number) {
  const cx = r.x + r.w / 2
  const cy = r.y + r.h / 2
  blob(ctx, cx, cy, r.w * 0.47, r.h * 0.46, id + 3, 6)
  const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r.w * 0.5)
  g.addColorStop(0, '#6e5414')
  g.addColorStop(1, '#a8873a')
  ctx.fillStyle = g
  ctx.fill()
  ctx.strokeStyle = 'rgba(60,40,5,0.7)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  // swirl
  ctx.strokeStyle = 'rgba(230,200,120,0.75)'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let i = 0; i < 24; i++) {
    const a = i * 0.45 + t * 1.2
    const rr = (i / 24) * r.h * 0.38
    const x = cx + Math.cos(a) * rr * 1.6
    const y = cy + Math.sin(a) * rr
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  }
  ctx.stroke()
}

function drawSmell(ctx: CanvasRenderingContext2D, r: Rect, id: number, t: number) {
  const cy = r.y + r.h * 0.58
  ctx.fillStyle = 'rgba(170,200,70,0.85)'
  for (const [dx, rr] of [
    [0.3, 0.3],
    [0.5, 0.38],
    [0.7, 0.3],
  ]) {
    ctx.beginPath()
    ctx.arc(r.x + r.w * dx, cy, r.h * rr, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.strokeStyle = 'rgba(70,90,20,0.8)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(r.x + r.w * 0.5, cy, r.h * 0.38, Math.PI * 1.05, Math.PI * 1.95)
  ctx.stroke()
  // stink lines rising
  ctx.strokeStyle = 'rgba(60,80,10,0.9)'
  ctx.lineWidth = 1.6
  for (const dx of [0.35, 0.5, 0.65]) {
    ctx.beginPath()
    for (let i = 0; i <= 8; i++) {
      const y = cy - r.h * 0.15 - i * (r.h * 0.07)
      const x = r.x + r.w * dx + Math.sin(i * 0.9 + t * 4 + id) * 2.5
      if (i) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
    }
    ctx.stroke()
  }
}

/** Neutral, non-graphic: a grey floating crate with "?". */
function drawUnknown(ctx: CanvasRenderingContext2D, r: Rect) {
  const inset = r.h * 0.12
  ctx.beginPath()
  ctx.roundRect(r.x + r.w * 0.14, r.y + inset, r.w * 0.72, r.h - 2 * inset, 4)
  ctx.fillStyle = '#8a94a3'
  ctx.fill()
  ctx.strokeStyle = '#4b5563'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 ${Math.round(r.h * 0.6)}px Inter, system-ui, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('?', r.x + r.w / 2, r.y + r.h / 2 + 1)
}

/** Cracks + small pips: hits still needed beyond the last one. */
function drawDamage(ctx: CanvasRenderingContext2D, r: Rect, hitsLeft: number, maxHits: number, id: number, dark: boolean) {
  const damage = maxHits - hitsLeft
  if (damage > 0) {
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.85)' : 'rgba(11,37,69,0.8)'
    ctx.lineWidth = 1.6
    for (let i = 0; i < Math.min(damage * 2, 5); i++) {
      const x0 = r.x + r.w * (0.2 + 0.6 * rnd(id, i + 40))
      ctx.beginPath()
      ctx.moveTo(x0, r.y + r.h * 0.15)
      ctx.lineTo(x0 + r.w * 0.06, r.y + r.h * 0.45)
      ctx.lineTo(x0 - r.w * 0.04, r.y + r.h * 0.65)
      ctx.lineTo(x0 + r.w * 0.05, r.y + r.h * 0.88)
      ctx.stroke()
    }
  }
  if (hitsLeft > 1) {
    // remaining hits as little dots in the corner (readable without colour)
    for (let i = 0; i < hitsLeft; i++) {
      ctx.beginPath()
      ctx.arc(r.x + r.w - 5 - i * 7, r.y + 4, 2.6, 0, Math.PI * 2)
      ctx.fillStyle = '#ffc857'
      ctx.fill()
      ctx.strokeStyle = '#0b2545'
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
}

/**
 * One piece of pollution floating on the water (bobs gently; the hitbox
 * stays the rectangle, a little larger than the drawing, which feels fair).
 */
export function drawPollution(
  ctx: CanvasRenderingContext2D,
  b: Brick,
  rect: Rect,
  hitsLeft: number,
  maxHits: number,
  t: number,
  flash: number,
  calm: boolean,
) {
  const bob = calm ? 0 : Math.sin(t * 2 + b.id * 1.7) * 1.6
  const tilt = calm ? 0 : Math.sin(t * 1.3 + b.id) * 0.04 + (rnd(b.id, 5) - 0.5) * 0.12
  const r = { x: -rect.w / 2, y: -rect.h / 2, w: rect.w, h: rect.h }
  ctx.save()
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2 + bob)
  ctx.rotate(b.type === 'dechets' ? tilt : tilt * 0.3)
  // soft shadow on the water
  ctx.fillStyle = 'rgba(0,20,30,0.22)'
  ctx.beginPath()
  ctx.ellipse(2, r.h * 0.42, r.w * 0.42, r.h * 0.16, 0, 0, Math.PI * 2)
  ctx.fill()
  switch (b.type) {
    case 'dechets':
      drawBottle(ctx, r, b.id)
      break
    case 'film_huileux':
      drawOil(ctx, r, b.id, t)
      break
    case 'mousse':
      drawFoam(ctx, r, b.id)
      break
    case 'couleur_eau':
      drawMurky(ctx, r, b.id, calm ? 0 : t)
      break
    case 'odeur':
      drawSmell(ctx, r, b.id, calm ? 0 : t)
      break
    case 'animaux_morts':
      drawUnknown(ctx, r)
      break
  }
  drawDamage(ctx, r, hitsLeft, maxHits, b.id, b.type === 'film_huileux' || b.type === 'couleur_eau')
  if (flash > 0) {
    ctx.globalAlpha = flash
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.roundRect(r.x, r.y, r.w, r.h, 6)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

// --- Surfboard and ball ------------------------------------------------------------------

/** Detailed surfboard seen from above, tilting with its movement. */
export function drawSurfboard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tilt: number, waxed: boolean) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  // shadow on the water
  ctx.fillStyle = 'rgba(0,20,30,0.25)'
  ctx.beginPath()
  ctx.ellipse(3, h * 0.9, w * 0.46, h * 0.35, 0, 0, Math.PI * 2)
  ctx.fill()
  const x0 = -w / 2
  const x1 = w / 2
  const path = () => {
    ctx.beginPath()
    ctx.moveTo(x0 + h * 0.7, -h / 2)
    ctx.bezierCurveTo(x1 - w * 0.25, -h / 2 - 1, x1 - w * 0.04, -h * 0.25, x1, 0)
    ctx.bezierCurveTo(x1 - w * 0.04, h * 0.25, x1 - w * 0.25, h / 2 + 1, x0 + h * 0.7, h / 2)
    ctx.quadraticCurveTo(x0, h / 2, x0, 0)
    ctx.quadraticCurveTo(x0, -h / 2, x0 + h * 0.7, -h / 2)
    ctx.closePath()
  }
  path()
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
  g.addColorStop(0, waxed ? '#ffe39a' : '#ff8a6e')
  g.addColorStop(0.5, waxed ? '#ffc857' : '#ff6b4a')
  g.addColorStop(1, waxed ? '#e0a830' : '#d9532f')
  ctx.fillStyle = g
  ctx.fill()
  // rails
  ctx.lineWidth = 2
  ctx.strokeStyle = '#0b2545'
  ctx.stroke()
  // stripe near the nose
  ctx.save()
  path()
  ctx.clip()
  ctx.fillStyle = '#f4fbfa'
  ctx.fillRect(x1 - w * 0.3, -h, w * 0.05, h * 2)
  ctx.fillStyle = '#13c4a3'
  ctx.fillRect(x1 - w * 0.24, -h, w * 0.03, h * 2)
  ctx.restore()
  // stringer
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x0 + h * 0.5, 0)
  ctx.lineTo(x1 - w * 0.05, 0)
  ctx.stroke()
  // wax bumps on the tail (deck grip)
  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  for (let i = 0; i < 6; i++) {
    ctx.beginPath()
    ctx.arc(x0 + h * 0.9 + (i % 3) * 5, (i < 3 ? -1 : 1) * h * 0.2, 1.3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** Drop of foam: glowing halo + motion trail so it stays easy to follow. */
export function drawFoamBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, trail: { x: number; y: number }[], slow: boolean) {
  for (let i = 0; i < trail.length; i++) {
    const k = (i + 1) / (trail.length + 1)
    ctx.globalAlpha = 0.35 * k
    ctx.fillStyle = slow ? '#5a5570' : '#d4f4ec'
    ctx.beginPath()
    ctx.arc(trail[i].x, trail[i].y, r * (0.4 + 0.6 * k), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  const halo = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.6)
  halo.addColorStop(0, slow ? 'rgba(255,200,87,0.45)' : 'rgba(180,255,240,0.55)')
  halo.addColorStop(1, 'rgba(180,255,240,0)')
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(x, y, r * 2.6, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = slow ? '#2d2a3e' : '#ffffff'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = slow ? '#ffc857' : '#13c4a3'
  ctx.stroke()
  if (!slow) {
    ctx.fillStyle = '#bff3e6'
    ctx.beginPath()
    ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, Math.PI * 2)
    ctx.fill()
  }
}

/**
 * Mode Tempête ball: an orange-and-white life ring with a dark outline and a
 * glow, readable over both the navy hero and the white page sections.
 */
export function drawLifeRing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, trail: { x: number; y: number }[], t: number) {
  ctx.save()
  trail.forEach((p, i) => {
    const k = (i + 1) / (trail.length + 1)
    ctx.globalAlpha = 0.35 * k
    ctx.fillStyle = '#ff7a1a'
    ctx.beginPath()
    ctx.arc(p.x, p.y, r * (0.4 + 0.5 * k), 0, Math.PI * 2)
    ctx.fill()
  })
  ctx.globalAlpha = 1
  // glow
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.4)
  glow.addColorStop(0, 'rgba(255,200,120,0.7)')
  glow.addColorStop(1, 'rgba(255,200,120,0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(x, y, r * 2.4, 0, Math.PI * 2)
  ctx.fill()
  // dark outline then the ring, 4 orange / 4 white segments, spinning
  ctx.lineWidth = r * 0.75 + 3
  ctx.strokeStyle = '#0b2545'
  ctx.beginPath()
  ctx.arc(x, y, r * 0.72, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = r * 0.75
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2 + t * 3
    ctx.strokeStyle = i % 2 ? '#ffffff' : '#ff6a00'
    ctx.beginPath()
    ctx.arc(x, y, r * 0.72, a0, a0 + Math.PI / 4 + 0.02)
    ctx.stroke()
  }
  ctx.restore()
}
