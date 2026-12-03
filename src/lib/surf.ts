// Pure surf-condition logic: no network, no DB, no Date.now() (time is passed in).
// Unit-tested in surf.test.ts.

import type { HourPoint, SessionConditions, TideTrend, WindType } from '../db/types'

// ---------------------------------------------------------------------------
// Directions
// ---------------------------------------------------------------------------

/** Smallest absolute angle between two bearings, 0–180. */
export function angleDiff(a: number, b: number): number {
  const d = (((a - b) % 360) + 360) % 360
  return d > 180 ? 360 - d : d
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] as const

/** French 8-point compass letters for a bearing ("O" = ouest). */
export function compass(deg: number): (typeof COMPASS)[number] {
  return COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]
}

// ---------------------------------------------------------------------------
// Wind type
// ---------------------------------------------------------------------------

/**
 * windDirFrom: where the wind comes FROM (meteorological convention).
 * facingDeg: direction the beach faces toward the sea.
 * Offshore = blows from land to sea (from facing + 180 ± 45°).
 * Onshore  = blows from the sea (from facing ± 45°).
 */
export function windType(windDirFrom: number, facingDeg: number): WindType {
  if (angleDiff(windDirFrom, facingDeg + 180) <= 45) return 'offshore'
  if (angleDiff(windDirFrom, facingDeg) <= 45) return 'onshore'
  return 'cross'
}

export const WIND_TYPE_LABELS: Record<WindType, string> = {
  offshore: 'Offshore',
  onshore: 'Onshore',
  cross: 'Side-shore',
}

// ---------------------------------------------------------------------------
// Tide
// ---------------------------------------------------------------------------

export interface TidePoint {
  t: number // epoch ms
  level: number
}

export interface TideEvent {
  type: 'high' | 'low'
  t: number
}

export interface TideInfo {
  events: TideEvent[]
  nextHigh: number | null
  nextLow: number | null
  trend: TideTrend | null
}

/**
 * Local maxima (pleine mer) and minima (basse mer) of an hourly sea-level series.
 * Event times are refined with a parabola through the 3 points around the
 * extremum, so they are not stuck on the hour.
 */
export function tideEvents(series: TidePoint[], now: number): TideInfo {
  const pts = series.filter((p) => Number.isFinite(p.level))
  const events: TideEvent[] = []
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]]
    const isHigh = b.level > a.level && b.level >= c.level
    const isLow = b.level < a.level && b.level <= c.level
    if (!isHigh && !isLow) continue
    const denom = a.level - 2 * b.level + c.level
    const shift = denom === 0 ? 0 : Math.max(-0.5, Math.min(0.5, (0.5 * (a.level - c.level)) / denom))
    events.push({ type: isHigh ? 'high' : 'low', t: b.t + shift * (c.t - b.t) })
  }

  const upcoming = events.filter((e) => e.t > now)
  const nextHigh = upcoming.find((e) => e.type === 'high')?.t ?? null
  const nextLow = upcoming.find((e) => e.type === 'low')?.t ?? null

  let trend: TideTrend | null = null
  if (upcoming.length > 0) {
    trend = upcoming[0].type === 'high' ? 'montante' : 'descendante'
  } else {
    // No extremum ahead in the series: fall back to the local slope.
    const after = pts.findIndex((p) => p.t > now)
    if (after > 0) trend = pts[after].level >= pts[after - 1].level ? 'montante' : 'descendante'
  }
  return { events, nextHigh, nextLow, trend }
}

// ---------------------------------------------------------------------------
// Rating
// ---------------------------------------------------------------------------

export type RatingRuleId = 'swell_size' | 'period_9' | 'period_12' | 'wind_good' | 'onshore_strong'

export interface RatingRule {
  id: RatingRuleId
  label: string
  points: number
  applied: boolean
}

export interface SurfRating {
  score: number // 1–5
  label: 'Bon' | 'Moyen' | 'Faible'
  rules: RatingRule[]
}

