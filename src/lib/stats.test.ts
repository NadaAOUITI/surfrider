import { describe, expect, it } from 'vitest'
import type { SessionConditions } from '../db/types'
import {
  activeSurfers,
  applyFilters,
  averageDuration,
  byMonth,
  byPollutionType,
  byProduct,
  exposureBySpot,
  flaggedSessions,
  inSeason,
  monthSeasonCoverage,
  offSeasonShare,
  pct,
  pollutionRate,
  rainVsDry,
  seasonLabel,
  totalExposureHours,
  type DashSession,
} from './stats'

const cond = (rain: number | null): SessionConditions => ({
  wave_height: 1.2, wave_period: 10, wave_direction: 290, swell_height: 1.1, swell_period: 11, swell_direction: 290,
  wind_speed: 10, wind_gusts: 15, wind_direction: 90, wind_type: 'offshore', tide_trend: 'montante', sea_temp: 15,
  rain_48h_mm: rain, rating: 4, source: 'open-meteo', forecast_time: '2026-01-10T10:00:00.000Z', fetched_at: '2026-01-10T09:30:00.000Z',
})

let n = 0
function session(p: Partial<DashSession> & { start_at: string }): DashSession {
  n++
  return {
    id: `s${n}`, surfer_pseudo: 'S-a', activity: 'surf', spot_id: 'A', spot_name: 'Spot A', spot_city: 'Ville', spot_lat: 43.5, spot_lng: -1.5,
    end_at: new Date(Date.parse(p.start_at) + 60 * 60_000).toISOString(), duration_min: 60, mode: 'manual',
    crowd_swimmers: 0, crowd_watersports: 0, crowd_boats_fishing: 0, crowd_boats_leisure: 0, crowd_boats_sailing: 0,
    products: [], pollution: [], flags: [], conditions: cond(0), is_demo: false, created_at: p.start_at,
    ...p,
  }
}

// Fixture: 8 sessions, Paris time = UTC+1 in winter, UTC+2 in summer.
const winter1 = session({ id: 'w1', start_at: '2026-01-10T09:00:00Z', end_at: '2026-01-10T10:30:00Z', conditions: cond(15), pollution: [{ type: 'mousse', severity: 2 }, { type: 'dechets', severity: 1 }], products: ['creme_hydratante'] })
const winter1dup = session({ ...winter1, id: 'w1-dup' }) // exact duplicate, different id
const summer1 = session({ id: 'su1', start_at: '2026-07-20T08:00:00Z', end_at: '2026-07-20T10:00:00Z', surfer_pseudo: 'S-b', spot_id: 'B', spot_name: 'Spot B', products: ['creme_solaire', 'creme_solaire'], is_demo: true })
const summer2 = session({ id: 'su2', start_at: '2026-08-02T16:00:00Z', end_at: '2026-08-02T16:45:00Z', surfer_pseudo: 'S-c', spot_id: 'B', spot_name: 'Spot B', activity: 'bodyboard', pollution: [{ type: 'dechets', severity: 3 }], conditions: cond(2) })
const backwards = session({ id: 'bad1', start_at: '2026-03-05T10:00:00Z', end_at: '2026-03-05T09:00:00Z', duration_min: -60, flags: ['end_before_start'], conditions: null })
const noEnd = session({ id: 'bad2', start_at: '2026-10-01T10:00:00Z', end_at: null, duration_min: null, flags: ['missing_end'] })
const zero = session({ id: 'bad3', start_at: '2026-04-01T10:00:00Z', end_at: '2026-04-01T10:00:00Z', duration_min: 0 })
const long = session({ id: 'long', start_at: '2026-09-14T06:00:00Z', end_at: '2026-09-14T17:00:00Z', duration_min: 660, flags: ['long_duration'] })
const all = [winter1, winter1dup, summer1, summer2, backwards, noEnd, zero, long]

describe('season', () => {
  it('uses Paris local dates, bounds inclusive', () => {
    expect(inSeason('2026-06-14T21:59:00Z')).toBe(false) // 23:59 on 14 June in Paris
    expect(inSeason('2026-06-14T22:00:00Z')).toBe(true) // 00:00 on 15 June in Paris
    expect(inSeason('2026-09-15T21:00:00Z')).toBe(true)
    expect(inSeason('2026-09-15T22:30:00Z')).toBe(false) // 16 Sept 00:30 in Paris
  })
  it('supports a season wrapping the new year', () => {
    const winter = { start: { month: 11, day: 1 }, end: { month: 3, day: 31 } }
    expect(inSeason('2026-01-10T12:00:00Z', winter)).toBe(true)
    expect(inSeason('2026-07-10T12:00:00Z', winter)).toBe(false)
  })
  it('labels in French', () => {
    expect(seasonLabel()).toBe('15 juin – 15 septembre')
  })
  it('gives month coverage for shading', () => {
    expect(monthSeasonCoverage('2026-07')).toEqual({ from: 0, to: 1 })
    expect(monthSeasonCoverage('2026-06')).toEqual({ from: 14 / 30, to: 1 })
    expect(monthSeasonCoverage('2026-09')).toEqual({ from: 0, to: 15 / 30 })
    expect(monthSeasonCoverage('2026-01')).toBeNull()
  })
})

