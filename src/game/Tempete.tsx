// Mode Tempête: "L'Insubmersible Écume". The app's real landing page is the
// ship's hull. Words, buttons and the logo are bricks; when half of a block
// (headline, paragraph, buttons deck…) is smashed, the whole block cracks,
// detaches as a solid slab, falls into the stormy sea at the bottom, tilts
// stern-up and sinks. The water rises as the site goes down; at 85 % the rest
// of the page tilts 40° and slides under the waves. A quartet keeps playing.
// Only runs on /app/nettoie/tempete: the normal landing page is never touched.

import { useEffect, useMemo, useRef, useState } from 'react'
import Landing from '../landing/Landing'
import { Sfx } from './audio'
import { Engine, type GBrick, type Hud } from './engine'
import { drawBubbles, drawQuartet, drawStormSea, type Bubble } from './storm'
import { Hearts, MuteButton } from './ui'
import g from './nettoie.module.css'
import t from './tempete.module.css'

const MAX_BRICKS = 160
const HUD_H = 56
const MAX_SLABS = 6
const BEST_KEY = 'tempete_best'
/** Blocks of the page: the direct children of these containers. */
const CONTAINERS = 'header > div, main > section, footer'
const WRECK_LINES = ['Femmes et CSS d’abord !', '404 Sous l’eau !']

/** Wrap every word of the page's text blocks in its own <span data-brick>. */
function splitWords(root: HTMLElement) {
  if (root.dataset.split) return
  root.dataset.split = '1'
  for (const block of root.querySelectorAll<HTMLElement>('h1, h2, h3, p, li')) {
    if (block.closest('a')) continue
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT)
    const nodes: Text[] = []
    while (walker.nextNode()) nodes.push(walker.currentNode as Text)
    for (const node of nodes) {
      if (node.parentElement?.closest('a') || !node.textContent?.trim()) continue
      const frag = document.createDocumentFragment()
      for (const part of node.textContent.split(/(\s+)/)) {
        if (!part) continue
        if (/^\s+$/.test(part)) frag.append(part)
        else {
          const span = document.createElement('span')
          span.dataset.brick = ''
          span.className = t.word
          span.textContent = part
          frag.append(span)
        }
      }
      node.replaceWith(frag)
    }
  }
  for (const el of root.querySelectorAll<HTMLElement>('a, header svg')) el.dataset.brick = ''
}