/** Rule texts, in order, as shown in "Comment est calculée cette note ?". */
export const RATING_RULES: ReadonlyArray<Omit<RatingRule, 'applied'>> = [
  { id: 'swell_size', label: 'Houle entre 0,6 m et 2,5 m', points: 1 },
  { id: 'period_9', label: 'Période de houle ≥ 9 s', points: 1 },
  { id: 'period_12', label: 'Période de houle ≥ 12 s', points: 1 },
  { id: 'wind_good', label: 'Vent offshore ou vent < 12 km/h', points: 1 },
  { id: 'onshore_strong', label: 'Vent onshore > 25 km/h', points: -1 },
]

export function ratingLabel(score: number): SurfRating['label'] {
  return score >= 4 ? 'Bon' : score === 3 ? 'Moyen' : 'Faible'
}

/**
 * Start at 1, add the points of every rule that applies, clamp to 1–5.
 * Returns null when there is no swell data (marine data unavailable).
 */
export function surfRating(
  hour: Pick<HourPoint, 'swell_height' | 'swell_period' | 'wind_speed' | 'wind_direction'>,
  facingDeg: number,
): SurfRating | null {
  const { swell_height: h, swell_period: p, wind_speed: w, wind_direction: wd } = hour
  if (h == null) return null
  const type = wd != null ? windType(wd, facingDeg) : null

  const applies: Record<RatingRuleId, boolean> = {
    swell_size: h >= 0.6 && h <= 2.5,
    period_9: p != null && p >= 9,
    period_12: p != null && p >= 12,
    wind_good: type === 'offshore' || (w != null && w < 12),
    onshore_strong: type === 'onshore' && w != null && w > 25,
  }
  const rules = RATING_RULES.map((r) => ({ ...r, applied: applies[r.id] }))
  const raw = rules.reduce((sum, r) => sum + (r.applied ? r.points : 0), 1)
  const score = Math.max(1, Math.min(5, raw))
  return { score, label: ratingLabel(score), rules }
}

// ---------------------------------------------------------------------------
// Rain warning
// ---------------------------------------------------------------------------

export interface RainWarning {
  level: 'orange' | 'red'
  mm: number
  message: string
}

/** Sum of precipitation over [now − 48 h, now). Missing values count as 0. */
export function rainLast48h(hours: Pick<HourPoint, 't' | 'precipitation'>[], now: number): number {
  const from = now - 48 * 3600_000
  const sum = hours
    .filter((h) => h.t >= from && h.t < now)
    .reduce((acc, h) => acc + (h.precipitation ?? 0), 0)
  return Math.round(sum * 10) / 10
}

export function rainWarning(precipLast48hMm: number): RainWarning | null {
  if (precipLast48hMm >= 20) {
    return {
      level: 'red',
      mm: precipLast48hMm,
      message:
        'Pluie importante ces dernières 48 h : risque élevé de pollution de l’eau (ruissellement, rejets). Indication, pas une mesure officielle.',
    }
  }
  if (precipLast48hMm >= 10) {
    return {
      level: 'orange',
      mm: precipLast48hMm,
      message:
        'Pluie importante ces dernières 48 h : risque de pollution de l’eau (ruissellement, rejets). Indication, pas une mesure officielle.',
    }
  }
  return null
}

// ---------------------------------------------------------------------------
// Picking hours
// ---------------------------------------------------------------------------

/** Hour point closest to `t`, or null if none within `maxGapMin`. */
export function closestHour<T extends { t: number }>(hours: T[], t: number, maxGapMin = 90): T | null {
  let best: T | null = null
  for (const h of hours) if (!best || Math.abs(h.t - t) < Math.abs(best.t - t)) best = h
  return best && Math.abs(best.t - t) <= maxGapMin * 60_000 ? best : null
}

