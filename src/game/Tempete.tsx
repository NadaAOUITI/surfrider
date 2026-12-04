// Mode Tempête: the app's real landing page becomes the brick wall.
// Words, buttons and the logo are bricks; a transparent canvas on top draws the
// board and the ball; each hit element shakes, falls and disappears.
// Only runs on /app/nettoie/tempete: the normal landing page is never touched.

import { useEffect, useMemo, useRef, useState } from 'react'
import Landing from '../landing/Landing'
import { Sfx } from './audio'
import { Engine, type GBrick, type Hud } from './engine'
import { Hearts, MuteButton } from './ui'
import g from './nettoie.module.css'
import t from './tempete.module.css'

const MAX_BRICKS = 160
const HUD_H = 56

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

export default function Tempete() {
  const pageRef = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<Engine | null>(null)
  const sfx = useMemo(() => new Sfx(), [])
  const [muted, setMuted] = useState(sfx.muted)
  const [hud, setHud] = useState<Hud | null>(null)

  useEffect(() => {
    const root = pageRef.current!
    const c = canvas.current!
    const ctx = c.getContext('2d')!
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

    const eng = new Engine({
      bricks,
      drawWorld: false,
      top: HUD_H,
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      tide: true,
      sfx,
      onHud: setHud,
      onBreak: (b) => {
        const el = byId.get(b.id)
        if (!el) return
        el.classList.add(t.fall)
        // hidden once the fall animation is over (timer as a fallback when animations don't run)
        setTimeout(() => (el.style.visibility = 'hidden'), 950)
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

    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      eng.update((now - last) / 1000)
      last = now
      eng.draw(ctx)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    const onKey = (e: KeyboardEvent) => {
      const down = e.type === 'keydown'
      const k = e.key.toLowerCase()
      if (k === 'arrowleft' || k === 'a' || k === 'q') eng.key('left', down)
      else if (k === 'arrowright' || k === 'd') eng.key('right', down)
      else if (down && k === ' ') {
        if ((e.target as HTMLElement).tagName === 'BUTTON') return
        e.preventDefault()
        eng.launch()
      } else if (down && (k === 'escape' || k === 'p')) eng.setPaused(eng.status !== 'paused')
    }
    const onHide = () => document.hidden && eng.setPaused(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', fit)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [sfx])

  const restore = () => window.location.assign('/')
  const ended = hud?.status === 'won' || hud?.status === 'lost' || hud?.status === 'cleared'

  return (
    <div className={t.root}>
      <div ref={pageRef} className={t.page} aria-hidden="true" inert>
        <Landing />
      </div>
      <div
        className={t.layer}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          engine.current?.pointerTo(e.clientX)
          engine.current?.launch()
        }}
        onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && engine.current?.pointerTo(e.clientX)}
      >
        <canvas ref={canvas} className={t.canvas} role="img" aria-label="Mode Tempête : démolis la page avec la planche et la balle" />
      </div>

      {hud && !ended && (
        <div className={`${g.hud} ${t.hud}`}>
          <span className={g.hudScore}>{hud.score}</span>
          <Hearts lives={hud.lives} />
          <span className={g.hudPct}>
            🌪️ {hud.broken}/{hud.total}
          </span>
          <span className={g.hudButtons}>
            <MuteButton
              muted={muted}
              onToggle={() => {
                sfx.setMuted(!muted)
                setMuted(!muted)
              }}
            />
            <button type="button" className={g.iconButton} onClick={restore} aria-label="Quitter le Mode Tempête">
              ✕
            </button>
          </span>
        </div>
      )}

      {hud?.status === 'ready' && (
        <p className={`${g.launchHint} ${t.hint}`}>Mode Tempête 🌪️ · touche l’écran ou Espace pour lancer</p>
      )}

      {hud?.status === 'paused' && (
        <div className={`${g.overlay} ${t.fixed}`}>
          <div className={g.card} role="dialog" aria-modal="true" aria-label="Pause">
            <h2>Pause</h2>
            <button type="button" className={g.primary} onClick={() => engine.current?.setPaused(false)} autoFocus>
              Reprendre
            </button>
            <button type="button" className={g.secondary} onClick={restore}>
              Remettre le site en état
            </button>
          </div>
        </div>
      )}

      {ended && (
        <div className={`${g.overlay} ${t.fixed}`}>
          <div className={g.card} role="dialog" aria-modal="true" aria-labelledby="storm-end">
            <h2 id="storm-end">{hud.status === 'won' ? 'Tu as démoli le site.' : `${hud.broken} morceaux du site démolis.`}</h2>
            <p className={g.lead}>Heureusement, l’océan, on peut encore le sauver.</p>
            <p className={g.score}>
              Score : <b>{hud.score}</b>
            </p>
            <button type="button" className={g.primary} onClick={restore} autoFocus>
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
