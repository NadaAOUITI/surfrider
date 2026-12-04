// Canvas drawing for "Nettoie le spot": brick geometry, colours, icons and cracks.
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
  const gap = width < 500 ? 4 : 6
  const top = HUD_H + 12
  const brickW = (width - 2 * pad - gap * (cols - 1)) / cols
  const fitH = (height * 0.5 - top) / Math.max(1, rows) - gap
  const brickH = Math.max(12, Math.min(34, brickW * 0.5, fitH))
  return { top, pad, gap, brickW, brickH }
}

export function brickRect(b: Pick<Brick, 'col' | 'row'>, g: WallGeometry): Rect {
  return { x: g.pad + b.col * (g.brickW + g.gap), y: g.top + b.row * (g.brickH + g.gap), w: g.brickW, h: g.brickH }
}

export const TYPE_STYLE: Record<PollutionType, { fill: string; edge: string; icon: string }> = {
  dechets: { fill: '#1f5c99', edge: '#134074', icon: '#ffffff' },
  film_huileux: { fill: '#2d2a3e', edge: '#141220', icon: '#ffc857' },
  mousse: { fill: '#e8f6f3', edge: '#9fd3c7', icon: '#0b2545' },
  couleur_eau: { fill: '#8a6d1d', edge: '#5e4a12', icon: '#ffffff' },
  odeur: { fill: '#6b4fa0', edge: '#4a3474', icon: '#ffffff' },
  animaux_morts: { fill: '#6b7684', edge: '#4b5563', icon: '#ffffff' },
}

function roundRect(ctx: CanvasRenderingContext2D, r: Rect, radius: number) {
  ctx.beginPath()
  ctx.roundRect(r.x, r.y, r.w, r.h, radius)
}

/** Small icon in the middle of the brick, size ~ brick height. */
function drawIcon(ctx: CanvasRenderingContext2D, type: PollutionType, cx: number, cy: number, s: number, color: string) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(1.5, s * 0.12)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const h = s / 2
  switch (type) {
    case 'dechets': {
      // bottle
      ctx.beginPath()
      ctx.roundRect(-h * 0.35, -h * 0.35, h * 0.7, h * 1.2, h * 0.15)
      ctx.moveTo(-h * 0.15, -h * 0.35)
      ctx.lineTo(-h * 0.15, -h * 0.75)
      ctx.lineTo(h * 0.15, -h * 0.75)
      ctx.lineTo(h * 0.15, -h * 0.35)
      ctx.stroke()
      break
    }
    case 'film_huileux': {
      // drop
      ctx.beginPath()
      ctx.moveTo(0, -h * 0.85)
      ctx.bezierCurveTo(h * 0.7, 0, h * 0.6, h * 0.8, 0, h * 0.8)
      ctx.bezierCurveTo(-h * 0.6, h * 0.8, -h * 0.7, 0, 0, -h * 0.85)
      ctx.fill()
      break
    }
    case 'mousse': {
      for (const [x, y, r] of [
        [-0.35, 0.2, 0.35],
        [0.3, 0.25, 0.28],
        [0.05, -0.35, 0.3],
      ]) {
        ctx.beginPath()
        ctx.arc(x * h, y * h, r * h, 0, Math.PI * 2)
        ctx.stroke()
      }
      break
    }
    case 'couleur_eau': {
      for (const y of [-0.3, 0.3]) {
        ctx.beginPath()
        ctx.moveTo(-h, y * h)
        ctx.bezierCurveTo(-h * 0.5, (y - 0.4) * h, 0, (y + 0.4) * h, h * 0.5, y * h)
        ctx.quadraticCurveTo(h * 0.75, (y - 0.2) * h, h, y * h)
        ctx.stroke()
      }
      break
    }
    case 'odeur': {
      for (const x of [-0.5, 0, 0.5]) {
        ctx.beginPath()
        ctx.moveTo(x * h, h * 0.8)
        ctx.bezierCurveTo((x - 0.35) * h, h * 0.3, (x + 0.35) * h, -h * 0.2, x * h, -h * 0.8)
        ctx.stroke()
      }
      break
    }
    case 'animaux_morts': {
      // neutral "?" (non-graphic on purpose)
      ctx.font = `800 ${Math.round(s * 0.95)}px Inter, system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('?', 0, h * 0.06)
      break
    }
  }
  ctx.restore()
}

/** Zigzag cracks: one per extra hit still needed (severity, film huileux). */
function drawCracks(ctx: CanvasRenderingContext2D, r: Rect, count: number, seed: number) {
  if (count <= 0) return
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = 1.5
  for (let i = 0; i < Math.min(count, 3); i++) {
    // deterministic pseudo-random shape per brick
    const k = (seed * 7 + i * 13) % 10
    const x0 = r.x + r.w * (0.12 + 0.3 * i + k * 0.01)
    ctx.beginPath()
    ctx.moveTo(x0, r.y + 1)
    ctx.lineTo(x0 + r.w * 0.06, r.y + r.h * 0.35)
    ctx.lineTo(x0 - r.w * 0.03, r.y + r.h * 0.6)
    ctx.lineTo(x0 + r.w * 0.05, r.y + r.h - 1)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * Draw one brick. `hitsLeft` defaults to the full hits: cracks show the hits
 * still needed beyond the last one.
 */
export function drawBrick(ctx: CanvasRenderingContext2D, b: Brick, r: Rect, hitsLeft = b.hits, highlight = false) {
  const st = TYPE_STYLE[b.type]
  roundRect(ctx, r, Math.min(8, r.h * 0.3))
  ctx.fillStyle = st.fill
  ctx.fill()
  if (b.type === 'film_huileux') {
    // iridescent sheen
    const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h)
    g.addColorStop(0, 'rgba(19,196,163,0.0)')
    g.addColorStop(0.45, 'rgba(19,196,163,0.35)')
    g.addColorStop(0.55, 'rgba(255,107,74,0.3)')
    g.addColorStop(1, 'rgba(255,200,87,0.0)')
    ctx.fillStyle = g
    ctx.fill()
  }
  ctx.lineWidth = highlight ? 3 : 2
  ctx.strokeStyle = highlight ? '#ffc857' : st.edge
  ctx.stroke()
  drawCracks(ctx, r, hitsLeft - 1, b.id)
  drawIcon(ctx, b.type, r.x + r.w / 2, r.y + r.h / 2, Math.min(r.h * 0.7, r.w * 0.5), st.icon)
}

/** Background: murky brown-green when dirty, clear turquoise when clean (0 → 1). */
export function waterGradient(ctx: CanvasRenderingContext2D, h: number, clean: number): CanvasGradient {
  const mix = (a: number[], b: number[]) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * clean)).join(',')})`
  const g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, mix([40, 52, 48], [11, 37, 69]))
  g.addColorStop(0.6, mix([66, 78, 60], [19, 64, 116]))
  g.addColorStop(1, mix([92, 96, 70], [19, 196, 163]))
  return g
}
