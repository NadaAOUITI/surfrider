import { describe, expect, it } from 'vitest'
import type { HourPoint } from '../db/types'
import {
  angleDiff,
  closestHour,
  compass,
  conditionsSnapshot,
  dailySummaries,
  rainLast48h,
  rainWarning,
  surfRating,
  tideEvents,
  windType,
} from './surf'

const H = 3600_000
const T0 = Date.UTC(2026, 11, 4, 0, 0) // 2026-12-04 00:00 UTC

function hour(t: number, over: Partial<HourPoint> = {}): HourPoint {
  return {
    t,
    wave_height: 1.4,
    wave_period: 10,
    wave_direction: 300,
    swell_height: 1.2,
    swell_period: 11,
    swell_direction: 295,
    sea_temp: 14.5,
    sea_level: 0,
    wind_speed: 8,
    wind_gusts: 15,
    wind_direction: 100,
    precipitation: 0,
    ...over,
  }
}

describe('directions', () => {
  it('angleDiff wraps around 360', () => {
    expect(angleDiff(350, 10)).toBe(20)
    expect(angleDiff(10, 350)).toBe(20)
    expect(angleDiff(0, 180)).toBe(180)
    expect(angleDiff(470, 90)).toBe(20)
  })

  it('compass uses French letters', () => {
    expect(compass(0)).toBe('N')
    expect(compass(270)).toBe('O')
    expect(compass(292)).toBe('O') // NO sector starts at 292.5°
    expect(compass(300)).toBe('NO')
    expect(compass(225)).toBe('SO')
    expect(compass(359)).toBe('N')
    expect(compass(-90)).toBe('O')
  })
})

describe('windType (beach facing 280°, i.e. west)', () => {
  it('offshore when the wind comes from land (east)', () => {
    expect(windType(100, 280)).toBe('offshore')
    expect(windType(55, 280)).toBe('offshore') // 100 − 45
    expect(windType(145, 280)).toBe('offshore') // 100 + 45
  })
  it('onshore when the wind comes from the sea (west)', () => {
    expect(windType(280, 280)).toBe('onshore')
    expect(windType(325, 280)).toBe('onshore')
    expect(windType(235, 280)).toBe('onshore')
  })
  it('cross-shore otherwise', () => {
    expect(windType(10, 280)).toBe('cross') // north
    expect(windType(190, 280)).toBe('cross') // south
  })
  it('handles the 0/360 boundary (beach facing 330°)', () => {
    expect(windType(150, 330)).toBe('offshore')
    expect(windType(10, 330)).toBe('onshore')
  })
})

describe('tideEvents', () => {
  // Semi-diurnal tide, period 12 h 25, high water at T0 + 3 h.
  const PERIOD = 12.42 * H
  const HIGH_AT = T0 + 3 * H
  const series = Array.from({ length: 48 }, (_, i) => {
    const t = T0 + i * H
    return { t, level: 1.8 * Math.cos((2 * Math.PI * (t - HIGH_AT)) / PERIOD) }
  })

  it('finds highs and lows within ~15 min of the true times', () => {
    const { events } = tideEvents(series, T0)
    const highs = events.filter((e) => e.type === 'high')
    const lows = events.filter((e) => e.type === 'low')
    expect(Math.abs(highs[0].t - HIGH_AT)).toBeLessThan(15 * 60_000)
    expect(Math.abs(lows[0].t - (HIGH_AT + PERIOD / 2))).toBeLessThan(15 * 60_000)
    expect(Math.abs(highs[1].t - (HIGH_AT + PERIOD))).toBeLessThan(15 * 60_000)
  })

  it('rising before high water, falling after', () => {
    expect(tideEvents(series, T0 + 1 * H).trend).toBe('montante')
    const after = tideEvents(series, T0 + 5 * H)
    expect(after.trend).toBe('descendante')
    expect(after.nextLow! < after.nextHigh!).toBe(true)
  })

  it('returns nulls for an empty series', () => {
    expect(tideEvents([], T0)).toEqual({ events: [], nextHigh: null, nextLow: null, trend: null })
  })
})

