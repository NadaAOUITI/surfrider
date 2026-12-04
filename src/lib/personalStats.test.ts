import { describe, expect, it } from 'vitest'
import type { PollutionObservation, Session, SessionConditions } from '../db/types'
import { computeBadges, newBadges } from './badges'
import {
  bestSession,
  groupByMonth,
  impact,
  longestWeekStreak,
  monthKey,
  mostUsedSpot,
  ordinalFr,
  sessionsInMonthOf,
  thisMonth,
  weekIndex,
  weekStreak,
} from './personalStats'

let n = 0
type T = Pick<Session, 'id' | 'spot_id' | 'start_at' | 'duration_min' | 'pollution' | 'conditions'>
function ses(start_at: string, p: Partial<T> = {}): T {
  n += 1
  return { id: `s${String(n).padStart(3, '0')}`, spot_id: 'A', start_at, duration_min: 60, pollution: [], conditions: null, ...p }
}
const rated = (rating: number | null): SessionConditions =>
  ({ rating, swell_height: 1.2, swell_period: 11, wind_type: 'offshore' }) as SessionConditions
const dechets: PollutionObservation = { type: 'dechets', severity: 2 }

// Calendar used below: 2026-12-28 is a Monday, 2027-01-03 a Sunday (ISO week 53 of 2026),
// 2027-01-04 a Monday. Times are UTC; Paris is UTC+1 in winter.

describe('weekIndex', () => {
  it('keeps the ISO week that spans the new year together', () => {
    expect(weekIndex('2026-12-28T10:00:00Z')).toBe(weekIndex('2027-01-03T10:00:00Z'))
    expect(weekIndex('2027-01-04T10:00:00Z')).toBe(weekIndex('2027-01-03T10:00:00Z') + 1)
    expect(weekIndex('2026-12-27T10:00:00Z')).toBe(weekIndex('2026-12-28T10:00:00Z') - 1)
  })

  it('reads the week in Paris time', () => {
    // Sunday 23:30 Paris → still the week of 21 Dec
    expect(weekIndex('2026-12-27T22:30:00Z')).toBe(weekIndex('2026-12-21T12:00:00Z'))
    // Monday 00:30 Paris (Sunday 23:30 UTC) → already the week of 28 Dec
    expect(weekIndex('2026-12-27T23:30:00Z')).toBe(weekIndex('2026-12-28T12:00:00Z'))
  })
})

describe('weekStreak', () => {
  const run = [
    ses('2026-12-16T10:00:00Z'), // week of 14 Dec
    ses('2026-12-23T10:00:00Z'), // week of 21 Dec
    ses('2026-12-30T10:00:00Z'), // week of 28 Dec (ISO week 53)
    ses('2027-01-02T10:00:00Z'), // same week, counted once
    ses('2027-01-05T10:00:00Z'), // week of 4 Jan 2027
  ]

  it('counts consecutive weeks across the year boundary', () => {
    expect(weekStreak(run, '2027-01-07T12:00:00Z').weeks).toBe(4)
  })

  it('still counts when the streak ended last week (current week not over)', () => {
    expect(weekStreak(run, '2027-01-12T12:00:00Z').weeks).toBe(4)
  })

  it('is broken after a full week without session', () => {
    expect(weekStreak(run, '2027-01-19T12:00:00Z').weeks).toBe(0)
  })

  it('stops at a gap', () => {
    const gap = [ses('2026-12-02T10:00:00Z'), ses('2026-12-16T10:00:00Z'), ses('2026-12-23T10:00:00Z')]
    expect(weekStreak(gap, '2026-12-24T12:00:00Z').weeks).toBe(2)
  })

  it('handles Monday 00:30 Paris as the new week', () => {
    // previous session on Sunday evening, "now" is Monday just after midnight Paris
    const s = [ses('2027-01-03T20:00:00Z')]
    const now = '2027-01-03T23:30:00Z' // Monday 4 Jan 00:30 Paris
    expect(weekStreak(s, now).weeks).toBe(1)
    expect(weekStreak(s, now).last8).toEqual([false, false, false, false, false, false, true, false])
  })

  it('returns 8 dots, oldest first, the last one being the current week', () => {
    const { last8 } = weekStreak(run, '2027-01-07T12:00:00Z')
    expect(last8).toEqual([false, false, false, false, true, true, true, true])
  })

  it('is 0 without sessions', () => {
    expect(weekStreak([], '2027-01-07T12:00:00Z')).toEqual({ weeks: 0, last8: Array(8).fill(false) })
  })

  it('longest streak ever', () => {
    expect(longestWeekStreak(run)).toBe(4)
    expect(longestWeekStreak([...run, ses('2027-03-01T10:00:00Z')])).toBe(4)
    expect(longestWeekStreak([])).toBe(0)
  })
})

