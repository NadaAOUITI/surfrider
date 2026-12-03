// Attach a conditions snapshot (hour closest to start_at) to sessions.
// Never blocks saving: runs after the session is stored, and again during each
// sync for sessions still missing conditions (e.g. saved in airplane mode).
// Open-Meteo's past_days=2 lets us fill sessions from the last ~2 days.

import { getForecast, refreshForecast } from '../lib/conditions'
import { conditionsSnapshot } from '../lib/surf'
import { db } from './db'
import type { ForecastRecord, SessionConditions, Spot } from './types'

/** Sessions older than this can't be covered by the forecast's past days anymore. */
const MAX_BACKFILL_MS = 2 * 24 * 3600_000

async function snapshotFor(spot: Spot, startAt: number): Promise<SessionConditions | null> {
  let rec: ForecastRecord | undefined = await db.forecasts.get(spot.id)
  const fromCache = rec ? conditionsSnapshot(rec, spot.facing_deg, startAt) : null
  if (fromCache) {
    // Cache covers the hour; refresh only if stale (getForecast reuses a fresh cache).
    if (!navigator.onLine) return fromCache
    try {
      rec = await getForecast(spot)
      return conditionsSnapshot(rec, spot.facing_deg, startAt) ?? fromCache
    } catch {
      return fromCache
    }
  }
  if (!navigator.onLine) return null
  try {
    rec = await refreshForecast(spot)
  } catch {
    return null
  }
  return conditionsSnapshot(rec, spot.facing_deg, startAt)
}

/** Returns true if the session got conditions (and was marked for re-sync). */
export async function attachConditions(sessionId: string): Promise<boolean> {
  const session = await db.sessions.get(sessionId)
  if (!session || session.conditions) return false
  const spot = await db.spots.get(session.spot_id)
  if (!spot) return false

  const snap = await snapshotFor(spot, Date.parse(session.start_at))
  if (!snap) return false

  return db.transaction('rw', db.sessions, async () => {
    const current = await db.sessions.get(sessionId)
    if (!current || current.conditions) return false
    await db.sessions.update(sessionId, {
      conditions: snap,
      updated_at: new Date().toISOString(),
      sync_status: 'pending',
      local_rev: current.local_rev + 1,
    })
    return true
  })
}

/** Fill conditions for recent sessions that don't have them yet. Never throws. */
export async function fillMissingConditions(now = Date.now()): Promise<number> {
  try {
    const missing = await db.sessions
      .filter((s) => s.conditions == null && Date.parse(s.start_at) > now - MAX_BACKFILL_MS)
      .toArray()
    let filled = 0
    for (const s of missing) if (await attachConditions(s.id)) filled++
    return filled
  } catch (err) {
    console.warn('[conditions] backfill failed:', err)
    return 0
  }
}