/** Local calendar day key "YYYY-MM-DD" (device time zone). */
export function dayKey(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export interface DaySummary {
  day: string // YYYY-MM-DD
  bestRating: number | null
  maxSwell: number | null
  avgWind: number | null
}

/** Daily summaries for the `count` days after the day of `now`. */
export function dailySummaries(hours: HourPoint[], facingDeg: number, now: number, count = 3): DaySummary[] {
  const today = dayKey(now)
  const byDay = new Map<string, HourPoint[]>()
  for (const h of hours) {
    const k = dayKey(h.t)
    if (k <= today) continue
    if (!byDay.has(k)) byDay.set(k, [])
    byDay.get(k)!.push(h)
  }
  const max = (xs: number[]) => (xs.length ? Math.max(...xs) : null)
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, count)
    .map(([day, hs]) => {
      // Rate daylight hours only (7h–20h): nobody surfs the 3 a.m. swell.
      const daylight = hs.filter((h) => {
        const hr = new Date(h.t).getHours()
        return hr >= 7 && hr <= 20
      })
      const ratings = daylight.map((h) => surfRating(h, facingDeg)?.score).filter((x): x is number => x != null)
      const swells = hs.map((h) => h.swell_height).filter((x): x is number => x != null)
      const winds = hs.map((h) => h.wind_speed).filter((x): x is number => x != null)
      return {
        day,
        bestRating: max(ratings),
        maxSwell: max(swells),
        avgWind: winds.length ? Math.round(winds.reduce((a, b) => a + b, 0) / winds.length) : null,
      }
    })
}

/** Sea-level series usable by tideEvents. */
export function seaLevelSeries(hours: HourPoint[]): TidePoint[] {
  return hours.filter((h) => h.sea_level != null).map((h) => ({ t: h.t, level: h.sea_level! }))
}

export interface ConditionsNow {
  /** Forecast hour closest to now (null if the cache doesn't cover now). */
  hour: HourPoint | null
  rating: SurfRating | null
  wind: WindType | null
  tide: TideInfo
  rainMm: number
  rain: RainWarning | null
}

export function conditionsNow(hours: HourPoint[], facingDeg: number, now: number): ConditionsNow {
  const hour = closestHour(hours, now, 60)
  const rainMm = rainLast48h(hours, now)
  return {
    hour,
    rating: hour ? surfRating(hour, facingDeg) : null,
    wind: hour?.wind_direction != null ? windType(hour.wind_direction, facingDeg) : null,
    tide: tideEvents(seaLevelSeries(hours), now),
    rainMm,
    rain: rainWarning(rainMm),
  }
}

// ---------------------------------------------------------------------------
// Session snapshot
// ---------------------------------------------------------------------------

/** Conditions at `startAt` for a session, or null if the forecast doesn't cover it. */
export function conditionsSnapshot(
  forecast: { hours: HourPoint[]; fetched_at: number },
  facingDeg: number,
  startAt: number,
): SessionConditions | null {
  const h = closestHour(forecast.hours, startAt)
  if (!h) return null
  if (h.swell_height == null && h.wave_height == null && h.wind_speed == null) return null
  const tide = tideEvents(seaLevelSeries(forecast.hours), startAt)
  return {
    wave_height: h.wave_height,
    wave_period: h.wave_period,
    wave_direction: h.wave_direction,
    swell_height: h.swell_height,
    swell_period: h.swell_period,
    swell_direction: h.swell_direction,
    wind_speed: h.wind_speed,
    wind_gusts: h.wind_gusts,
    wind_direction: h.wind_direction,
    wind_type: h.wind_direction != null ? windType(h.wind_direction, facingDeg) : null,
    tide_trend: tide.trend,
    sea_temp: h.sea_temp,
    rain_48h_mm: rainLast48h(forecast.hours, startAt),
    rating: surfRating(h, facingDeg)?.score ?? null,
    source: 'open-meteo',
    forecast_time: new Date(h.t).toISOString(),
    fetched_at: new Date(forecast.fetched_at).toISOString(),
  }
}