describe('thisMonth', () => {
  it('sums sessions and hours (1 decimal) of the current Paris month', () => {
    const s = [
      ses('2026-12-02T10:00:00Z', { duration_min: 90, spot_id: 'A' }),
      ses('2026-12-10T10:00:00Z', { duration_min: 45, spot_id: 'B' }),
      ses('2026-11-30T23:30:00Z', { duration_min: 60, spot_id: 'B' }), // 1 Dec 00:30 in Paris
      ses('2026-11-30T10:00:00Z', { duration_min: 300, spot_id: 'A' }), // November
    ]
    const m = thisMonth(s, '2026-12-15T12:00:00Z')
    expect(m.sessions).toBe(3)
    expect(m.hours).toBe(3.3) // 195 min = 3.25 h
    expect(m.favoriteSpotId).toBe('B')
  })

  it('is empty when nothing this month', () => {
    expect(thisMonth([ses('2026-10-01T10:00:00Z')], '2026-12-15T12:00:00Z')).toEqual({
      sessions: 0,
      hours: 0,
      favoriteSpotId: null,
    })
  })

  it('favourite spot ties: most minutes, then most recent', () => {
    expect(
      mostUsedSpot([ses('2026-12-01T10:00:00Z', { spot_id: 'A', duration_min: 60 }), ses('2026-12-02T10:00:00Z', { spot_id: 'B', duration_min: 90 })]),
    ).toBe('B')
    expect(
      mostUsedSpot([ses('2026-12-03T10:00:00Z', { spot_id: 'A' }), ses('2026-12-02T10:00:00Z', { spot_id: 'B' })]),
    ).toBe('A')
    expect(mostUsedSpot([])).toBeNull()
  })

  it('counts sessions in the month of a date', () => {
    const s = [ses('2026-12-02T10:00:00Z'), ses('2026-12-20T10:00:00Z'), ses('2026-11-02T10:00:00Z')]
    expect(sessionsInMonthOf(s, '2026-12-25T10:00:00Z')).toBe(2)
    expect(monthKey('2026-12-31T23:30:00Z')).toBe('2027-01')
  })
})

describe('bestSession', () => {
  it('highest rating, ties broken by the longest', () => {
    const a = ses('2026-12-01T10:00:00Z', { conditions: rated(4), duration_min: 60 })
    const b = ses('2026-12-02T10:00:00Z', { conditions: rated(4), duration_min: 120 })
    const c = ses('2026-12-03T10:00:00Z', { conditions: rated(3), duration_min: 300 })
    const d = ses('2026-12-04T10:00:00Z', { conditions: null, duration_min: 400 })
    expect(bestSession([a, b, c, d])?.id).toBe(b.id)
  })

  it('null when no session has a rating', () => {
    expect(bestSession([ses('2026-12-01T10:00:00Z'), ses('2026-12-02T10:00:00Z', { conditions: rated(null) })])).toBeNull()
  })
})

describe('groupByMonth', () => {
  it('newest first, grouped by Paris month', () => {
    const s = [ses('2026-11-05T10:00:00Z'), ses('2026-12-20T10:00:00Z'), ses('2026-11-30T23:30:00Z'), ses('2026-12-02T10:00:00Z')]
    const g = groupByMonth(s)
    expect(g.map((x) => x.label)).toEqual(['décembre 2026', 'novembre 2026'])
    expect(g[0].sessions.map((x) => x.start_at)).toEqual(['2026-12-20T10:00:00Z', '2026-12-02T10:00:00Z', '2026-11-30T23:30:00Z'])
  })
})

