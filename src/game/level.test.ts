import { describe, expect, it } from 'vitest'
import type { PollutionType, Severity } from '../db/types'
import { buildLevel, COLS, MAX_BRICKS, REGION_TARGET, shortDate, summarizeSpots, type Report } from './level'

let n = 0
function rep(spot: string, type: PollutionType = 'dechets', severity: Severity = 1, p: Partial<Report> = {}): Report {
  n += 1
  const lat = spot === 'A' ? 43.48 : spot === 'B' ? 43.49 : 44.5 // C is far away
  return {
    spot_id: spot,
    spot_name: `Spot ${spot}`,
    spot_lat: lat,
    spot_lng: -1.56,
    start_at: new Date(Date.UTC(2026, 10, 1) + n * 3600_000).toISOString(),
    surfer: `u${n % 3}`,
    type,
    severity,
    ...p,
  }
}

describe('buildLevel', () => {
  it('one brick per report, hits from type and severity', () => {
    const r = [...Array(12)].map(() => rep('A'))
    r.push(rep('A', 'film_huileux', 1), rep('A', 'dechets', 3), rep('A', 'film_huileux', 2))
    const lvl = buildLevel(r, 'A')
    expect(lvl.kind).toBe('spot')
    expect(lvl.bricks).toHaveLength(15)
    const hits = lvl.bricks.map((b) => `${b.type}:${b.severity}:${b.hits}`)
    expect(hits).toContain('film_huileux:1:2')
    expect(hits).toContain('film_huileux:2:3')
    expect(hits).toContain('dechets:3:3')
  })

  it('picks the spot with the most reports when none is given', () => {
    const r = [...[...Array(13)].map(() => rep('B')), ...[...Array(20)].map(() => rep('A'))]
    expect(buildLevel(r, null).spot_id).toBe('A')
    expect(summarizeSpots(r)[0]).toMatchObject({ spot_id: 'A', reports: 20, surfers: 3 })
  })

  it('caps at 60 bricks, keeping the most recent', () => {
    const r = [...Array(80)].map((_, i) => rep('A', 'dechets', 1, { start_at: new Date(Date.UTC(2026, 0, 1 + i, 10)).toISOString() }))
    const lvl = buildLevel(r, 'A')
    expect(lvl.bricks).toHaveLength(MAX_BRICKS)
    expect(lvl.reports).toBe(80)
    const dates = new Set(lvl.bricks.map((b) => b.source.date))
    expect(dates.has(shortDate(r[0].start_at))).toBe(false) // oldest left out
  })

  it('tops up with the nearest spots when under 12, labelled region', () => {
    const r = [...[...Array(3)].map(() => rep('A')), ...[...Array(10)].map(() => rep('C')), ...[...Array(15)].map(() => rep('B'))]
    const lvl = buildLevel(r, 'A')
    expect(lvl.kind).toBe('region')
    expect(lvl.bricks).toHaveLength(REGION_TARGET)
    expect(lvl.reports).toBe(3)
    // B (1 km) is used before C (100 km)
    expect(lvl.bricks.filter((b) => b.source.spot_name === 'Spot B')).toHaveLength(15)
    expect(lvl.bricks.filter((b) => b.source.spot_name === 'Spot C')).toHaveLength(6)
  })

  it('a spot without reports uses the region around its position', () => {
    const r = [...Array(5)].map(() => rep('B'))
    const lvl = buildLevel(r, 'Z', { name: 'Nouveau spot', lat: 43.48, lng: -1.56 })
    expect(lvl).toMatchObject({ kind: 'region', spot_id: 'Z', spot_name: 'Nouveau spot', reports: 0 })
    expect(lvl.bricks).toHaveLength(5)
  })

  it('no data at all → sample level', () => {
    const lvl = buildLevel([], null)
    expect(lvl.kind).toBe('sample')
    expect(lvl.bricks.length).toBeGreaterThanOrEqual(24)
  })

  it('lays bricks out in rows of 8, grouped by type', () => {
    const r = [...[...Array(10)].map(() => rep('A', 'dechets')), ...[...Array(6)].map(() => rep('A', 'mousse'))]
    const { bricks, rows } = buildLevel(r, 'A')
    expect(bricks.every((b) => b.col < COLS)).toBe(true)
    // mousse rows come before dechets rows, and no row mixes them past half a row
    const mousseRows = new Set(bricks.filter((b) => b.type === 'mousse').map((b) => b.row))
    const dechetsRows = new Set(bricks.filter((b) => b.type === 'dechets').map((b) => b.row))
    expect(Math.max(...mousseRows)).toBeLessThan(Math.min(...dechetsRows))
    expect(rows).toBe(3)
  })

  it('formats the source date in Paris time', () => {
    expect(shortDate('2026-11-11T23:30:00Z')).toBe('12/11')
  })
})
