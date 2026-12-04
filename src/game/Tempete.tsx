// Mode Tempête: "L'Insubmersible Écume". The app's real landing page is the
// ship's hull, cut into 8–12 whole UI blocks (logo, headline, buttons, cards,
// section titles…). Each block takes 1–2 hits; when it breaks, a hole opens in
// the site and the block itself falls as a rigid slab, splashes into the
// rising sea, tilts stern-up and sinks. The water rises as the site goes down;
// at 85 % the rest of the page tilts 40° and the sea covers ~90 % of the
// screen. A quartet keeps playing on its raft.
// Only runs on /app/nettoie/tempete: the normal landing page is never touched.

import { useEffect, useMemo, useRef, useState } from 'react'
import Landing from '../landing/Landing'
import { Sfx } from './audio'
import { Engine, type GBrick, type Hud } from './engine'
import { drawBubbles, drawQuartet, drawStormSea, type Bubble } from './storm'
import { Hearts, MuteButton } from './ui'
import g from './nettoie.module.css'
import t from './tempete.module.css'

const HUD_H = 56
const MIN_CHUNKS = 8
const MAX_CHUNKS = 12
/** The blocks live in the top part of the screen (the sea and the board below). */
const PLAY_BOTTOM = 0.68
const MAX_SLABS = 6
const BEST_KEY = 'tempete_best'
const WRECK_LINES = ['Femmes et CSS d’abord !', '404 Sous l’eau !', 'Le site prend l’eau !']
/** Whole blocks first (logo, stat cards, list items, buttons), then text blocks. */
const CHUNK_SELECTORS = [
  '[class*="heroInner"] > :first-child, [class*="stat"]:not([class*="stats"]), li, a',
  'h1, h2, h3, p',
]
/** Sea level: 12 % of the screen at the start, ~88 % at the end of the finale. */
const SEA_START = 0.88
const SEA_FINAL = 0.12

/** UI blocks of the page, top to bottom, none inside another. */
function findChunks(root: HTMLElement, maxBottom: number): HTMLElement[] {
  const chosen: HTMLElement[] = []
  for (const sel of CHUNK_SELECTORS) {
    for (const el of root.querySelectorAll<HTMLElement>(sel)) {
      const r = el.getBoundingClientRect()
      if (r.width < 24 || r.height < 14 || r.top < HUD_H - 1 || r.bottom > maxBottom || r.left < -1 || r.right > window.innerWidth + 1) continue
      if (chosen.some((c) => c.contains(el) || el.contains(c))) continue
      chosen.push(el)
    }
  }
  return chosen.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
}

/**
 * Scale the page down (laid out wider, so it reflows like a bigger screen)
 * until at least MIN_CHUNKS blocks fit above the sea. Returns the scale.
 */
function fitPage(root: HTMLElement, scaler: HTMLElement, H: number): number {
  let s = 1
  for (let i = 0; i < 4; i++) {
    scaler.style.transform = s < 1 ? `scale(${s})` : ''
    scaler.style.width = s < 1 ? `${100 / s}%` : ''
    const all = findChunks(root, Infinity)
    const target = all[Math.min(all.length, MIN_CHUNKS + 1) - 1]
    if (!target) break
    const bottom = target.getBoundingClientRect().bottom
    const room = H * PLAY_BOTTOM - HUD_H
    if (bottom <= H * PLAY_BOTTOM) break
    s = Math.max(0.42, Math.min(1, s * (room / Math.max(1, bottom - HUD_H))))
  }
  scaler.style.transform = s < 1 ? `scale(${s})` : ''
  scaler.style.width = s < 1 ? `${100 / s}%` : ''
  return s
}

