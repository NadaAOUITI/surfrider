// Thin wrapper around the Geolocation API with a short-lived cache, so the
// quick-log screen gets a position instantly when home already fetched one.

export interface GpsFix {
  lat: number
  lng: number
  accuracy: number
  at: number // epoch ms
}

export type LocationResult = { ok: true; fix: GpsFix } | { ok: false; reason: 'denied' | 'unavailable' }

const CACHE_MS = 5 * 60_000
let cached: GpsFix | null = null
let inFlight: Promise<LocationResult> | null = null

export function getCachedFix(): GpsFix | null {
  return cached && Date.now() - cached.at < CACHE_MS ? cached : null
}

export function locate(timeoutMs = 10_000): Promise<LocationResult> {
  const fresh = getCachedFix()
  if (fresh) return Promise.resolve({ ok: true, fix: fresh })
  if (!('geolocation' in navigator)) return Promise.resolve({ ok: false, reason: 'unavailable' })
  if (inFlight) return inFlight

  inFlight = new Promise<LocationResult>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        cached = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          at: Date.now(),
        }
        resolve({ ok: true, fix: cached })
      },
      (err) => resolve({ ok: false, reason: err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: CACHE_MS },
    )
  }).finally(() => {
    inFlight = null
  })
  return inFlight
}

/** Fetch a position in the background only if permission was already granted (no surprise prompt). */
export async function warmUpLocation(): Promise<GpsFix | null> {
  const cached = getCachedFix()
  if (cached) return cached
  try {
    const status = await navigator.permissions?.query({ name: 'geolocation' })
    if (status?.state !== 'granted') return null
    const res = await locate()
    return res.ok ? res.fix : null
  } catch {
    // Permissions API unsupported (older Safari): wait for an explicit request.
    return null
  }
}
