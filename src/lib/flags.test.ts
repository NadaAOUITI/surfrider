import { describe, expect, it } from 'vitest'
import { EMPTY_CROWD } from '../db/types'
import { computeFlags, explainFlag, isSilent, type FlagInput } from './flags'

const NOW = new Date('2026-12-04T12:00:00.000Z')
const HOSSEGOR = { lat: 43.671, lng: -1.443 }

function input(over: Partial<FlagInput> = {}): FlagInput {
  return {
    start_at: '2026-12-04T09:00:00.000Z',
    end_at: '2026-12-04T10:30:00.000Z',
    now: NOW,
    spot: HOSSEGOR,
    gps: HOSSEGOR,
    otherSessions: [],
    crowd: { ...EMPTY_CROWD },
    ...over,
  }
}

describe('computeFlags', () => {
  it('raises nothing for a normal session', () => {
    expect(computeFlags(input())).toEqual([])
  })

  it('end_before_start when end <= start', () => {
    expect(computeFlags(input({ end_at: '2026-12-04T08:00:00.000Z' }))).toContain('end_before_start')
    expect(computeFlags(input({ end_at: '2026-12-04T09:00:00.000Z' }))).toContain('end_before_start')
  })

  it('long_duration only above 5 h', () => {
    expect(computeFlags(input({ end_at: '2026-12-04T14:00:00.000Z' }))).not.toContain('long_duration')
    expect(computeFlags(input({ end_at: '2026-12-04T14:01:00.000Z' }))).toContain('long_duration')
  })

  it('future_start with a 1 minute tolerance', () => {
    expect(
      computeFlags(input({ start_at: '2026-12-04T12:00:30.000Z', end_at: '2026-12-04T13:00:00.000Z' })),
    ).not.toContain('future_start')
    expect(
      computeFlags(input({ start_at: '2026-12-04T13:00:00.000Z', end_at: '2026-12-04T14:00:00.000Z' })),
    ).toContain('future_start')
  })

  it('gps_far_from_spot beyond 2 km, and only when GPS is known', () => {
    const biarritz = { lat: 43.4836, lng: -1.5583 }
    expect(computeFlags(input({ gps: biarritz }))).toContain('gps_far_from_spot')
    expect(computeFlags(input({ gps: { lat: 43.68, lng: -1.443 } }))).not.toContain('gps_far_from_spot') // ~1 km
    expect(computeFlags(input({ gps: null }))).not.toContain('gps_far_from_spot')
  })

  it('possible_duplicate on overlap, not on touching sessions', () => {
    const overlapping = { start_at: '2026-12-04T10:00:00.000Z', end_at: '2026-12-04T11:00:00.000Z' }
    const touching = { start_at: '2026-12-04T10:30:00.000Z', end_at: '2026-12-04T11:00:00.000Z' }
    expect(computeFlags(input({ otherSessions: [overlapping] }))).toContain('possible_duplicate')
    expect(computeFlags(input({ otherSessions: [touching] }))).not.toContain('possible_duplicate')
  })

  it('crowd_outlier when any count > 500', () => {
    expect(computeFlags(input({ crowd: { ...EMPTY_CROWD, crowd_swimmers: 500 } }))).not.toContain('crowd_outlier')
    expect(computeFlags(input({ crowd: { ...EMPTY_CROWD, crowd_boats_sailing: 501 } }))).toContain('crowd_outlier')
  })
})

describe('explainFlag', () => {
  it('suggests end = start + usual duration for end_before_start', () => {
    const i = input({ end_at: '2026-12-04T08:00:00.000Z' })
    const fix = explainFlag('end_before_start', i, 90).fix
    expect(fix?.patch.end_at).toBe('2026-12-04T10:30:00.000Z')
    // Applying the fix clears the flag
    expect(computeFlags({ ...i, ...fix!.patch })).not.toContain('end_before_start')
  })

  it('future_start fix ends now and clears the flag', () => {
    const i = input({ start_at: '2026-12-04T15:00:00.000Z', end_at: '2026-12-04T16:00:00.000Z' })
    const fix = explainFlag('future_start', i, 90).fix!
    expect(computeFlags({ ...i, ...fix.patch })).toEqual([])
  })

  it('gps_far_from_spot is silent, the others are not', () => {
    expect(isSilent('gps_far_from_spot')).toBe(true)
    expect(isSilent('long_duration')).toBe(false)
  })
})
