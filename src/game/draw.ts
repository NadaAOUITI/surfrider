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
 * Top-down view of the spot: open water (murky → clear turquoise as it gets
 * cleaner), swells rolling toward the beach, sun shimmer, and a sandy beach
 * at the bottom where the waterline comes up and down.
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
): number {
  // water
  const g = ctx.createLinearGradient(0, 0, 0, shoreY)
  g.addColorStop(0, mix([28, 58, 74], [8, 47, 88], clean))
  g.addColorStop(0.55, mix([44, 86, 92], [14, 96, 130], clean))
  g.addColorStop(1, mix([78, 124, 112], [28, 170, 160], clean))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  const tt = calm ? 0 : t

  // sun shimmer (caustics), very soft so the ball stays readable
  ctx.lineWidth = 1.5
  for (let i = 0; i < 7; i++) {
    const y = ((i * 0.15 + tt * 0.012) % 1) * shoreY
    ctx.strokeStyle = `rgba(255,255,255,${0.035 + 0.02 * clean})`
    ctx.beginPath()
    wavePath(ctx, W, y, 5, 90 + i * 17, tt * 1.3 + i)
    ctx.stroke()
  }

  // swells rolling toward the beach: crest + foam, stronger near the shore
  const spacing = Math.max(70, shoreY / 6)
  const offset = (tt * 22) % spacing
  for (let y = -spacing + offset; y < shoreY - 10; y += spacing) {
    const k = Math.max(0, y / shoreY) // 0 far → 1 near shore
    ctx.strokeStyle = `rgba(255,255,255,${0.05 + 0.16 * k * k})`
    ctx.lineWidth = 2 + 3 * k
    ctx.beginPath()
    wavePath(ctx, W, y, 4 + 4 * k, 160, tt * 0.8 + y * 0.02)
    ctx.stroke()
    // darker trough just behind the crest
    ctx.strokeStyle = `rgba(0,30,50,${0.06 + 0.06 * k})`
    ctx.lineWidth = 6
    ctx.beginPath()
    wavePath(ctx, W, y - 9, 4 + 4 * k, 160, tt * 0.8 + y * 0.02)
    ctx.stroke()
  }

  // beach: the waterline (swash) comes up and down every ~5 s
  const swash = calm ? 0 : Math.sin((tt * Math.PI * 2) / 5) * 7
  const line = shoreY + swash
  ctx.fillStyle = '#e9d3a5'
  ctx.fillRect(0, shoreY - 8, W, H - shoreY + 8)
  const sand = ctx.createLinearGradient(0, shoreY, 0, H)
  sand.addColorStop(0, '#d9bd86') // wet sand
  sand.addColorStop(0.35, '#ecd7ab')
  sand.addColorStop(1, '#f6e6c4')
  ctx.fillStyle = sand
  ctx.fillRect(0, shoreY + 4, W, H - shoreY)
  // little sand speckles
  ctx.fillStyle = 'rgba(160,120,60,0.25)'
  for (let i = 0; i < 40; i++) {
    const x = (i * 97.3) % W
    const y = shoreY + 14 + ((i * 53.7) % Math.max(1, H - shoreY - 16))
    ctx.fillRect(x, y, 2, 2)
  }
  // shallow water over the sand, up to the waterline
  ctx.fillStyle = mix([96, 146, 132], [60, 200, 190], clean, 0.85)
  ctx.beginPath()
  ctx.moveTo(0, shoreY - 12)
  wavePath(ctx, W, line, 4, 120, tt * 1.6)
  ctx.lineTo(W, shoreY - 12)
  ctx.closePath()
  ctx.fill()
  // foam on the waterline
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'
  ctx.lineWidth = 3
  ctx.beginPath()
  wavePath(ctx, W, line, 4, 120, tt * 1.6)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = 2
  ctx.beginPath()
  wavePath(ctx, W, line - 7, 3, 70, tt * 2.1 + 1)
  ctx.stroke()
  return line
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