/** First visible background up the tree (the slab keeps the look of its part of the page). */
function backgroundOf(el: Element): string {
  for (let a: Element | null = el; a; a = a.parentElement) {
    const cs = getComputedStyle(a)
    // the hero is painted with a gradient: keep it (plus the ink colour under it)
    if (cs.backgroundImage && cs.backgroundImage !== 'none' && !cs.backgroundImage.startsWith('url')) return `${cs.backgroundImage}, #0b2545`
    if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') return cs.backgroundColor
  }
  return '#0b2545'
}

interface Slab {
  el: HTMLElement
  x: number
  y: number
  w: number
  h: number
  dy: number
  vy: number
  rot: number
  tilt: number
  phase: 'fall' | 'sink'
  t: number
  bubbleT: number
}

export default function Tempete() {
  const pageRef = useRef<HTMLDivElement>(null)
  const scalerRef = useRef<HTMLDivElement>(null)
  const slabLayer = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<Engine | null>(null)
  const sfx = useMemo(() => new Sfx(), [])
  const [muted, setMuted] = useState(sfx.muted)
  const [hud, setHud] = useState<Hud | null>(null)
  /** Lifeboat card after the finale (or right away when the hearts run out). */
  const [summary, setSummary] = useState<{ score: number; best: number; record: boolean } | null>(null)

  useEffect(() => {
    const root = pageRef.current!
    const scaler = scalerRef.current!
    const layer = slabLayer.current!
    const c = canvas.current!
    const ctx = c.getContext('2d')!
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo(0, 0)

    const W = () => window.innerWidth
    const H = () => window.innerHeight
    const scale = fitPage(root, scaler, H())
    const chunks = findChunks(root, H() * PLAY_BOTTOM).slice(0, MAX_CHUNKS)
    const byId = new Map(chunks.map((el, i) => [i, el]))
    const rectOf = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { x: r.left, y: r.top, w: r.width, h: r.height }
    }
    const bricks: GBrick[] = chunks.map((el, i) => {
      const r = rectOf(el)
      // big blocks (headline, cards, buttons) take 2 hits, small ones 1
      const big = el.tagName === 'H1' || el.tagName === 'A' || r.w * r.h > W() * H() * 0.035
      return { id: i, ...r, hits: big ? 2 : 1, maxHits: big ? 2 : 1, type: null, alive: true }
    })

    // --- sea level, slabs, bubbles ---------------------------------------------------
    let sunk = 0
    let waterY = H() * SEA_START
    let finale = false
    let firstHit = true
    let firstSink = true
    let speechUntil = 6
    const slabs: Slab[] = []
    const queue: number[] = []
    let bubbles: Bubble[] = []
    const targetWater = () => {
      if (finale) return H() * SEA_FINAL
      // rises with every sunk block, but always leaves room under the blocks still standing
      const raw = H() * SEA_START - (sunk / Math.max(1, chunks.length)) * H() * 0.45
      const alive = bricks.filter((b) => b.alive)
      const lowest = alive.length ? Math.max(...alive.map((b) => b.y + b.h)) : HUD_H
      return Math.min(H() * SEA_START, Math.max(raw, lowest + 120))
    }

    const launchSlab = (id: number) => {
      const el = byId.get(id)
      if (!el) return
      if (slabs.length >= MAX_SLABS) {
        queue.push(id)
        return
      }
      const r = el.getBoundingClientRect()
      // the slab box has the block's exact on-screen size; inside it the clone is
      // laid out at full size and scaled like the page (never wider than the screen)
      const slab = document.createElement('div')
      slab.className = `${t.slab} ${t.cracked}`
      Object.assign(slab.style, {
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        background: backgroundOf(el),
        borderRadius: getComputedStyle(el).borderRadius,
      })
      const clone = el.cloneNode(true) as HTMLElement
      const cs = getComputedStyle(el)
      Object.assign(clone.style, {
        position: 'absolute',
        left: '0',
        top: '0',
        width: `${r.width / scale}px`,
        height: `${r.height / scale}px`,
        margin: '0',
        color: cs.color,
        font: cs.font,
        textAlign: cs.textAlign,
        listStyle: 'none',
        transform: `scale(${scale})`,
        transformOrigin: '0 0',
      })
      clone.classList.remove(t.crack, t.hole)
      clone.removeAttribute('id')
      slab.append(clone)
      layer.append(slab)
      // a dark, jagged hole opens where the block was
      el.classList.remove(t.crack)
      el.classList.add(t.hole)
      slabs.push({
        el: slab,
        x: r.left,
        y: r.top,
        w: r.width,
        h: r.height,
        dy: 0,
        vy: 0,
        rot: 0,
        tilt: (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 10),
        phase: 'fall',
        t: 0,
        bubbleT: 0,
      })
    }

    const onSplash = (s: Slab) => {
      sunk += 1
      eng.splash(s.x + s.w / 2, waterY, 40)
      sfx.bigSplash()
      if (firstSink) {
        firstSink = false
        eng.say('L’insubmersible coule !', 2)
        sfx.horn()
        speechUntil = eng.t + 6
      } else eng.say(WRECK_LINES[sunk % WRECK_LINES.length], 1)
    }

    const stepSlabs = (dt: number) => {
      waterY += (targetWater() - waterY) * Math.min(1, dt * (finale ? 0.5 : 1.2))
      for (const s of slabs) {
        s.t += dt
        if (calm) {
          // reduced motion: no fall, the slab just fades away
          s.el.style.opacity = String(Math.max(0, 1 - s.t * 2))
          if (s.phase === 'fall' && s.t > 0.1) {
            s.phase = 'sink'
            onSplash(s)
          }
          continue
        }
        if (s.phase === 'fall') {
          s.vy += 1500 * dt
          s.dy += s.vy * dt
          s.rot += (s.tilt / 4 - s.rot) * Math.min(1, dt * 3)
          if (s.y + s.dy + s.h * 0.55 >= waterY) {
            s.phase = 'sink'
            s.vy = 0
            s.el.classList.add(t.sunk)
            onSplash(s)
          }
        } else {
          // half-submerged: tilt stern-up (40–50°), then slowly go under
          s.rot += (s.tilt - s.rot) * Math.min(1, dt * 1.6)
          s.dy += (s.t < 1.4 ? 14 : 70) * dt
          s.bubbleT -= dt
          if (s.bubbleT <= 0 && bubbles.length < 80) {
            s.bubbleT = 0.1
            bubbles.push({ x: s.x + Math.random() * s.w, y: waterY + 30 + Math.random() * 40, r: 2 + Math.random() * 4, vy: 40 + Math.random() * 50 })
          }
        }
        s.el.style.transform = `translate3d(0, ${s.dy.toFixed(1)}px, 0) rotate(${s.rot.toFixed(2)}deg)`
      }
      // gone under (or faded): remove, let a queued slab go
      for (const s of slabs.filter((s) => (calm ? s.t > 0.6 : s.y + s.dy > H() + 40 || s.t > 7))) {
        s.el.remove()
        slabs.splice(slabs.indexOf(s), 1)
        const next = queue.shift()
        if (next !== undefined) launchSlab(next)
      }
      for (const b of bubbles) {
        b.y -= b.vy * dt
        b.x += Math.sin(b.y / 12) * 0.4
      }
      bubbles = bubbles.filter((b) => b.y > waterY + 4)
    }

    const eng = new Engine({
      bricks,
      drawWorld: false,
      top: HUD_H,
      reducedMotion: calm,
      tide: true,
      sfx,
      clearAt: 0.85,
      encourage: false,
      ball: 'ring',
      shoreY: () => waterY - 2,
      onHud: setHud,
      backdrop: (cx, time) => {
        drawStormSea(cx, W(), H(), time, waterY, calm)
        drawBubbles(cx, bubbles)
        const qs = W() < 500 ? 2.5 : 3
        drawQuartet(cx, 50 * qs + 6, waterY, time, calm, time < speechUntil || time % 14 < 4, sfx.musicPlaying ? 1 : 0, qs, W())
      },
      onHit: (b) => {
        // first hit on a 2-hit block: it cracks and shakes
        const el = byId.get(b.id)
        if (!el) return
        el.classList.add(t.crack)
        sfx.creak()
        if (firstHit) {
          firstHit = false
          eng.say('Iceberg droit devant !', 2)
        } else eng.say('Coque fissurée !', 1)
      },
      onBreak: (b) => {
        if (firstHit) {
          firstHit = false
          eng.say('Iceberg droit devant !', 2)
        }
        launchSlab(b.id)
      },
    })
    engine.current = eng
    // ?debug exposes the engine for automated checks
    if (new URLSearchParams(window.location.search).has('debug')) Object.assign(window, { __engine: eng })

    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      c.width = Math.round(W() * dpr)
      c.height = Math.round(H() * dpr)
      c.style.width = `${W()}px`
      c.style.height = `${H()}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // the page reflows on resize: read the blocks' new positions
      const rects = new Map<number, { x: number; y: number; w: number; h: number }>()
      for (const [id, el] of byId) if (!el.classList.contains(t.hole)) rects.set(id, rectOf(el))
      eng.resize(W(), H(), rects)
    }
    fit()
    window.addEventListener('resize', fit)
    eng.start()

    // Grand finale: the rest of the page tilts 40° and slides under the waves
    let finaleTimer = 0
    const startFinale = () => {
      finale = true
      sfx.horn()
      sfx.bigSplash()
      speechUntil = eng.t + 8
      eng.say('L’insubmersible coule !', 2)
      root.classList.add(calm ? t.pageFade : t.pageSink)
      finaleTimer = window.setTimeout(() => showSummary(), calm ? 800 : 5600)
    }
    const showSummary = () => {
      const score = eng.score
      const prev = Number(localStorage.getItem(BEST_KEY) ?? 0)
      if (score > prev) localStorage.setItem(BEST_KEY, String(score))
      setSummary({ score, best: Math.max(prev, score), record: score > prev && prev > 0 })
    }

    let raf = 0
    let last = performance.now()
    let ended = false
    let musicOn = false
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      eng.update(dt)
      if (eng.status !== 'paused') stepSlabs(dt)
      // the hymn plays non-stop from the first launch, also on the lifeboat card;
      // pause/mute stop it, and it picks up again on resume/unmute
      if (eng.status === 'playing') musicOn = true
      if (musicOn && eng.status !== 'paused' && !sfx.musicPlaying) sfx.playHymnLoop()
      if (!ended && eng.status === 'won') {
        ended = true
        startFinale()
      } else if (!ended && eng.status === 'lost') {
        ended = true
        showSummary()
      }
      eng.draw(ctx)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    if (new URLSearchParams(window.location.search).has('debug')) Object.assign(window, { __tempeteStep: (dt: number) => frame(last + dt * 1000) })

    const onKey = (e: KeyboardEvent) => {
      const down = e.type === 'keydown'
      const k = e.key.toLowerCase()
      if (k === 'arrowleft' || k === 'a' || k === 'q') eng.key('left', down)
      else if (k === 'arrowright' || k === 'd') eng.key('right', down)
      else if (down && k === ' ') {
        if ((e.target as HTMLElement).tagName === 'BUTTON') return
        e.preventDefault()
        eng.launch()
      } else if (down && (k === 'escape' || k === 'p')) {
        eng.setPaused(eng.status !== 'paused')
        if (eng.status === 'paused') sfx.stopMusic()
      }
    }
    const onHide = () => {
      if (!document.hidden) return
      eng.setPaused(true)
      sfx.stopMusic()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      cancelAnimationFrame(raf)
      clearTimeout(finaleTimer)
      sfx.stopMusic()
      window.removeEventListener('resize', fit)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [sfx])

  const restore = () => {
    sfx.stopMusic()
    window.location.assign('/')
  }
  const replay = () => {
    sfx.stopMusic()
    window.location.reload()
  }
  const pause = (p: boolean) => {
    engine.current?.setPaused(p)
    if (p) sfx.stopMusic()
  }
  const playing = hud && !summary && hud.status !== 'won' && hud.status !== 'lost'

  return (
    <div className={t.root}>
      <div ref={pageRef} className={t.page} aria-hidden="true" inert>
        <div ref={scalerRef} className={t.scaler}>
          <Landing />
        </div>
      </div>
      <div ref={slabLayer} className={t.slabs} aria-hidden="true" />
      <div
        className={t.layer}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          engine.current?.pointerTo(e.clientX)
          engine.current?.launch()
        }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && engine.current?.pointerTo(e.clientX)}
      >
        <canvas
          ref={canvas}
          className={t.canvas}
          role="img"
          aria-label="Mode Tempête : coule le site avec la planche et la bouée"
        />
      </div>

      {playing && (
        <div className={`${g.hud} ${t.hud}`}>
          <span className={g.hudScore}>{hud.score}</span>
          <Hearts lives={hud.lives} />
          <span className={g.hudPct}>
            🚢 {Math.min(100, Math.round((100 * hud.broken) / Math.max(1, hud.needed)))} %
          </span>
          <span className={g.hudButtons}>
            <MuteButton
              muted={muted}
              onToggle={() => {
                sfx.setMuted(!muted)
                setMuted(!muted)
              }}
            />
            <button type="button" className={g.iconButton} onClick={() => pause(hud.status !== 'paused')} aria-label="Pause">
              {hud.status === 'paused' ? '▶' : 'II'}
            </button>
            <button type="button" className={g.iconButton} onClick={restore} aria-label="Quitter le Mode Tempête">
              ✕
            </button>
          </span>
        </div>
      )}

      {hud?.status === 'ready' && !summary && (
        <p className={`${g.launchHint} ${t.hint}`}>L’Insubmersible Écume 🚢 · touche l’écran ou Espace pour lancer</p>
      )}

      {hud?.status === 'paused' && (
        <div className={`${g.overlay} ${t.fixed}`}>
          <div className={g.card} role="dialog" aria-modal="true" aria-label="Pause">
            <h2>Pause</h2>
            <button type="button" className={g.primary} onClick={() => pause(false)} autoFocus>
              Reprendre
            </button>
            <button type="button" className={g.secondary} onClick={restore}>
              Remettre le site en état
            </button>
          </div>
        </div>
      )}

      {summary && hud && (
        <div className={`${g.overlay} ${t.fixed} ${t.summaryOverlay}`}>
          <div className={`${g.card} ${t.lifeboat}`} role="dialog" aria-modal="true" aria-labelledby="storm-end">
            <span className={t.lifeboatTag}>🛟 Canot de sauvetage</span>
            <h2 id="storm-end">{hud.status === 'won' ? 'Le paquebot Écume a coulé ! 🚢🌊' : 'Plus de cœurs ! 💔'}</h2>
            <p className={g.statBadge}>
              {hud.brokenAll}/{hud.total} morceaux du site coulés
            </p>
            <div className={g.scores}>
              <div>
                <span>Score</span>
                <b>{summary.score}</b>
              </div>
              <div className={summary.record ? g.isRecord : undefined}>
                <span>🏆 Record</span>
                <b>{summary.best}</b>
                {summary.record && <small>Nouveau !</small>}
              </div>
            </div>
            <p className={g.lead}>Heureusement, l’océan, on peut encore le sauver.</p>
            <button type="button" className={g.primary} onClick={replay} autoFocus>
              Rejouer
            </button>
            <button type="button" className={g.secondary} onClick={restore}>
              Remettre le site en état
            </button>
            <a className={g.secondary} href="/app/nettoie">
              Nettoyer un vrai spot
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
