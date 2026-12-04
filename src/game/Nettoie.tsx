// "Nettoie le spot" – Casse-site (breakout) on real pollution reports.
// Start screen → game (canvas + HUD) → end screen. Mode Tempête in Tempete.tsx.

import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent,
} from 'react'
import { Logo } from '../components'
import { markSpotCleaned } from '../lib/gameCleaned'
import { gamePath, navigate, PATHS, type GameRoute, goBack } from '../lib/router'
import { Sfx } from './audio'
import { useGameData, type GameData } from './data'
import { brickRect, wallGeometry } from './draw'
import { Engine, type GBrick, type Hud } from './engine'
import { buildCampaign, summarizeSpots, WAVES, type Level } from './level'
import { loadBoard, saveRun, topRows, type BoardRow } from './leaderboard'
import { Hearts, IconButton, MuteButton } from './ui'
import g from './nettoie.module.css'

const Tempete = lazy(() => import('./Tempete'))

const TIDE_KEY = 'nettoie_houle'
const bestKey = (level: Level) => `nettoie_best_${level.spot_id ?? 'exemple'}`
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const pl = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`
const TEMPETE = '/app/nettoie/tempete'
const goTempete = (e: { preventDefault: () => void }) => {
  e.preventDefault()
  navigate(TEMPETE)
}

/** Engine bricks of a level (positions come from rectsFor). */
function toGBricks(level: Level): GBrick[] {
  return level.bricks.map((b) => ({
    id: b.id,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    hits: b.hits,
    maxHits: b.hits,
    type: b.type,
    alive: true,
    data: b,
    label:
      level.kind === 'sample'
        ? 'Exemple'
        : `${b.source.spot_id === level.spot_id ? 'Signalé le' : `${b.source.spot_name} ·`} ${b.source.date} · gravité ${b.source.severity}`,
  }))
}

function rectsFor(level: Level, w: number, h: number) {
  const geo = wallGeometry(w, level.cols, h, level.rows)
  return new Map(level.bricks.map((b) => [b.id, brickRect(b, geo)]))
}

export default function Nettoie({ route }: { route: GameRoute }) {
  const data = useGameData()

  useEffect(() => {
    document.title = route.mode === 'tempete' ? 'Mode Tempête · écume' : 'Nettoie le spot · écume'
  }, [route.mode])

  if (route.mode === 'tempete') {
    return (
      <Suspense fallback={null}>
        <Tempete />
      </Suspense>
    )
  }
  if (!data) {
    return (
      <div className={g.page} aria-busy="true">
        <p className={g.loading}>Chargement des signalements…</p>
      </div>
    )
  }
  return <Game key={route.spotId ?? ''} spotId={route.spotId} data={data} />
}

type Phase = 'start' | 'play' | 'end'

function Game({ spotId, data }: { spotId: string | null; data: GameData }) {
  const spotsWithData = useMemo(() => summarizeSpots(data.reports), [data.reports])
  const levels = useMemo(() => {
    const spot = spotId ? data.spots.find((s) => s.id === spotId) : null
    return buildCampaign(data.reports, spotId, spot ? { name: spot.name, lat: spot.lat, lng: spot.lng } : null)
  }, [data, spotId])
  const level = levels[0]

  const options = useMemo(() => {
    const list = spotsWithData.map((s) => ({ id: s.spot_id, label: `${s.spot_name} (${s.reports})` }))
    if (level.spot_id && !list.some((o) => o.id === level.spot_id)) list.unshift({ id: level.spot_id, label: `${level.spot_name} (0)` })
    return list
  }, [spotsWithData, level])

  const sfx = useMemo(() => new Sfx(), [])
  const [muted, setMuted] = useState(sfx.muted)
  const [tide, setTide] = useState(() => localStorage.getItem(TIDE_KEY) !== '0')
  const [phase, setPhase] = useState<Phase>('start')
  const [round, setRound] = useState(0)
  const [hud, setHud] = useState<Hud>({
    score: 0,
    lives: 3,
    broken: 0,
    total: level.bricks.length,
    needed: level.bricks.length,
    brokenAll: 0,
    combo: 0,
    wave: 1,
    status: 'idle',
  })
  const engine = useRef<Engine | null>(null)
  const [best, setBest] = useState(() => Number(localStorage.getItem(bestKey(level)) ?? 0))
  const [record, setRecord] = useState(false)
  const [board, setBoard] = useState<BoardRow[]>([])
  /** Leaderboard overlay: null = closed; else the rows and whether to resume on close. */
  const [boardView, setBoardView] = useState<{ rows: BoardRow[]; resume: boolean } | null>(null)
  const openBoard = () => {
    const eng = engine.current
    const resume = phase === 'play' && (eng?.status === 'playing' || eng?.status === 'ready')
    if (resume) eng?.setPaused(true)
    setBoardView({ rows: topRows(loadBoard(level.spot_id ?? 'exemple'), '', 5), resume })
  }
  const closeBoard = () => {
    if (boardView?.resume) engine.current?.setPaused(false)
    setBoardView(null)
  }

  const toggleMute = () => {
    sfx.setMuted(!muted)
    setMuted(!muted)
  }
  const toggleTide = (on: boolean) => {
    localStorage.setItem(TIDE_KEY, on ? '1' : '0')
    setTide(on)
    if (engine.current) engine.current.tide = on
  }

  // Game over / level cleared → end screen (after a short beat to see the last effects).
  useEffect(() => {
    if (phase !== 'play' || (hud.status !== 'won' && hud.status !== 'lost')) return
    const id = setTimeout(() => {
      const score = engine.current?.score ?? 0
      const prev = Number(localStorage.getItem(bestKey(level)) ?? 0)
      if (score > prev) {
        localStorage.setItem(bestKey(level), String(score))
        setBest(score)
        setRecord(prev > 0 || score > 0)
      } else setRecord(false)
      const run = saveRun(level.spot_id ?? 'exemple', level.spot_name, score)
      setBoard(topRows(run.list, run.id))
      setPhase('end')
    }, 700)
    return () => clearTimeout(id)
  }, [hud.status, phase, level])

  // A cleared wave marks its spot as cleaned in the app (badge on the spot list / page).
  useEffect(() => {
    if (hud.status !== 'cleared' && !(hud.status === 'won' && hud.broken >= hud.needed)) return
    const lvl = levels[hud.wave - 1]
    if (lvl && lvl.kind !== 'sample' && lvl.spot_id) markSpotCleaned(lvl.spot_id)
  }, [hud.status, hud.wave, hud.broken, hud.needed, levels])

  // Wave cleared (after the surfer's wave) → choice card: next wave or finish.
  const nextWave = () => {
    const eng = engine.current
    if (!eng || eng.status !== 'cleared') return
    const lvl = levels[eng.wave]
    if (lvl) eng.loadWave(toGBricks(lvl), WAVES[eng.wave], rectsFor(lvl, eng.W, eng.H))
  }
  const upcoming = hud.status === 'cleared' ? levels[hud.wave] : null

  const play = () => {
    sfx.unlock()
    if (phase === 'end') {
      setRound((r) => r + 1) // fresh engine
      setPhase('play')
      return
    }
    engine.current?.start()
    setPhase('play')
  }

  const paused = hud.status === 'paused'
  const pct = Math.min(100, Math.round((100 * hud.broken) / Math.max(1, hud.needed)))
  const waveLevel = levels[hud.wave - 1] ?? level
  // spots visited during the run (wave 1 + reached neighbours)
  const visited = [...new Set(levels.slice(0, hud.wave).map((l) => l.spot_name))]

  return (
    <div className={g.page}>
      <header className={g.top}>
        <button type="button" className={g.backButton} onClick={() => goBack(PATHS.home)} aria-label="Retour">
          ←
        </button>
        <a
          href={PATHS.home}
          className={g.logoLink}
          onClick={(e) => {
            e.preventDefault()
            navigate(PATHS.home)
          }}
          aria-label="Retour à l’application Écume"
        >
          <Logo size="sm" tone="dark" />
        </a>
        <div className={g.titles}>
          <h1 className={g.title}>Nettoie le spot</h1>
          <p className={g.subtitle}>
            {waveLevel.kind === 'sample' ? 'Niveau d’exemple' : waveLevel.spot_name}
            {waveLevel.kind === 'region' && <span className={g.tag}>Région</span>}
          </p>
        </div>
      </header>

      <div className={g.arena}>
        <Playfield
          key={round}
          levels={levels}
          sfx={sfx}
          tide={tide}
          active={phase === 'play'}
          autoStart={round > 0}
          engineRef={engine}
          onHud={setHud}
        />

        {phase === 'play' && (
          <div className={g.hud}>
            <span className={g.hudScoreBox}>
              <span className={g.hudScore} aria-label={`Score ${hud.score}`}>
                {hud.score}
                {hud.combo >= 2 && <small> ×{Math.min(8, hud.combo)}</small>}
              </span>
              <span className={g.hudBest} aria-label={`Record ${Math.max(best, hud.score)}`}>
                🏆 {Math.max(best, hud.score)}
              </span>
            </span>
            <Hearts lives={hud.lives} />
            <span className={g.hudWaveBox}>
              <span className={g.hudWave}>
                <span className={g.hudWaveWord}>Vague </span>
                {hud.wave}/{levels.length}
              </span>
              <span
                className={g.progress}
                role="progressbar"
                aria-label="Vague nettoyée"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
              >
                <span style={{ width: `${pct}%` }} />
              </span>
            </span>
            <span className={g.hudButtons}>
              <IconButton label="Top Surfeurs" onClick={openBoard}>
                🏆
              </IconButton>
              <MuteButton muted={muted} onToggle={toggleMute} />
              <button
                type="button"
                className={g.iconButton}
                onClick={() => engine.current?.setPaused(!paused)}
                aria-label={paused ? 'Reprendre' : 'Pause'}
              >
                {paused ? '▶' : 'II'}
              </button>
            </span>
          </div>
        )}

        {phase === 'play' && hud.status === 'ready' && (
          <p className={g.launchHint} aria-live="polite">
            Touche l’écran ou appuie sur Espace pour lancer
            <br />
            En jeu : Espace ou tape = Cutback 🏄 · libère la tortue 🐢
          </p>
        )}

        {phase === 'play' && upcoming && (
          <div className={g.overlay}>
            <div className={`${g.card} ${g.compact}`} role="dialog" aria-modal="true" aria-labelledby="wave-title">
              <h2 id="wave-title">Vague {hud.wave} nettoyée ! 🌊</h2>
              <p className={g.nextUp}>
                <span>Ensuite</span>
                <b>{WAVES[hud.wave]?.name}</b>
                {upcoming.kind === 'sample' ? 'Niveau d’exemple' : upcoming.spot_name}
                {upcoming.note && <span className={g.waveNote}>{upcoming.note}</span>}
              </p>
              {WAVES[hud.wave] && (
                <p className={g.waveNote}>
                  Plus rapide · {WAVES[hud.wave].turtles} tortues à libérer · {WAVES[hud.wave].jellies} méduses · courant plus fort
                </p>
              )}
              <button type="button" className={g.primary} onClick={nextWave} autoFocus>
                Vague suivante ➔
              </button>
              <button type="button" className={g.secondary} onClick={() => engine.current?.finish()}>
                Terminer
              </button>
            </div>
          </div>
        )}

        {boardView && (
          <div className={g.overlay} style={{ zIndex: 4 }}>
            <div className={`${g.card} ${g.compact}`} role="dialog" aria-modal="true" aria-labelledby="board-title">
              <h2 id="board-title">🏆 Top Surfeurs</h2>
              <p className={g.boardSub}>{level.kind === 'sample' ? 'Niveau d’exemple' : level.spot_name} · sur ce téléphone</p>
              {boardView.rows.length ? (
                <ol className={g.board}>
                  {boardView.rows.map((r) => (
                    <li key={r.id}>
                      <span>{r.rank}</span>
                      <span>{r.handle}</span>
                      <b>{r.score}</b>
                    </li>
                  ))}
                </ol>
              ) : (
                <p>Pas encore de partie ici : sois le premier !</p>
              )}
              <button type="button" className={g.primary} onClick={closeBoard} autoFocus>
                {boardView.resume ? 'Reprendre' : 'Fermer'}
              </button>
            </div>
          </div>
        )}

        {phase === 'play' && paused && !boardView && (
          <div className={g.overlay}>
            <div className={g.card} role="dialog" aria-modal="true" aria-labelledby="pause-title">
              <h2 id="pause-title">Pause</h2>
              <label className={g.chip}>
                <input type="checkbox" checked={tide} onChange={(e) => toggleTide(e.target.checked)} /> 🌊 Effet Houle
              </label>
              <button type="button" className={g.primary} onClick={() => engine.current?.setPaused(false)} autoFocus>
                Reprendre
              </button>
              <button
                type="button"
                className={g.secondary}
                onClick={() => {
                  setRound((r) => r + 1)
                  setPhase('play')
                }}
              >
                Recommencer
              </button>
            </div>
          </div>
        )}

        {phase === 'start' && (
          <div className={g.overlay}>
            <div className={g.card}>
              <h2>{level.kind === 'sample' ? 'Niveau d’exemple' : level.spot_name}</h2>
              <p className={g.statBadge}>
                {level.kind === 'sample'
                  ? 'Pas encore de signalement ici'
                  : `${pl(level.reports, 'signalement')} • ${pl(level.surfers, 'surfeur')}${level.kind === 'region' ? ' • + spots voisins' : ''}`}
              </p>
              <ul className={g.pills} aria-label="Règles">
                <li>🍾 Casse les déchets réels</li>
                <li>🌊 3 vagues progressives</li>
                <li>🏄 Glisse pour renvoyer</li>
              </ul>
              <button type="button" className={g.primary} onClick={play} autoFocus>
                Jouer
              </button>
              <a href={TEMPETE} className={g.stormCard} onClick={goTempete}>
                <span className={g.stormBadge}>DÉFI CASSE-SITE</span>
                <b>🌪️ Mode Tempête : démolis le site !</b>
                <span>Casse les vrais composants d’Écume</span>
              </a>
              {options.length > 1 && (
                <label className={g.select}>
                  <span>Changer de spot</span>
                  <select value={level.spot_id ?? ''} onChange={(e) => navigate(gamePath(e.target.value), { replace: true })}>
                    {options.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className={g.row}>
                <label className={g.chip}>
                  <input type="checkbox" checked={tide} onChange={(e) => toggleTide(e.target.checked)} /> 🌊 Effet Houle
                </label>
                <MuteButton muted={muted} onToggle={toggleMute} withLabel />
                <button type="button" className={g.textToggle} onClick={openBoard}>
                  🏆 Top Surfeurs
                </button>
              </div>
              <p className={g.source}>
                {data.source === 'online' ? '● En direct' : data.source === 'cache' ? '○ Hors ligne (cache)' : '○ Hors ligne'}
              </p>
            </div>
          </div>
        )}

        {phase === 'end' && (
          <div className={g.overlay}>
            <div className={g.card} role="dialog" aria-modal="true" aria-labelledby="end-title">
              <h2 id="end-title">
                {hud.status === 'lost'
                  ? 'Plus de cœurs ! 💔'
                  : hud.wave >= levels.length
                    ? 'Océan nettoyé ! 🌊'
                    : `${pl(hud.wave, 'vague nettoyée', 'vagues nettoyées')} ! 🌊`}
              </h2>
              <p className={g.statBadge}>
                {pl(hud.brokenAll, 'signalement nettoyé', 'signalements nettoyés')} • {visited[0]}
                {visited.length > 1 && ` +${visited.length - 1}`}
              </p>
              <div className={g.scores}>
                <div>
                  <span>Score</span>
                  <b>{hud.score}</b>
                </div>
                <div className={record ? g.isRecord : undefined}>
                  <span>🏆 Record</span>
                  <b>{best}</b>
                  {record && <small>Nouveau !</small>}
                </div>
              </div>
              {board.length > 1 && (
                <ol className={g.board} aria-label="Top surfeurs sur ce téléphone">
                  {board.map((r) => (
                    <li key={r.id} className={r.me ? g.me : undefined}>
                      <span>{r.rank}</span>
                      <span>{r.me ? 'Toi' : r.handle}</span>
                      <b>{r.score}</b>
                    </li>
                  ))}
                </ol>
              )}
              <button type="button" className={g.primary} onClick={play} autoFocus>
                Rejouer
              </button>
              <a className={g.secondary} href={level.spot_id && level.kind !== 'sample' ? `${PATHS.dashboard}?spot=${encodeURIComponent(level.spot_id)}` : PATHS.dashboard}>
                Données du spot
              </a>
              <a href={TEMPETE} className={g.stormButton} onClick={goTempete}>
                🌪️ Essayer Mode Tempête
              </a>
              <a
                className={g.secondary}
                href={PATHS.home}
                onClick={(e) => {
                  e.preventDefault()
                  navigate(PATHS.home)
                }}
              >
                Déclarer
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** The canvas: owns the engine, the animation loop, resizing and the controls. */
function Playfield({
  levels,
  sfx,
  tide,
  active,
  autoStart,
  engineRef,
  onHud,
}: {
  levels: Level[]
  sfx: Sfx
  tide: boolean
  active: boolean
  autoStart: boolean
  engineRef: MutableRefObject<Engine | null>
  onHud: (h: Hud) => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const activeRef = useRef(active)
  useEffect(() => {
    activeRef.current = active
  }, [active])

  // Engine + loop
  useEffect(() => {
    const el = wrap.current!
    const c = canvas.current!
    const ctx = c.getContext('2d')!
    const eng = new Engine({
      bricks: toGBricks(levels[0]),
      wave: WAVES[0],
      waves: levels.length,
      clearAt: 0.85,
      drawWorld: true,
      top: 56,
      reducedMotion: reducedMotion(),
      tide,
      sfx,
      onHud,
    })
    engineRef.current = eng
    // ?debug exposes the engine for automated checks
    if (new URLSearchParams(window.location.search).has('debug')) Object.assign(window, { __engine: eng })

    const fit = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      c.width = Math.round(w * dpr)
      c.height = Math.round(h * dpr)
      c.style.width = `${w}px`
      c.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      eng.resize(w, h, rectsFor(levels[eng.wave - 1] ?? levels[0], w, h))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    if (autoStart) eng.start()

    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      eng.update((now - last) / 1000)
      last = now
      eng.draw(ctx)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    // keyboard
    const onKey = (e: KeyboardEvent) => {
      if (!activeRef.current) return
      const down = e.type === 'keydown'
      const k = e.key.toLowerCase()
      if (k === 'arrowleft' || k === 'a' || k === 'q') eng.key('left', down)
      else if (k === 'arrowright' || k === 'd') eng.key('right', down)
      else if (down && (k === ' ' || k === 'spacebar')) {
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
      sfx.stopAmbient()
      ro.disconnect()
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      document.removeEventListener('visibilitychange', onHide)
      engineRef.current = null
    }
    // the engine is created once per Playfield (remounted on "Rejouer"); tide/sfx are read live
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levels])

  const toX = (e: PointerEvent) => e.clientX - wrap.current!.getBoundingClientRect().left

  return (
    <div
      ref={wrap}
      className={g.stage}
      onPointerDown={(e) => {
        if (!activeRef.current) return
        wrap.current!.setPointerCapture(e.pointerId)
        engineRef.current?.pointerTo(toX(e))
        engineRef.current?.launch()
      }}
      onPointerMove={(e) => {
        if (!activeRef.current) return
        if (e.pointerType === 'mouse' || e.buttons) engineRef.current?.pointerTo(toX(e))
      }}
    >
      <canvas ref={canvas} className={g.canvas} aria-label="Jeu Nettoie le spot : une brique par signalement de pollution" role="img" />
    </div>
  )
}
