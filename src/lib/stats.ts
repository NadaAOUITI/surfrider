// Pure computations for the "Espace Surfrider" dashboard.
// Every key figure lives here so a later "Data Detective" feature can reuse
// them and show which sessions a number comes from.

import type { Activity, PollutionObservation, PollutionType, SessionConditions, SessionMode } from '../db/types'

/** One row of the `dashboard_sessions` view (anonymised: no nickname, no user id). */
export interface DashSession {
  id: string
  /** Stable hashed pseudonym of the surfer. */
  surfer_pseudo: string
  activity: Activity
  spot_id: string
  spot_name: string
  spot_city: string | null
  spot_lat: number
  spot_lng: number
  start_at: string
  /** null when the end is missing (flag missing_end). */
  end_at: string | null
  duration_min: number | null
  mode: SessionMode
  crowd_swimmers: number
  crowd_watersports: number
  crowd_boats_fishing: number
  crowd_boats_leisure: number
  crowd_boats_sailing: number
  products: string[]
  pollution: PollutionObservation[]
  flags: string[]
  conditions: SessionConditions | null
  is_demo: boolean
  created_at: string
}

// --- Monitoring season --------------------------------------------------------------------

export interface MonthDay {
  month: number // 1-12
  day: number // 1-31
}
export interface Season {
  start: MonthDay
  end: MonthDay // inclusive
}

/**
 * Regulatory bathing-water monitoring season considered by the dashboard.
 * Change it here: every figure, chart shading and the export follow.
 */
export const MONITORING_SEASON: Season = { start: { month: 6, day: 15 }, end: { month: 9, day: 15 } }

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** "15 juin – 15 septembre" */
export function seasonLabel(season: Season = MONITORING_SEASON): string {
  const f = (d: MonthDay) => `${d.day === 1 ? '1er' : d.day} ${MONTHS_FR[d.month - 1]}`
  return `${f(season.start)} – ${f(season.end)}`
}

/** All dates are read in the coast's time zone, whatever the device's. */
export const TIME_ZONE = 'Europe/Paris'
const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Local (Paris) calendar parts of an ISO timestamp. */
export function localParts(iso: string): { year: number; month: number; day: number; hour: number; minute: number } {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute }
}

export function inSeason(iso: string, season: Season = MONITORING_SEASON): boolean {
  const { month, day } = localParts(iso)
  const md = month * 100 + day
  const start = season.start.month * 100 + season.start.day
  const end = season.end.month * 100 + season.end.day
  // A season may wrap around the new year (e.g. 1 Nov – 31 Mar).
  return start <= end ? md >= start && md <= end : md >= start || md <= end
}

// --- Helpers -------------------------------------------------------------------------------

/** Percentage 0–100 with 1 decimal, or null when there is nothing to divide by. */
export function pct(part: number, total: number): number | null {
  return total > 0 ? Math.round((1000 * part) / total) / 10 : null
}
const round1 = (x: number) => Math.round(x * 10) / 10

export type ExclusionReason = 'missing_end' | 'end_before_start' | 'zero_duration' | 'invalid_date'

export const EXCLUSION_LABELS: Record<ExclusionReason, string> = {
  missing_end: 'Heure de fin manquante',
  end_before_start: 'Fin avant le début',
  zero_duration: 'Durée nulle',
  invalid_date: 'Date invalide',
}

/**
 * Duration in minutes computed from the timestamps (not the stored duration_min,
 * which another client could have computed differently), or the reason it is unusable.
 */
export function sessionDuration(s: Pick<DashSession, 'start_at' | 'end_at'>): { minutes: number } | { reason: ExclusionReason } {
  if (s.end_at == null) return { reason: 'missing_end' }
  const start = Date.parse(s.start_at)
  const end = Date.parse(s.end_at)
  if (Number.isNaN(start) || Number.isNaN(end)) return { reason: 'invalid_date' }
  if (end < start) return { reason: 'end_before_start' }
  if (end === start) return { reason: 'zero_duration' }
  return { minutes: (end - start) / 60_000 }
}

export const hasPollution = (s: Pick<DashSession, 'pollution'>) => s.pollution.length > 0

// --- Key figures -----------------------------------------------------------------------------

export interface ExposureResult {
  /** Total in hours, 1 decimal. */
  hours: number
  minutes: number
  usedIds: string[]
  excluded: { id: string; reason: ExclusionReason }[]
}

