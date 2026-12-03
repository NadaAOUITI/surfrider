// Open-Meteo access (free, no API key) + per-spot cache in IndexedDB.
// Fetched directly from the phone; no backend of our own.
//
//  - marine  (waves, swell, sea temp, sea level) at the spot's offshore forecast point
//  - weather (wind, gusts, precipitation)        at the beach itself
//
// Both calls run in parallel with a 10 s timeout. Times are requested as unix
// timestamps so daylight-saving changes can't shift them.

import { db } from '../db/db'
import type { ForecastRecord, HourPoint, Spot } from '../db/types'

const MARINE_URL = 'https://marine-api.open-meteo.com/v1/marine'
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast'

const MARINE_VARS = [
  'wave_height',
  'wave_direction',
  'wave_period',
  'swell_wave_height',
  'swell_wave_direction',
  'swell_wave_period',
  'sea_surface_temperature',
  'sea_level_height_msl',
] as const
const WEATHER_VARS = ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'precipitation'] as const

export const FETCH_TIMEOUT_MS = 10_000
/** A cached forecast younger than this is reused as-is. */
export const CACHE_TTL_MS = 30 * 60_000

export type ConditionsErrorKind = 'offline' | 'timeout' | 'http' | 'invalid'

export class ConditionsError extends Error {
  readonly kind: ConditionsErrorKind

  constructor(kind: ConditionsErrorKind, message: string) {
    super(message)
    this.kind = kind
    this.name = 'ConditionsError'
  }
}

type Series<K extends string> = { time: number[] } & Record<K, Array<number | null>>
interface ApiResponse<K extends string> {
  hourly?: Series<K>
  error?: boolean
  reason?: string
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

async function fetchJson<T>(url: string): Promise<T> {
  if (!navigator.onLine) throw new ConditionsError('offline', 'Hors ligne')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(url, { signal: ctrl.signal })
    const body = (await res.json().catch(() => null)) as (T & { reason?: string }) | null
    if (!res.ok) throw new ConditionsError('http', body?.reason ?? `HTTP ${res.status}`)
    if (!body) throw new ConditionsError('invalid', 'Réponse illisible')
    return body
  } catch (err) {
    if (err instanceof ConditionsError) throw err
    if (err instanceof DOMException && err.name === 'AbortError') throw new ConditionsError('timeout', 'Délai dépassé')
    // fetch() rejects with TypeError on network failure.
    throw new ConditionsError(navigator.onLine ? 'http' : 'offline', String(err))
  } finally {
    clearTimeout(timer)
  }
}

function buildUrl(base: string, params: Record<string, string | number>): string {
  const q = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))
  return `${base}?${q}`
}

const COMMON = { timezone: 'Europe/Paris', forecast_days: 4, past_days: 2, timeformat: 'unixtime' }

export function marineUrl(lat: number, lng: number, bestMatch = false): string {
  return buildUrl(MARINE_URL, {
    latitude: lat,
    longitude: lng,
    hourly: MARINE_VARS.join(','),
    ...COMMON,
    ...(bestMatch ? { models: 'best_match' } : {}),
  })
}

export function weatherUrl(lat: number, lng: number): string {
  return buildUrl(WEATHER_URL, {
    latitude: lat,
    longitude: lng,
    hourly: WEATHER_VARS.join(','),
    ...COMMON,
    wind_speed_unit: 'kmh',
  })
}

/** True when the marine response carries no wave or swell value at all. */
export function marineIsEmpty(res: ApiResponse<(typeof MARINE_VARS)[number]>): boolean {
  const h = res.hourly
  if (!h) return true
  return [h.wave_height, h.swell_wave_height].every((arr) => !arr || arr.every((v) => v == null))
}

async function fetchMarine(spot: Spot): Promise<ApiResponse<(typeof MARINE_VARS)[number]> | null> {
  const first = await fetchJson<ApiResponse<(typeof MARINE_VARS)[number]>>(marineUrl(spot.forecast_lat, spot.forecast_lng))
  if (!marineIsEmpty(first)) return first
  const retry = await fetchJson<ApiResponse<(typeof MARINE_VARS)[number]>>(
    marineUrl(spot.forecast_lat, spot.forecast_lng, true),
  )
  return marineIsEmpty(retry) ? null : retry
}

// ---------------------------------------------------------------------------
// Merge
// ---------------------------------------------------------------------------