describe('impact', () => {
  it('counts sessions, spots, off-season sessions and pollution reports', () => {
    const s = [
      ses('2026-07-10T10:00:00Z', { spot_id: 'A', pollution: [dechets, { type: 'mousse', severity: 1 }] }), // in season
      ses('2026-12-10T10:00:00Z', { spot_id: 'B', pollution: [dechets] }),
      ses('2026-09-16T10:00:00Z', { spot_id: 'A' }), // day after the season
    ]
    expect(impact(s)).toEqual({ sessions: 3, spots: 2, offSeason: 2, pollutionReports: 3, sessionsWithPollution: 2 })
  })

  it('ordinals', () => {
    expect(ordinalFr(1)).toBe('1ᵉʳ')
    expect(ordinalFr(1, true)).toBe('1ʳᵉ')
    expect(ordinalFr(12)).toBe('12ᵉ')
  })
})

describe('badges', () => {
  const byId = (s: T[]) => Object.fromEntries(computeBadges(s).map((b) => [b.id, b]))

  it('nothing unlocked without sessions', () => {
    expect(computeBadges([]).every((b) => !b.unlocked)).toBe(true)
  })

  it('Première vague and Surfeur d’hiver (Paris date)', () => {
    const b = byId([ses('2026-11-30T23:30:00Z')]) // 1 Dec 00:30 in Paris
    expect(b.premiere_vague.unlocked).toBe(true)
    expect(b.surfeur_hiver.unlocked).toBe(true)
    expect(byId([ses('2026-11-30T10:00:00Z')]).surfeur_hiver.unlocked).toBe(false)
    expect(byId([ses('2027-02-28T10:00:00Z')]).surfeur_hiver.unlocked).toBe(true)
    expect(byId([ses('2027-03-01T10:00:00Z')]).surfeur_hiver.unlocked).toBe(false)
  })

  it('Sentinelle progress', () => {
    const s = [1, 2, 3].map((d) => ses(`2026-07-0${d}T10:00:00Z`, { pollution: [dechets] }))
    const b = byId([...s, ses('2026-07-05T10:00:00Z')])
    expect(b.sentinelle.unlocked).toBe(false)
    expect(b.sentinelle.current).toBe(3)
    expect(b.sentinelle.remaining).toBe('Encore 2 signalements')
    const more = [4, 5].map((d) => ses(`2026-07-0${d}T10:00:00Z`, { pollution: [dechets] }))
    expect(byId([...s, ...more]).sentinelle.unlocked).toBe(true)
  })

  it('Fidèle uses the longest streak, Explorateur 3 spots', () => {
    const weeks = ['2026-12-16', '2026-12-23', '2026-12-30', '2027-01-05'].map((d) => ses(`${d}T10:00:00Z`))
    expect(byId(weeks.slice(0, 3)).fidele.remaining).toBe('Encore 1 semaine d’affilée')
    expect(byId(weeks).fidele.unlocked).toBe(true)
    const spots = ['A', 'B'].map((spot_id) => ses('2026-07-01T10:00:00Z', { spot_id }))
    expect(byId(spots).explorateur.remaining).toBe('Encore 1 spot à découvrir')
    expect(byId([...spots, ses('2026-07-02T10:00:00Z', { spot_id: 'C' })]).explorateur.unlocked).toBe(true)
  })

  it('newBadges: unlocked and never celebrated', () => {
    const all = computeBadges([ses('2026-12-10T10:00:00Z')])
    expect(newBadges(all, []).map((b) => b.id)).toEqual(['premiere_vague', 'surfeur_hiver'])
    expect(newBadges(all, ['premiere_vague']).map((b) => b.id)).toEqual(['surfeur_hiver'])
  })
})