describe('surfRating (beach facing 280°)', () => {
  const ids = (r: ReturnType<typeof surfRating>) => r!.rules.filter((x) => x.applied).map((x) => x.id)

  it('5/5 for 1.5 m at 13 s with offshore wind', () => {
    const r = surfRating({ swell_height: 1.5, swell_period: 13, wind_speed: 20, wind_direction: 100 }, 280)
    expect(r!.score).toBe(5)
    expect(r!.label).toBe('Bon')
    expect(ids(r)).toEqual(['swell_size', 'period_9', 'period_12', 'wind_good'])
  })

  it('light onshore wind still counts as good wind (< 12 km/h)', () => {
    const r = surfRating({ swell_height: 1, swell_period: 10, wind_speed: 8, wind_direction: 280 }, 280)
    expect(r!.score).toBe(4)
  })

  it('3/5 "Moyen" with a short period swell and side-shore wind', () => {
    const r = surfRating({ swell_height: 1, swell_period: 9, wind_speed: 18, wind_direction: 10 }, 280)
    expect(r!.score).toBe(3)
    expect(r!.label).toBe('Moyen')
  })

  it('strong onshore wind removes a point, clamped at 1', () => {
    const r = surfRating({ swell_height: 3.5, swell_period: 7, wind_speed: 35, wind_direction: 280 }, 280)
    expect(ids(r)).toEqual(['onshore_strong'])
    expect(r!.score).toBe(1)
    expect(r!.label).toBe('Faible')
  })

  it('boundaries: 0.6 m and 2.5 m are in range', () => {
    expect(ids(surfRating({ swell_height: 0.6, swell_period: 5, wind_speed: 20, wind_direction: 10 }, 280))).toEqual(['swell_size'])
    expect(ids(surfRating({ swell_height: 2.5, swell_period: 5, wind_speed: 20, wind_direction: 10 }, 280))).toEqual(['swell_size'])
    expect(ids(surfRating({ swell_height: 2.6, swell_period: 5, wind_speed: 20, wind_direction: 10 }, 280))).toEqual([])
  })

  it('null without swell data', () => {
    expect(surfRating({ swell_height: null, swell_period: null, wind_speed: 10, wind_direction: 0 }, 280)).toBeNull()
  })
})

describe('rain', () => {
  const now = T0 + 48 * H
  const hours = Array.from({ length: 72 }, (_, i) => ({ t: T0 + i * H, precipitation: 0.5 }))

  it('sums only the past 48 h', () => {
    expect(rainLast48h(hours, now)).toBe(24) // 48 × 0.5; future hours ignored
  })

  it('thresholds: < 10 none, ≥ 10 orange, ≥ 20 red', () => {
    expect(rainWarning(9.9)).toBeNull()
    expect(rainWarning(10)!.level).toBe('orange')
    expect(rainWarning(19.9)!.level).toBe('orange')
    expect(rainWarning(20)!.level).toBe('red')
    expect(rainWarning(20)!.message).toContain('risque élevé')
    expect(rainWarning(10)!.message).toContain('pas une mesure officielle')
  })
})

describe('closestHour / snapshot / daily', () => {
  const hours = Array.from({ length: 24 * 6 }, (_, i) => hour(T0 + i * H, { sea_level: Math.sin(i / 2), precipitation: i < 48 ? 0.3 : 0 }))

  it('closestHour within 90 min, else null', () => {
    expect(closestHour(hours, T0 + 10 * H + 20 * 60_000)!.t).toBe(T0 + 10 * H)
    expect(closestHour(hours, T0 - 3 * H)).toBeNull()
  })

  it('builds a session snapshot', () => {
    const snap = conditionsSnapshot({ hours, fetched_at: T0 }, 280, T0 + 50 * H + 10 * 60_000)!
    expect(snap.swell_height).toBe(1.2)
    expect(snap.wind_type).toBe('offshore')
    expect(snap.rating).toBe(4) // size + period ≥ 9 + offshore
    // window [02:10, 50:10) contains hours 3..47 that have rain: 45 × 0.3
    expect(snap.rain_48h_mm).toBeCloseTo(13.5, 5)
    expect(snap.tide_trend).not.toBeNull()
    expect(snap.forecast_time).toBe(new Date(T0 + 50 * H).toISOString())
  })

  it('snapshot is null outside the forecast', () => {
    expect(conditionsSnapshot({ hours, fetched_at: T0 }, 280, T0 + 30 * 24 * H)).toBeNull()
  })

  it('3 daily summaries after today', () => {
    const days = dailySummaries(hours, 280, T0 + 12 * H)
    expect(days).toHaveLength(3)
    expect(days[0].maxSwell).toBe(1.2)
    expect(days[0].avgWind).toBe(8)
    expect(days[0].bestRating).toBe(4)
  })
})
