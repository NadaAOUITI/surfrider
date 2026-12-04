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
  source: { date: string; severity: Severity; spot_name: string }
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
): Level {
  const summary = summarizeSpots(reports)
  const id = spotId ?? summary[0]?.spot_id ?? null
  const own = reports.filter((r) => r.spot_id === id).sort(newestFirst)
  const first = own[0]
  const where = first ? { name: first.spot_name, lat: first.spot_lat, lng: first.spot_lng } : (spot ?? null)
  const surfers = new Set(own.map((r) => r.surfer)).size

  let picked = own.slice(0, MAX_BRICKS)
  let kind: LevelKind = 'spot'
  if (picked.length < MIN_BRICKS && where) {
    // Top up with the nearest other spots, their most recent reports first.
    const others = reports
      .filter((r) => r.spot_id !== id)
      .map((r) => ({ r, d: distanceM({ lat: where.lat, lng: where.lng }, { lat: r.spot_lat, lng: r.spot_lng }) }))
      .sort((a, b) => a.d - b.d || newestFirst(a.r, b.r))
      .map((x) => x.r)
    const extra = others.slice(0, Math.max(0, REGION_TARGET - picked.length))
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
    ...layout(picked),
    reports: own.length,
    surfers,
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
      source: { date: shortDate(r.start_at), severity: r.severity, spot_name: r.spot_name },
    })
    col += 1
    prevType = r.type
  }
  return { bricks, cols: COLS, rows: bricks.length ? row + 1 : 0 }
}

/** Built-in level when there is no data at all. */
export function sampleLevel(): Level {
  const types: [PollutionType, Severity, number][] = [
    ['dechets', 1, 8],
    ['dechets', 2, 4],
    ['film_huileux', 1, 4],
    ['mousse', 1, 6],
    ['couleur_eau', 2, 3],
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
  return { kind: 'sample', spot_id: null, spot_name: 'Spot d’exemple', ...layout(reports), reports: 0, surfers: 0 }
}
