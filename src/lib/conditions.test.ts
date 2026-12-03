import { afterEach, describe, expect, it, vi } from 'vitest'
import { SEED_SPOTS } from '../db/seedSpots'
import { ConditionsError, fetchForecast, formatAge, marineUrl, mergeHourly } from './conditions'

const spot = SEED_SPOTS[16] // La Gravière
const T = 1_796_000_000 // unix seconds

const marine = (wave: number | null) => ({
  hourly: {
    time: [T, T + 3600],
    wave_height: [wave, wave],
    wave_direction: [290, 290],
    wave_period: [10, 10],
    swell_wave_height: [wave, wave],
    swell_wave_direction: [295, 295],
    swell_wave_period: [12, 12],
    sea_surface_temperature: [14, 14],
    sea_level_height_msl: [0.5, 0.7],
  },
})
const weather = {
  hourly: {
    time: [T, T + 3600],
    wind_speed_10m: [10, 12],
    wind_direction_10m: [90, 95],
    wind_gusts_10m: [20, 22],
    precipitation: [0, 1.2],
  },
}

function mockFetch(handler: (url: string) => unknown) {
  vi.stubGlobal('navigator', { onLine: true })
  const fn = vi.fn(async (url: string) => {
    const body = handler(url)
    if (body instanceof Error) throw body
    return new Response(JSON.stringify(body), { status: 200 })
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('fetchForecast', () => {
  it('merges marine and weather by hour', async () => {
    mockFetch((url) => (url.includes('marine') ? marine(1.2) : weather))
    const rec = await fetchForecast(spot)
    expect(rec.marine_available).toBe(true)
    expect(rec.hours).toHaveLength(2)
    expect(rec.hours[1]).toMatchObject({ t: (T + 3600) * 1000, swell_height: 1.2, wind_speed: 12, precipitation: 1.2 })
  })

  it('queries marine at the offshore point and weather at the beach, in unixtime', async () => {
    const fn = mockFetch((url) => (url.includes('marine') ? marine(1.2) : weather))
    await fetchForecast(spot)
    const urls = fn.mock.calls.map((c) => c[0])
    expect(urls.find((u) => u.includes('marine'))).toContain(`latitude=${spot.forecast_lat}`)
    expect(urls.find((u) => u.includes('forecast?'))).toContain(`latitude=${spot.lat}`)
    expect(urls.every((u) => u.includes('timeformat=unixtime') && u.includes('past_days=2'))).toBe(true)
  })

  it('retries with models=best_match when marine is all null', async () => {
    const fn = mockFetch((url) =>
      url.includes('marine') ? (url.includes('best_match') ? marine(0.9) : marine(null)) : weather,
    )
    const rec = await fetchForecast(spot)
    expect(fn.mock.calls.some((c) => c[0].includes('models=best_match'))).toBe(true)
    expect(rec.hours[0].swell_height).toBe(0.9)
  })

  it('marks marine unavailable (no crash) when still all null', async () => {
    mockFetch((url) => (url.includes('marine') ? marine(null) : weather))
    const rec = await fetchForecast(spot)
    expect(rec.marine_available).toBe(false)
    expect(rec.hours[0].wind_speed).toBe(10)
  })

  it('throws a ConditionsError only when both APIs fail', async () => {
    mockFetch(() => new TypeError('network down'))
    await expect(fetchForecast(spot)).rejects.toBeInstanceOf(ConditionsError)
  })

  it('reports offline without calling the network', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const fn = vi.fn()
    vi.stubGlobal('fetch', fn)
    await expect(fetchForecast(spot)).rejects.toMatchObject({ kind: 'offline' })
    expect(fn).not.toHaveBeenCalled()
  })
})

describe('helpers', () => {
  it('mergeHourly tolerates a missing source', () => {
    expect(mergeHourly(null, weather)[0].swell_height).toBeNull()
  })
  it('marineUrl adds best_match only on retry', () => {
    expect(marineUrl(43, -1.4)).not.toContain('best_match')
    expect(marineUrl(43, -1.4, true)).toContain('models=best_match')
  })
  it('formatAge', () => {
    const now = 10_000_000
    expect(formatAge(now - 20_000, now)).toBe('à l’instant')
    expect(formatAge(now - 12 * 60_000, now)).toBe('il y a 12 min')
    expect(formatAge(now - 150 * 60_000, now)).toBe('il y a 3 h')
  })
})