/** Sum of valid durations (end > start). Keeps the source ids for auditing. */
export function totalExposureHours(sessions: DashSession[]): ExposureResult {
  let minutes = 0
  const usedIds: string[] = []
  const excluded: ExposureResult['excluded'] = []
  for (const s of sessions) {
    const d = sessionDuration(s)
    if ('minutes' in d) {
      minutes += d.minutes
      usedIds.push(s.id)
    } else excluded.push({ id: s.id, reason: d.reason })
  }
  return { hours: round1(minutes / 60), minutes, usedIds, excluded }
}

export interface AverageDuration {
  /** Rounded minutes, null when no valid session. */
  minutes: number | null
  n: number
}
export function averageDuration(sessions: DashSession[]): AverageDuration {
  const e = totalExposureHours(sessions)
  return { minutes: e.usedIds.length ? Math.round(e.minutes / e.usedIds.length) : null, n: e.usedIds.length }
}

export function activeSurfers(sessions: DashSession[]): number {
  return new Set(sessions.map((s) => s.surfer_pseudo)).size
}

export interface Rate {
  part: number
  total: number
  pct: number | null
}
export function pollutionRate(sessions: DashSession[]): Rate {
  const part = sessions.filter(hasPollution).length
  return { part, total: sessions.length, pct: pct(part, sessions.length) }
}

export interface OffSeasonShare {
  sessions: Rate
  /** part / total are in hours (1 decimal), pct is on exact minutes. */
  hours: Rate
}
export function offSeasonShare(sessions: DashSession[], season: Season = MONITORING_SEASON): OffSeasonShare {
  const off = sessions.filter((s) => !inSeason(s.start_at, season))
  const all = totalExposureHours(sessions)
  const offExp = totalExposureHours(off)
  return {
    sessions: { part: off.length, total: sessions.length, pct: pct(off.length, sessions.length) },
    hours: { part: offExp.hours, total: all.hours, pct: pct(offExp.minutes, all.minutes) },
  }
}

export interface FlagSummary {
  /** Sessions with at least one flag (including a missing end). */
  count: number
  byFlag: { flag: string; count: number }[]
}
export function flaggedSessions(sessions: DashSession[]): FlagSummary {
  const counts = new Map<string, number>()
  let count = 0
  for (const s of sessions) {
    const flags = new Set(s.flags)
    if (s.end_at == null) flags.add('missing_end')
    if (flags.size) count++
    for (const f of flags) counts.set(f, (counts.get(f) ?? 0) + 1)
  }
  return { count, byFlag: [...counts].map(([flag, n]) => ({ flag, count: n })).sort((a, b) => b.count - a.count || a.flag.localeCompare(b.flag)) }
}

export interface RainVsDry {
  thresholdMm: number
  wet: Rate
  dry: Rate
  /** Sessions without conditions (or without rain data): left out of this comparison only. */
  excluded: number
}
export function rainVsDry(sessions: DashSession[], thresholdMm = 10): RainVsDry {
  let wetN = 0
  let wetP = 0
  let dryN = 0
  let dryP = 0
  let excluded = 0
  for (const s of sessions) {
    const rain = s.conditions?.rain_48h_mm
    if (rain == null) {
      excluded++
      continue
    }
    const p = hasPollution(s) ? 1 : 0
    if (rain >= thresholdMm) {
      wetN++
      wetP += p
    } else {
      dryN++
      dryP += p
    }
  }
  return {
    thresholdMm,
    wet: { part: wetP, total: wetN, pct: pct(wetP, wetN) },
    dry: { part: dryP, total: dryN, pct: pct(dryP, dryN) },
    excluded,
  }
}

// --- Breakdowns ---------------------------------------------------------------------------------

export interface MonthCount {
  /** "2026-07" (Paris time). */
  month: string
  count: number
  hours: number
}
const monthKey = (iso: string) => {
  const p = localParts(iso)
  return `${p.year}-${String(p.month).padStart(2, '0')}`
}
/** Sessions per month, every month between the first and last session (gaps = 0). */
export function byMonth(sessions: DashSession[]): MonthCount[] {
  if (!sessions.length) return []
  const map = new Map<string, { count: number; minutes: number }>()
  for (const s of sessions) {
    const k = monthKey(s.start_at)
    const m = map.get(k) ?? { count: 0, minutes: 0 }
    m.count++
    const d = sessionDuration(s)
    if ('minutes' in d) m.minutes += d.minutes
    map.set(k, m)
  }
  const keys = [...map.keys()].sort()
  const out: MonthCount[] = []
  let [y, mo] = keys[0].split('-').map(Number)
  const last = keys[keys.length - 1]
  for (;;) {
    const k = `${y}-${String(mo).padStart(2, '0')}`
    const m = map.get(k)
    out.push({ month: k, count: m?.count ?? 0, hours: round1((m?.minutes ?? 0) / 60) })
    if (k === last) break
    mo++
    if (mo > 12) {
      mo = 1
      y++
    }
  }
  return out
}

