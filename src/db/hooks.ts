import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { ConditionsError, isFresh, refreshForecast } from '../lib/conditions'
import { db } from './db'
import { getLastSession, getProfile, getRunningTimer, getUserSessions } from './repo'
import { getSyncState, subscribeSync } from './sync'
import type { ForecastRecord, Spot } from './types'

/** Number of sessions not yet in Supabase (for the sync badge). */
export function usePendingCount(): number {
  return useLiveQuery(() => db.sessions.where('sync_status').equals('pending').count(), [], 0)
}

/** Current local profile; `undefined` while loading, `null` if none (show screen 0). */
export function useProfile() {
  return useLiveQuery(async () => (await getProfile()) ?? null, [])
}

/** Running timer; `undefined` while loading, `null` if none. */
export function useRunningTimer() {
  return useLiveQuery(async () => (await getRunningTimer()) ?? null, [])
}

export function useLastSession(userId: string | undefined) {
  return useLiveQuery(async () => (userId ? ((await getLastSession(userId)) ?? null) : null), [userId])
}

/** All the user's sessions (any order); `undefined` while loading. */
export function useUserSessions(userId: string | undefined) {
  return useLiveQuery(async () => (userId ? getUserSessions(userId) : []), [userId])
}

export function useSpot(spotId: string | null | undefined) {
  return useLiveQuery(async () => (spotId ? ((await db.spots.get(spotId)) ?? null) : null), [spotId])
}

export function useSpots() {
  return useLiveQuery(() => db.spots.toArray(), [], [])
}

/** Favourite spot ids, oldest first (the first one is shown on home). */
export function useFavoriteIds(): string[] {
  return useLiveQuery(async () => (await db.favorites.orderBy('added_at').toArray()).map((f) => f.spot_id), [], [])
}

/** Re-render every `ms` (for "il y a X min" labels and the current hour). */
export function useNow(ms = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

export interface ForecastState {
  /** undefined = loading the cache, null = nothing cached for this spot yet. */
  record: ForecastRecord | null | undefined
  refreshing: boolean
  error: ConditionsError | null
  online: boolean
  refresh: () => void
}

/**
 * Cached forecast for a spot, refreshed in the background when older than
 * 30 min (cached data stays on screen meanwhile).
 */
export function useForecast(spot: Spot | null | undefined): ForecastState {
  const spotId = spot?.id
  const record = useLiveQuery(async () => (spotId ? ((await db.forecasts.get(spotId)) ?? null) : null), [spotId])
  const online = useOnline()
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<ConditionsError | null>(null)
  const spotRef = useRef(spot)
  useEffect(() => {
    spotRef.current = spot
  }, [spot])

  const refresh = useCallback(() => {
    const target = spotRef.current
    if (!target) return
    setRefreshing(true)
    setError(null)
    refreshForecast(target)
      .catch((err: unknown) =>
        setError(err instanceof ConditionsError ? err : new ConditionsError('invalid', String(err))),
      )
      .finally(() => setRefreshing(false))
  }, [])

  const needsRefresh = record === null || (record !== undefined && !isFresh(record))
  useEffect(() => {
    if (spotId && online && needsRefresh) refresh()
  }, [spotId, online, needsRefresh, refresh])

  return { record, refreshing, error, online, refresh }
}

export function useSyncState() {
  return useSyncExternalStore(subscribeSync, getSyncState)
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
