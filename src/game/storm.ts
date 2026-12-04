// Mode Tempête canvas layer, drawn under the board and the ball: the stormy
// beach at the bottom of the screen (water rising as the site sinks), rain,
// air bubbles from the sunken slabs and the quartet playing on its raft.

export interface Bubble {
  x: number
  y: number
  r: number
  vy: number
}

function wave(ctx: CanvasRenderingContext2D, W: number, y: number, amp: number, len: number, phase: number) {
  ctx.moveTo(0, y + Math.sin(phase) * amp)
  for (let x = 8; x <= W + 8; x += 8) ctx.lineTo(x, y + Math.sin((x / len) * Math.PI * 2 + phase) * amp)
}

/** Stormy sea from waterY down to a strip of wet sand at the very bottom. */
export function drawStormSea(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, waterY: number, calm: boolean) {
  const tt = calm ? 0 : t
  // rain over the whole page (soft, never hides the ball)
  if (!calm) {
    ctx.strokeStyle = 'rgba(200,220,240,0.18)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let i = 0; i < 46; i++) {
      const x = (i * 83.7 + tt * 260) % (W + 60) - 30
      const y = (i * 137.3 + tt * 620) % (H + 40) - 20
      ctx.moveTo(x, y)
      ctx.lineTo(x - 6, y + 16)
    }
    ctx.stroke()
  }
  // sand strip (the beach), flooded as the water rises
  const sandTop = H - 22
  const sand = ctx.createLinearGradient(0, sandTop, 0, H)
  sand.addColorStop(0, '#9c8a66')
  sand.addColorStop(1, '#c9b48a')
  ctx.fillStyle = sand
  ctx.fillRect(0, sandTop, W, 22)
  // water body: dark stormy teal, translucent so sunken slabs show through, tinted blue
  const swash = Math.sin(tt * 1.3) * 8
  const g = ctx.createLinearGradient(0, waterY, 0, H)
  g.addColorStop(0, 'rgba(32,78,104,0.78)')
  g.addColorStop(1, 'rgba(14,40,64,0.9)')
  ctx.fillStyle = g
  ctx.beginPath()
  wave(ctx, W, waterY, 7, 150, tt * 2.2)
  ctx.lineTo(W, H - 12 + swash)
  ctx.lineTo(0, H - 12 + swash)
  ctx.closePath()
  ctx.fill()
  // rolling crests inside the water
  for (let i = 1; i <= 3; i++) {
    const y = waterY + ((H - waterY) * i) / 4
    if (y > H - 16) break
    ctx.strokeStyle = `rgba(255,255,255,${0.12 + 0.05 * i})`
    ctx.lineWidth = 2
    ctx.beginPath()
    wave(ctx, W, y, 4, 90 + i * 20, tt * (1.5 + i * 0.3) + i)
    ctx.stroke()
  }
  // white caps on the surface
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 3
  ctx.setLineDash([22, 14])
  ctx.lineDashOffset = -tt * 40
  ctx.beginPath()
  wave(ctx, W, waterY, 7, 150, tt * 2.2)
  ctx.stroke()
  ctx.setLineDash([])
  // foam washing up and down on the sand
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  wave(ctx, W, H - 12 + swash, 3, 70, tt * 2)
  ctx.stroke()
}

export function drawBubbles(ctx: CanvasRenderingContext2D, bubbles: Bubble[]) {
  ctx.strokeStyle = 'rgba(220,245,255,0.8)'
  ctx.fillStyle = 'rgba(220,245,255,0.18)'
  ctx.lineWidth = 1.5
  for (const b of bubbles) {
    ctx.beginPath()
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
}

/**
 * Four tiny musicians playing on a wooden raft riding the waves, notes rising
 * (more when `boost` > 0, e.g. while the motif plays), and a speech bubble.
 */
export function drawQuartet(
  ctx: CanvasRenderingContext2D,
  x: number,
  waterY: number,
  t: number,
  calm: boolean,
  speech: boolean,
  boost: number,
) {
  const tt = calm ? 0 : t
  const y = waterY - 4 + Math.sin(tt * 2.2) * 4
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(Math.sin(tt * 1.7) * 0.06)
  // raft: planks + ropes
  ctx.fillStyle = '#8b5a2b'
  ctx.strokeStyle = '#4a2e12'
  ctx.lineWidth = 1.5
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.roundRect(-46 + i * 23, -2, 22, 9, 3)
    ctx.fill()
    ctx.stroke()
  }
  // musicians: bodies, heads, bows moving
  const colors = ['#1b2236', '#3d3a5c', '#1b2236', '#3d3a5c']
  for (let i = 0; i < 4; i++) {
    const mx = -34 + i * 23
    const sway = Math.sin(tt * 3 + i) * 1.5
    ctx.fillStyle = colors[i]
    ctx.beginPath()
    ctx.roundRect(mx - 5 + sway, -20, 10, 18, 4)
    ctx.fill()
    ctx.fillStyle = '#e0a47a'
    ctx.beginPath()
    ctx.arc(mx + sway, -25, 4.5, 0, Math.PI * 2)
    ctx.fill()
    // instrument + bow
    ctx.fillStyle = '#b5651d'
    ctx.beginPath()
    ctx.ellipse(mx + 5 + sway, -12, 3, 6, 0.3, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#f4e3c3'
    ctx.lineWidth = 1.2
    const bow = Math.sin(tt * 6 + i * 1.3) * 4
    ctx.beginPath()
    ctx.moveTo(mx - 2 + sway + bow, -18)
    ctx.lineTo(mx + 11 + sway + bow, -9)
    ctx.stroke()
  }
  ctx.font = '14px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('🎻', 50, -14)
  // notes rising
  const n = 3 + Math.round(boost * 4)
  for (let i = 0; i < n; i++) {
    const k = (tt * 0.5 + i / n) % 1
    ctx.globalAlpha = (1 - k) * 0.9
    ctx.fillStyle = '#ffffff'
    ctx.font = `${12 + (i % 2) * 4}px system-ui, sans-serif`
    ctx.fillText(i % 2 ? '♫' : '♪', -30 + ((i * 29) % 70) + Math.sin(k * 6 + i) * 6, -34 - k * 60)
  }
  ctx.globalAlpha = 1
  if (speech) {
    const text = 'Ce fut un honneur de coder avec vous.'
    ctx.font = '700 11px Inter, system-ui, sans-serif'
    const w = ctx.measureText(text).width + 16
    const bx = -40
    const by = -78
    ctx.fillStyle = 'rgba(255,255,255,0.95)'
    ctx.strokeStyle = '#0b2545'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.roundRect(bx, by - 12, w, 24, 10)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(bx + 14, by + 12)
    ctx.lineTo(bx + 10, by + 22)
    ctx.lineTo(bx + 24, by + 12)
    ctx.fill()
    ctx.fillStyle = '#0b2545'
    ctx.textAlign = 'left'
    ctx.fillText(text, bx + 8, by + 1)
  }
  ctx.restore()
}
