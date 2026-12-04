// "Nettoie le spot": turns real pollution reports into a brick wall.
// Pure functions (no DOM, no DB) so they are unit-tested.

import type { PollutionType, Severity } from '../db/types'
import { distanceM } from '../lib/geo'
import { localParts } from '../lib/stats'

/** One pollution observation, flattened from a session. */
export interface Report {
  spot_id: string
  spot_name: string
  spot_lat: number
  spot_lng: number
  /** Session start (ISO). */
  start_at: string
  /** Pseudonym (or local user id) of the surfer, only used to count surfers. */
  surfer: string
  type: PollutionType
  severity: Severity
}

export interface Brick {
  id: number
  type: PollutionType
  severity: Severity
  /** Hits needed: base (2 for film huileux) + severity − 1. */
  hits: number
  col: number
  row: number
  /** Where the brick comes from, shown when it breaks. */
  source: { date: string; severity: Severity; spot_name: string; spot_id: string }
}

export type LevelKind = 'spot' | 'region' | 'sample'

export interface Level {
  kind: LevelKind
  spot_id: string | null
  spot_name: string
  bricks: Brick[]
  cols: number
  rows: number
  /** Reports and distinct surfers at the spot itself (all of them, not only the bricks shown). */
  reports: number
  surfers: number
  /** Spot position (null for the sample level). */
  lat: number | null
  lng: number | null
  /** Shown on the wave banner. */
  note?: string
}

export interface SpotSummary {
  spot_id: string
  spot_name: string
  lat: number
  lng: number
  reports: number
  surfers: number
}

export const MAX_BRICKS = 60
export const MIN_BRICKS = 12
/** A level topped up with nearby spots gets at least this many bricks (12 is too short to be fun). */
export const REGION_TARGET = 24
export const COLS = 8

/** Row order of the wall, top to bottom. */
export const TYPE_ORDER: PollutionType[] = ['animaux_morts', 'odeur', 'couleur_eau', 'mousse', 'film_huileux', 'dechets']

export const baseHits = (type: PollutionType) => (type === 'film_huileux' ? 2 : 1)