/**
 * Share of the month [0..1] inside the season, for chart shading
 * (e.g. June = 16/30 with a 15 June start).
 */
export function monthSeasonCoverage(month: string, season: Season = MONITORING_SEASON): { from: number; to: number } | null {
  const [y, m] = month.split('-').map(Number)
  const days = new Date(y, m, 0).getDate()
  let first = -1
  let lastDay = -1
  for (let d = 1; d <= days; d++) {
    const md = m * 100 + d
    const start = season.start.month * 100 + season.start.day
    const end = season.end.month * 100 + season.end.day
    const inside = start <= end ? md >= start && md <= end : md >= start || md <= end
    if (inside) {
      if (first < 0) first = d
      lastDay = d
    }
  }
  return first < 0 ? null : { from: (first - 1) / days, to: lastDay / days }
}

export interface CountItem<K extends string = string> {
  key: K
  count: number
}
/** Number of sessions reporting each pollution type (a session can report several). */
export function byPollutionType(sessions: DashSession[]): CountItem<PollutionType>[] {
  const counts = new Map<PollutionType, number>()
  for (const s of sessions) {
    for (const t of new Set(s.pollution.map((p) => p.type))) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  return [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}

/** Number of sessions where each product was used. */
export function byProduct(sessions: DashSession[]): CountItem[] {
  const counts = new Map<string, number>()
  for (const s of sessions) for (const p of new Set(s.products)) counts.set(p, (counts.get(p) ?? 0) + 1)
  return [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}

export interface SpotStats {
  spot_id: string
  spot_name: string
  spot_city: string | null
  lat: number
  lng: number
  sessions: number
  hours: number
  pollution: Rate
  /** Most reported pollution types, most frequent first. */
  topPollution: CountItem<PollutionType>[]
}
/** Per-spot figures (map popups, exposure chart), most exposure first. */
export function exposureBySpot(sessions: DashSession[]): SpotStats[] {
  const groups = new Map<string, DashSession[]>()
  for (const s of sessions) {
    const g = groups.get(s.spot_id)
    if (g) g.push(s)
    else groups.set(s.spot_id, [s])
  }
  return [...groups.values()]
    .map((g) => ({
      spot_id: g[0].spot_id,
      spot_name: g[0].spot_name,
      spot_city: g[0].spot_city,
      lat: g[0].spot_lat,
      lng: g[0].spot_lng,
      sessions: g.length,
      hours: totalExposureHours(g).hours,
      pollution: pollutionRate(g),
      topPollution: byPollutionType(g).slice(0, 3),
    }))
    .sort((a, b) => b.hours - a.hours || b.sessions - a.sessions)
}

// --- Filters ------------------------------------------------------------------------------------

export interface DashFilters {
  /** Inclusive ISO bounds; null = open. */
  from: string | null
  to: string | null
  /** Empty = all spots. */
  spotIds: string[]
  /** Empty = all activities. */
  activities: Activity[]
  includeDemo: boolean
}

export function applyFilters(sessions: DashSession[], f: DashFilters): DashSession[] {
  const from = f.from ? Date.parse(f.from) : -Infinity
  const to = f.to ? Date.parse(f.to) : Infinity
  const spots = new Set(f.spotIds)
  const acts = new Set(f.activities)
  return sessions.filter((s) => {
    if (!f.includeDemo && s.is_demo) return false
    const t = Date.parse(s.start_at)
    if (t < from || t > to) return false
    if (spots.size && !spots.has(s.spot_id)) return false
    if (acts.size && !acts.has(s.activity)) return false
    return true
  })
}

/** All key figures at once, for the page. */
export function keyFigures(sessions: DashSession[], season: Season = MONITORING_SEASON) {
  return {
    sessions: sessions.length,
    exposure: totalExposureHours(sessions),
    surfers: activeSurfers(sessions),
    pollution: pollutionRate(sessions),
    average: averageDuration(sessions),
    flagged: flaggedSessions(sessions),
    offSeason: offSeasonShare(sessions, season),
  }
}
export type KeyFigures = ReturnType<typeof keyFigures>
