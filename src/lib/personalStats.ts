// Statistics on ONE surfer's own sessions ("Mes sessions", impact, badges).
// Pure functions: dates are read in Paris time (like the dashboard) and `now`
// is always passed in, so everything is testable.

import type { Session } from '../db/types'
import { inSeason, localParts, MONITORING_SEASON, type Season } from './stats'

type S = Pick<Session, 'id' | 'spot_id' | 'start_at' | 'duration_min'> & Partial<Pick<Session, 'pollution' | 'conditions'>>

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

const round1 = (x: number) => Math.round(x * 10) / 10
const toIso = (now: Date | string) => (typeof now === 'string' ? now : now.toISOString())

// --- Calendar helpers (Paris time) -------------------------------------------------------

/** "2026-07" for an ISO timestamp, in Paris time. */
export function monthKey(iso: string): string {
  const { year, month } = localParts(iso)
  return `${year}-${String(month).padStart(2, '0')}`
}

/** "juillet 2026" */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return `${MONTHS_FR[m - 1]} ${y}`
}

/** Days since 1970-01-01 of the Paris calendar date. */
function dayNumber(iso: string): number {
  const { year, month, day } = localParts(iso)
  return Date.UTC(year, month - 1, day) / 86_400_000
}

/**
 * ISO week index (weeks run Monday → Sunday): consecutive weeks have
 * consecutive indexes, including across the new year.
 */
export function weekIndex(iso: string): number {
  const d = dayNumber(iso)
  const weekdayMon0 = (d + 3) % 7 // 1970-01-01 was a Thursday
  return (d - weekdayMon0) / 7
}

// --- "Ce mois-ci" ------------------------------------------------------------------------

export interface MonthSummary {
  sessions: number
  /** Hours in the water, 1 decimal. */
  hours: number
  /** Spot with the most sessions this month (ties: most minutes, then most recent). */
  favoriteSpotId: string | null
}

export function thisMonth(sessions: S[], now: Date | string): MonthSummary {
  const key = monthKey(toIso(now))
  const inMonth = sessions.filter((s) => monthKey(s.start_at) === key)
  const minutes = inMonth.reduce((a, s) => a + Math.max(0, s.duration_min), 0)
  return { sessions: inMonth.length, hours: round1(minutes / 60), favoriteSpotId: mostUsedSpot(inMonth) }
}

/** The spot the surfer logs most often (ties: most minutes, then most recent session). */
export function mostUsedSpot(sessions: S[]): string | null {
  const bySpot = new Map<string, { n: number; minutes: number; last: string }>()
  for (const s of sessions) {
    const g = bySpot.get(s.spot_id) ?? { n: 0, minutes: 0, last: '' }
    g.n += 1
    g.minutes += Math.max(0, s.duration_min)
    if (s.start_at > g.last) g.last = s.start_at
    bySpot.set(s.spot_id, g)
  }
  let best: [string, { n: number; minutes: number; last: string }] | null = null
  for (const entry of bySpot) {
    const [, g] = entry
    if (
      !best ||
      g.n > best[1].n ||
      (g.n === best[1].n && (g.minutes > best[1].minutes || (g.minutes === best[1].minutes && g.last > best[1].last)))
    ) {
      best = entry
    }
  }
  return best?.[0] ?? null
}

/** Number of sessions in the Paris month of `at` (for "Ta 8ᵉ session ce mois-ci"). */
export function sessionsInMonthOf(sessions: S[], at: string): number {
  const key = monthKey(at)
  return sessions.filter((s) => monthKey(s.start_at) === key).length
}

// --- Série (week streak) -----------------------------------------------------------------

export interface Streak {
  /** Consecutive weeks with a session, ending with the current or the previous week. */
  weeks: number
  /** Last 8 weeks, oldest first; the last item is the current week. */
  last8: boolean[]
}

export function weekStreak(sessions: S[], now: Date | string): Streak {
  const weeks = new Set(sessions.map((s) => weekIndex(s.start_at)))
  const current = weekIndex(toIso(now))
  // The current week isn't over: a streak still counts if it ended last week.
  let w = weeks.has(current) ? current : current - 1
  let n = 0
  while (weeks.has(w)) {
    n += 1
    w -= 1
  }
  const last8 = Array.from({ length: 8 }, (_, i) => weeks.has(current - 7 + i))
  return { weeks: n, last8 }
}

/** Longest run of consecutive weeks ever (badges never get locked again). */
export function longestWeekStreak(sessions: S[]): number {
  const weeks = [...new Set(sessions.map((s) => weekIndex(s.start_at)))].sort((a, b) => a - b)
  let best = 0
  let run = 0
  for (let i = 0; i < weeks.length; i++) {
    run = i > 0 && weeks[i] === weeks[i - 1] + 1 ? run + 1 : 1
    best = Math.max(best, run)
  }
  return best
}

// --- Meilleure session -------------------------------------------------------------------

/** Highest conditions rating; ties → the longest, then the most recent. null if none rated. */
export function bestSession<T extends S>(sessions: T[]): T | null {
  let best: T | null = null
  for (const s of sessions) {
    const r = s.conditions?.rating
    if (r == null) continue
    const br = best?.conditions?.rating ?? -Infinity
    if (
      !best ||
      r > br ||
      (r === br &&
        (s.duration_min > best.duration_min || (s.duration_min === best.duration_min && s.start_at > best.start_at)))
    ) {
      best = s
    }
  }
  return best
}

// --- Historique --------------------------------------------------------------------------

export interface MonthGroup<T> {
  key: string
  label: string
  sessions: T[]
}

/** Newest first, grouped by Paris month. */
export function groupByMonth<T extends S>(sessions: T[]): MonthGroup<T>[] {
  const sorted = [...sessions].sort((a, b) => b.start_at.localeCompare(a.start_at) || a.id.localeCompare(b.id))
  const groups: MonthGroup<T>[] = []
  for (const s of sorted) {
    const key = monthKey(s.start_at)
    let g = groups.at(-1)
    if (!g || g.key !== key) {
      g = { key, label: monthLabel(key), sessions: [] }
      groups.push(g)
    }
    g.sessions.push(s)
  }
  return groups
}

// --- Impact ------------------------------------------------------------------------------

export interface Impact {
  sessions: number
  spots: number
  /** Sessions outside the bathing-water monitoring season. */
  offSeason: number
  /** Number of pollution observations reported. */
  pollutionReports: number
  /** Sessions with at least one pollution reported. */
  sessionsWithPollution: number
}

export function impact(sessions: S[], season: Season = MONITORING_SEASON): Impact {
  return {
    sessions: sessions.length,
    spots: new Set(sessions.map((s) => s.spot_id)).size,
    offSeason: sessions.filter((s) => !inSeason(s.start_at, season)).length,
    pollutionReports: sessions.reduce((a, s) => a + (s.pollution?.length ?? 0), 0),
    sessionsWithPollution: sessions.filter((s) => (s.pollution?.length ?? 0) > 0).length,
  }
}

/** French ordinal: 1 → "1ᵉʳ" (or "1ʳᵉ" for a feminine noun), 12 → "12ᵉ". */
export function ordinalFr(n: number, feminine = false): string {
  return n === 1 ? (feminine ? '1ʳᵉ' : '1ᵉʳ') : `${n}ᵉ`
}

/** "1 session", "3 sessions" */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n > 1 ? many : one}`
}