describe('totalExposureHours', () => {
  it('sums valid durations only and explains exclusions', () => {
    const r = totalExposureHours(all)
    // 90 + 90 (duplicate counted: flagged data stays in) + 120 + 45 + 660 = 1005 min
    expect(r.minutes).toBe(1005)
    expect(r.hours).toBe(16.8)
    expect(r.usedIds).toEqual(['w1', 'w1-dup', 'su1', 'su2', 'long'])
    expect(r.excluded).toEqual([
      { id: 'bad1', reason: 'end_before_start' },
      { id: 'bad2', reason: 'missing_end' },
      { id: 'bad3', reason: 'zero_duration' },
    ])
  })
  it('handles an empty list', () => {
    expect(totalExposureHours([])).toEqual({ hours: 0, minutes: 0, usedIds: [], excluded: [] })
  })
})

describe('key figures', () => {
  it('average duration over valid sessions', () => {
    expect(averageDuration(all)).toEqual({ minutes: 201, n: 5 })
    expect(averageDuration([noEnd])).toEqual({ minutes: null, n: 0 })
  })
  it('counts distinct pseudonyms', () => {
    expect(activeSurfers(all)).toBe(3)
  })
  it('pollution rate', () => {
    expect(pollutionRate(all)).toEqual({ part: 3, total: 8, pct: 37.5 })
    expect(pollutionRate([]).pct).toBeNull()
  })
  it('off-season share of sessions and hours', () => {
    const r = offSeasonShare(all)
    // in season: su1, su2, long → 5 of 8 off season
    expect(r.sessions).toEqual({ part: 5, total: 8, pct: 62.5 })
    // off-season valid minutes: 90 + 90 = 180 of 1005
    expect(r.hours.part).toBe(3)
    expect(r.hours.total).toBe(16.8)
    expect(r.hours.pct).toBe(17.9)
  })
  it('flagged sessions, a null end counts even without the flag', () => {
    const r = flaggedSessions([...all, session({ id: 'x', start_at: '2026-02-01T10:00:00Z', end_at: null })])
    expect(r.count).toBe(4)
    expect(r.byFlag).toEqual([
      { flag: 'missing_end', count: 2 },
      { flag: 'end_before_start', count: 1 },
      { flag: 'long_duration', count: 1 },
    ])
  })
  it('pct rounds to 1 decimal', () => {
    expect(pct(1, 3)).toBe(33.3)
    expect(pct(1, 0)).toBeNull()
  })
})

describe('rainVsDry', () => {
  it('splits on the threshold and counts sessions without conditions', () => {
    const r = rainVsDry(all)
    // wet (≥10 mm): w1, w1-dup — both polluted. dry: su2 (polluted), noEnd, zero, long, su1 → 1/5
    expect(r.wet).toEqual({ part: 2, total: 2, pct: 100 })
    expect(r.dry).toEqual({ part: 1, total: 5, pct: 20 })
    expect(r.excluded).toBe(1) // backwards has no conditions
  })
  it('treats exactly the threshold as wet and a null rain as excluded', () => {
    const r = rainVsDry([session({ start_at: '2026-01-01T10:00:00Z', conditions: cond(10) }), session({ start_at: '2026-01-02T10:00:00Z', conditions: cond(null) })])
    expect(r.wet.total).toBe(1)
    expect(r.excluded).toBe(1)
  })
})

describe('breakdowns', () => {
  it('byMonth fills gaps and uses Paris months', () => {
    const r = byMonth([winter1, summer1, session({ start_at: '2026-02-28T23:30:00Z' })]) // 1 March 00:30 in Paris
    expect(r.map((m) => m.month)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07'])
    expect(r.map((m) => m.count)).toEqual([1, 0, 1, 0, 0, 0, 1])
    expect(r[0].hours).toBe(1.5)
    expect(byMonth([])).toEqual([])
  })
  it('byPollutionType counts sessions, not observations', () => {
    expect(byPollutionType(all)).toEqual([
      { key: 'dechets', count: 3 },
      { key: 'mousse', count: 2 },
    ])
  })
  it('byProduct counts a product once per session', () => {
    expect(byProduct(all)).toEqual([
      { key: 'creme_hydratante', count: 2 },
      { key: 'creme_solaire', count: 1 },
    ])
  })
  it('exposureBySpot', () => {
    const r = exposureBySpot(all)
    expect(r.map((s) => [s.spot_id, s.sessions, s.hours])).toEqual([
      ['A', 6, 14],
      ['B', 2, 2.8],
    ])
    expect(r[1].pollution).toEqual({ part: 1, total: 2, pct: 50 })
    expect(r[0].topPollution[0]).toEqual({ key: 'dechets', count: 2 })
  })
})

describe('applyFilters', () => {
  const base = { from: null, to: null, spotIds: [], activities: [], includeDemo: true }
  it('no filter keeps everything', () => {
    expect(applyFilters(all, base)).toHaveLength(8)
  })
  it('demo toggle, spots, activities, period', () => {
    expect(applyFilters(all, { ...base, includeDemo: false }).map((s) => s.id)).not.toContain('su1')
    expect(applyFilters(all, { ...base, spotIds: ['B'] }).map((s) => s.id)).toEqual(['su1', 'su2'])
    expect(applyFilters(all, { ...base, activities: ['bodyboard'] }).map((s) => s.id)).toEqual(['su2'])
    expect(applyFilters(all, { ...base, from: '2026-07-01T00:00:00Z', to: '2026-08-31T23:59:59Z' }).map((s) => s.id)).toEqual(['su1', 'su2'])
  })
})