/** The block (hull section) a brick belongs to. */
function blockOf(el: Element): Element {
  let n: Element = el
  while (n.parentElement && !n.parentElement.matches(CONTAINERS)) n = n.parentElement
  return n.parentElement ? n : el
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

interface Section {
  el: HTMLElement
  ids: number[]
  broken: number
  state: 'intact' | 'cracked' | 'gone'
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
    const layer = slabLayer.current!
    const c = canvas.current!
    const ctx = c.getContext('2d')!
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo(0, 0)
    splitWords(root)

    const W = () => window.innerWidth
    const H = () => window.innerHeight
    const visible = (r: DOMRect) =>
      r.width > 3 && r.height > 3 && r.top >= HUD_H && r.bottom <= H() * 0.66 && r.left >= 0 && r.right <= W()

    const els = [...root.querySelectorAll<HTMLElement | SVGElement>('[data-brick]')]
      .filter((el) => visible(el.getBoundingClientRect()))
      .slice(0, MAX_BRICKS)
    const byId = new Map(els.map((el, i) => [i, el]))
    const rectOf = (el: Element) => {
      const r = el.getBoundingClientRect()
      return { x: r.left, y: r.top, w: r.width, h: r.height }
    }
    const bricks: GBrick[] = els.map((el, i) => {
      const big = el.tagName === 'A' || el.tagName.toLowerCase() === 'svg'
      return { id: i, ...rectOf(el), hits: big ? 2 : 1, maxHits: big ? 2 : 1, type: null, alive: true }
    })

    // hull sections: the page blocks that hold at least one brick
    const sections: Section[] = []
    const sectionOf = new Map<number, Section>()
    const byBlock = new Map<Element, Section>()
    for (const [id, el] of byId) {
      const block = blockOf(el)
      let sec = byBlock.get(block)
      if (!sec) {
        sec = { el: block as HTMLElement, ids: [], broken: 0, state: 'intact' }
        byBlock.set(block, sec)
        sections.push(sec)
      }
      sec.ids.push(id)
      sectionOf.set(id, sec)
    }

    // --- sea level, slabs, bubbles ---------------------------------------------------
    let sunk = 0
    let waterY = H() - 40
    let finale = false
    let firstHit = true
    let firstSink = true
    let musicBoostUntil = 0
    let speechUntil = 6
    const slabs: Slab[] = []
    const queue: Section[] = []
    /** Cracked blocks waiting to detach (game time, so pause holds them). */
    let pending: { sec: Section; wait: number }[] = []
    let bubbles: Bubble[] = []
    const targetWater = () => {
      const base = H() - 40
      if (finale) return H() * 0.62
      return base - (sunk / Math.max(1, sections.length)) * H() * 0.2
    }

    const launchSlab = (sec: Section) => {
      if (slabs.length >= MAX_SLABS) {
        queue.push(sec)
        return
      }
      const r = sec.el.getBoundingClientRect()
      const clone = sec.el.cloneNode(true) as HTMLElement
      // words already knocked off stay gone in the slab (no replay of their fall)
      for (const w of clone.querySelectorAll<HTMLElement>(`.${t.fall}`)) {
        w.classList.remove(t.fall)
        w.style.visibility = 'hidden'
      }
      const cs = getComputedStyle(sec.el)
      Object.assign(clone.style, {
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        margin: '0',
        color: cs.color,
        font: cs.font,
        textAlign: cs.textAlign,
        background: backgroundOf(sec.el),
      })
      clone.classList.remove(t.crack)
      clone.classList.add(t.slab, t.cracked)
      clone.removeAttribute('id')
      layer.append(clone)
      sec.el.style.visibility = 'hidden'
      slabs.push({
        el: clone,
        x: r.left,
        y: r.top,
        w: r.width,
        h: r.height,
        dy: 0,
        vy: 0,
        rot: 0,
        tilt: (Math.random() < 0.5 ? -1 : 1) * (35 + Math.random() * 15),
        phase: 'fall',
        t: 0,
        bubbleT: 0,
      })
    }

    const detach = (sec: Section) => {
      if (sec.state !== 'intact') return
      sec.state = 'cracked'
      sec.el.classList.add(t.crack)
      eng.say('Coque fissurée !', 1)
      sfx.creak()
      // the rest of the block goes down with it (its bricks count as smashed)
      eng.collapse(sec.ids)
      pending.push({ sec, wait: calm ? 0 : 0.26 })
    }

    const onSplash = (s: Slab) => {
      sunk += 1
      eng.splash(s.x + s.w / 2, waterY, 36)
      sfx.bigSplash()
      if (firstSink) {
        firstSink = false
        eng.say('L’insubmersible coule !', 2)
        sfx.playSinking('short')
        musicBoostUntil = eng.t + 4
        speechUntil = eng.t + 6
      } else eng.say(WRECK_LINES[sunk % WRECK_LINES.length], 1)
    }

    const stepSlabs = (dt: number) => {
      waterY += (targetWater() - waterY) * Math.min(1, dt * (finale ? 0.6 : 1.5))
      for (const p of pending) p.wait -= dt
      for (const p of pending.filter((p) => p.wait <= 0)) launchSlab(p.sec)
      pending = pending.filter((p) => p.wait > 0)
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
          // half-submerged: tilt stern-up, then slowly go under
          s.rot += (s.tilt - s.rot) * Math.min(1, dt * 1.6)
          s.dy += (s.t < 1.6 ? 12 : 55) * dt
          s.bubbleT -= dt
          if (s.bubbleT <= 0 && bubbles.length < 80) {
            s.bubbleT = 0.12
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
        if (next) launchSlab(next)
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
        drawQuartet(cx, 64, waterY, time, calm, time < speechUntil || time % 14 < 4, time < musicBoostUntil ? 1 : 0)
      },
      onBreak: (b) => {
        const el = byId.get(b.id)
        if (!el) return
        el.classList.add(t.fall)
        // hidden once the fall animation is over (timer as a fallback when animations don't run)
        setTimeout(() => (el.style.visibility = 'hidden'), 950)
        if (firstHit) {
          firstHit = false
          eng.say('Iceberg droit devant !', 2)
        }
        const sec = sectionOf.get(b.id)
        if (!sec || sec.state !== 'intact') return
        sec.broken += 1
        const share = sec.broken / sec.ids.length
        // half the block smashed, or a heavy hit (link / logo) on an already damaged block
        if (share >= 0.5 || (b.maxHits > 1 && share >= 0.34)) detach(sec)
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
      // the page reflows on resize: read the bricks' new positions
      const rects = new Map<number, { x: number; y: number; w: number; h: number }>()
      for (const [id, el] of byId) if (!el.classList.contains(t.fall)) rects.set(id, rectOf(el))
      eng.resize(W(), H(), rects)
    }
    fit()
    window.addEventListener('resize', fit)
    eng.start()

    // Grand finale: the rest of the page tilts 40° and slides under the waves
    let finaleTimer = 0
    const startFinale = () => {
      finale = true
      for (const sec of sections) if (sec.state === 'intact') sec.state = 'gone'
      sfx.playSinking('finale')
      musicBoostUntil = eng.t + 7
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
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30)
      last = now
      eng.update(dt)
      if (eng.status !== 'paused') stepSlabs(dt)
      if (!ended && eng.status === 'won') {
        ended = true
        startFinale()
      } else if (!ended && eng.status === 'lost') {
        ended = true
        sfx.stopMusic()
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
        <Landing />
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