/** "12/11" in Paris time. */
export function shortDate(iso: string): string {
  const { day, month } = localParts(iso)
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`
}

/** Spots that have reports, most reported first. */
export function summarizeSpots(reports: Report[]): SpotSummary[] {
  const map = new Map<string, SpotSummary & { set: Set<string> }>()
  for (const r of reports) {
    let s = map.get(r.spot_id)
    if (!s) {
      s = { spot_id: r.spot_id, spot_name: r.spot_name, lat: r.spot_lat, lng: r.spot_lng, reports: 0, surfers: 0, set: new Set() }
      map.set(r.spot_id, s)
    }
    s.reports += 1
    s.set.add(r.surfer)
  }
  return [...map.values()]
    .map(({ set, ...s }) => ({ ...s, surfers: set.size }))
    .sort((a, b) => b.reports - a.reports || a.spot_name.localeCompare(b.spot_name))
}

const newestFirst = (a: Report, b: Report) => b.start_at.localeCompare(a.start_at)

/**
 * Build the level of a spot. `spot` gives the name/position when the spot has
 * no report of its own (e.g. opened from its detail page).
 */
export function buildLevel(
  reports: Report[],
  spotId: string | null,
  spot?: { name: string; lat: number; lng: number } | null,
  maxBricks = MAX_BRICKS,
): Level {
  const summary = summarizeSpots(reports)
  const id = spotId ?? summary[0]?.spot_id ?? null
  const own = reports.filter((r) => r.spot_id === id).sort(newestFirst)
  const first = own[0]
  const where = first ? { name: first.spot_name, lat: first.spot_lat, lng: first.spot_lng } : (spot ?? null)
  const surfers = new Set(own.map((r) => r.surfer)).size

  let picked = own.slice(0, maxBricks)
  let kind: LevelKind = 'spot'
  if (picked.length < MIN_BRICKS && where) {
    // Top up with the nearest other spots, their most recent reports first.
    const others = reports
      .filter((r) => r.spot_id !== id)
      .map((r) => ({ r, d: distanceM({ lat: where.lat, lng: where.lng }, { lat: r.spot_lat, lng: r.spot_lng }) }))
      .sort((a, b) => a.d - b.d || newestFirst(a.r, b.r))
      .map((x) => x.r)
    const extra = others.slice(0, Math.max(0, Math.min(REGION_TARGET, maxBricks) - picked.length))
    if (extra.length) {
      picked = [...picked, ...extra]
      kind = 'region'
    }
  }
  if (picked.length === 0) return sampleLevel()

  return {
    kind,
    spot_id: id,
    spot_name: where?.name ?? picked[0].spot_name,
    lat: where?.lat ?? picked[0].spot_lat,
    lng: where?.lng ?? picked[0].spot_lng,
    ...layout(picked),
    reports: own.length,
    surfers,
  }
}

// --- Campaign: 3 waves ---------------------------------------------------------------------

export interface WaveConfig {
  name: string
  /** Ball speed multiplier of the wave. */
  speed: number
  /** The wall drifts down toward the board (px/s), never past mid-screen. */
  drift: number
  /** Live current: how far (px) the floating pieces sway; also the strength of the current bands. */
  current?: number
  /** Marée calme: buoy lifeline under the board (no life lost), no speed-up. */
  easy?: boolean
  /** Board width multiplier. */
  board?: number
  /** Every piece breaks in at most this many hits. */
  maxHits?: number
  /** Trapped turtles to free. */
  turtles?: number
  /** Jellyfish the ball bounces off. */
  jellies?: number
}

export const WAVES: WaveConfig[] = [
  // 1: anyone can pass it (slow, wide board, 1 hit per piece, a lifeline catches the ball)
  { name: 'Marée calme', speed: 0.78, drift: 0, current: 4, easy: true, board: 1.45, maxHits: 1, turtles: 1, jellies: 0 },
  // 2–3: faster, real currents, more turtles to free, jellyfish in the way, smaller board
  { name: 'Courant fort', speed: 1.12, drift: 4, current: 15, board: 1, turtles: 2, jellies: 2 },
  { name: 'Marée noire', speed: 1.3, drift: 6, current: 24, board: 0.85, turtles: 3, jellies: 3 },
]

/** Short waves: quick to try, to test and to demo (a full run fits in ~3 minutes). */
export const FIRST_WAVE_BRICKS = 20
export const NEXT_WAVE_BRICKS = 16

/**
 * Wave 1 = the chosen spot. Waves 2 and 3 = the nearest OTHER spots with
 * reports (still real data), not used yet. Without any left, the spot's own
 * reports come back ("Les déchets reviennent"). Marée noire: oil needs 1 more hit.
 */
export function buildCampaign(
  reports: Report[],
  spotId: string | null,
  spot?: { name: string; lat: number; lng: number } | null,
): Level[] {
  const first = buildLevel(reports, spotId, spot, FIRST_WAVE_BRICKS)
  if (first.kind === 'sample') {
    return [sampleLevel(0, FIRST_WAVE_BRICKS), sampleLevel(1, NEXT_WAVE_BRICKS), sampleLevel(2, NEXT_WAVE_BRICKS)].map(withWave)
  }

  const used = new Set(first.bricks.map((b) => b.source.spot_id))
  const waves: Level[] = [first]
  for (let i = 1; i < WAVES.length; i++) {
    const origin = { lat: first.lat ?? 0, lng: first.lng ?? 0 }
    const next = summarizeSpots(reports)
      .filter((s) => !used.has(s.spot_id))
      .sort((a, b) => distanceM(origin, a) - distanceM(origin, b))[0]
    let lvl: Level
    if (next) {
      // only unused spots, so a top-up never repeats a report already cleaned
      const pool = reports.filter((r) => !used.has(r.spot_id))
      lvl = buildLevel(pool, next.spot_id, null, NEXT_WAVE_BRICKS)
      for (const b of lvl.bricks) used.add(b.source.spot_id)
    } else {
      lvl = { ...first, note: 'Les déchets reviennent !' }
    }
    waves.push(lvl)
  }
  return waves.map(withWave)

  function withWave(l: Level, i: number): Level {
    if (i !== 2) return l
    // Marée noire: oil is thicker
    return { ...l, bricks: l.bricks.map((b) => (b.type === 'film_huileux' ? { ...b, hits: b.hits + 1 } : b)) }
  }
}

/** Rows grouped by type (TYPE_ORDER), filled left to right. */
export function layout(reports: Report[]): { bricks: Brick[]; cols: number; rows: number } {
  const sorted = [...reports].sort(
    (a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || newestFirst(a, b),
  )
  const bricks: Brick[] = []
  let row = 0
  let col = 0
  let prevType: PollutionType | null = null
  for (const r of sorted) {
    // A new type starts a new row when the current one is more than half full: keeps groups readable.
    if (prevType && r.type !== prevType && col > COLS / 2) {
      row += 1
      col = 0
    }
    if (col === COLS) {
      row += 1
      col = 0
    }
    bricks.push({
      id: bricks.length,
      type: r.type,
      severity: r.severity,
      hits: baseHits(r.type) + r.severity - 1,
      col,
      row,
      source: { date: shortDate(r.start_at), severity: r.severity, spot_name: r.spot_name, spot_id: r.spot_id },
    })
    col += 1
    prevType = r.type
  }
  return { bricks, cols: COLS, rows: bricks.length ? row + 1 : 0 }
}

/** Built-in level when there is no data at all. */
export function sampleLevel(variant = 0, maxBricks = MAX_BRICKS): Level {
  const v = variant as 0 | 1 | 2
  const types: [PollutionType, Severity, number][] = [
    ['dechets', 1, 8 - 2 * v],
    ['dechets', (v === 2 ? 3 : 2) as Severity, 4],
    ['film_huileux', 1, 4 + 2 * v],
    ['mousse', 1, 6],
    ['couleur_eau', 2, 3 + v],
    ['odeur', 1, 3],
    ['animaux_morts', 1, 2],
  ]
  const reports: Report[] = []
  let day = 1
  for (const [type, severity, n] of types) {
    for (let i = 0; i < n; i++) {
      reports.push({
        spot_id: 'exemple',
        spot_name: 'Spot d’exemple',
        spot_lat: 0,
        spot_lng: 0,
        start_at: `2026-11-${String(day).padStart(2, '0')}T10:00:00Z`,
        surfer: `exemple-${day % 5}`,
        type,
        severity,
      })
      day = (day % 28) + 1
    }
  }
  // too many: keep evenly spaced ones so every type stays in the wall
  const step = reports.length / Math.min(maxBricks, reports.length)
  const kept = [...Array(Math.min(maxBricks, reports.length))].map((_, i) => reports[Math.floor(i * step)])
  return {
    kind: 'sample',
    spot_id: null,
    spot_name: 'Spot d’exemple',
    lat: null,
    lng: null,
    ...layout(kept),
    reports: 0,
    surfers: 0,
  }
}