const val = (arr: Array<number | null> | undefined, i: number) => (arr && arr[i] != null ? arr[i] : null)

/** Merge both hourly series into one sorted HourPoint list keyed by time. */
export function mergeHourly(
  marine: ApiResponse<(typeof MARINE_VARS)[number]> | null,
  weather: ApiResponse<(typeof WEATHER_VARS)[number]> | null,
): HourPoint[] {
  const byTime = new Map<number, HourPoint>()
  const get = (t: number): HourPoint => {
    let p = byTime.get(t)
    if (!p) {
      p = {
        t,
        wave_height: null,
        wave_period: null,
        wave_direction: null,
        swell_height: null,
        swell_period: null,
        swell_direction: null,
        sea_temp: null,
        sea_level: null,
        wind_speed: null,
        wind_gusts: null,
        wind_direction: null,
        precipitation: null,
      }
      byTime.set(t, p)
    }
    return p
  }

  const m = marine?.hourly
  m?.time.forEach((sec, i) => {
    const p = get(sec * 1000)
    p.wave_height = val(m.wave_height, i)
    p.wave_period = val(m.wave_period, i)
    p.wave_direction = val(m.wave_direction, i)
    p.swell_height = val(m.swell_wave_height, i)
    p.swell_period = val(m.swell_wave_period, i)
    p.swell_direction = val(m.swell_wave_direction, i)
    p.sea_temp = val(m.sea_surface_temperature, i)
    p.sea_level = val(m.sea_level_height_msl, i)
  })

  const w = weather?.hourly
  w?.time.forEach((sec, i) => {
    const p = get(sec * 1000)
    p.wind_speed = val(w.wind_speed_10m, i)
    p.wind_direction = val(w.wind_direction_10m, i)
    p.wind_gusts = val(w.wind_gusts_10m, i)
    p.precipitation = val(w.precipitation, i)
  })

  return [...byTime.values()].sort((a, b) => a.t - b.t)
}

// ---------------------------------------------------------------------------
// Fetch + cache
// ---------------------------------------------------------------------------

/** Fetch both APIs in parallel. Fails only if BOTH fail. */
export async function fetchForecast(spot: Spot): Promise<ForecastRecord> {
  const [marine, weather] = await Promise.allSettled([
    fetchMarine(spot),
    fetchJson<ApiResponse<(typeof WEATHER_VARS)[number]>>(weatherUrl(spot.lat, spot.lng)),
  ])
  if (marine.status === 'rejected' && weather.status === 'rejected') throw marine.reason
  const marineData = marine.status === 'fulfilled' ? marine.value : null
  const weatherData = weather.status === 'fulfilled' ? weather.value : null
  const hours = mergeHourly(marineData, weatherData)
  if (hours.length === 0) throw new ConditionsError('invalid', 'Aucune donnée')
  return {
    spot_id: spot.id,
    fetched_at: Date.now(),
    marine_available: marineData !== null,
    hours,
  }
}

const inFlight = new Map<string, Promise<ForecastRecord>>()

/** Fetch and store a spot's forecast (concurrent calls for one spot share a request). */
export function refreshForecast(spot: Spot): Promise<ForecastRecord> {
  const pending = inFlight.get(spot.id)
  if (pending) return pending
  const p = fetchForecast(spot)
    .then(async (rec) => {
      await db.forecasts.put(rec)
      return rec
    })
    .finally(() => inFlight.delete(spot.id))
  inFlight.set(spot.id, p)
  return p
}

export function isFresh(rec: Pick<ForecastRecord, 'fetched_at'>, now = Date.now()): boolean {
  return now - rec.fetched_at < CACHE_TTL_MS
}

/** Cached forecast if younger than 30 min, otherwise a fresh one (throws if it can't fetch). */
export async function getForecast(spot: Spot): Promise<ForecastRecord> {
  const cached = await db.forecasts.get(spot.id)
  if (cached && isFresh(cached)) return cached
  return refreshForecast(spot)
}

/** "à l’instant", "il y a 12 min", "il y a 2 h", "il y a 3 j" */
export function formatAge(fetchedAt: number, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - fetchedAt) / 60_000))
  if (min < 1) return 'à l’instant'
  if (min < 60) return `il y a ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `il y a ${h} h`
  return `il y a ${Math.round(h / 24)} j`
}
