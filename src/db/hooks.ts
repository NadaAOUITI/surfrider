import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { db } from './db'
import { getLastSession, getProfile, getRunningTimer } from './repo'
import { getSyncState, subscribeSync } from './sync'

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

export function useSpot(spotId: string | null | undefined) {
  return useLiveQuery(async () => (spotId ? ((await db.spots.get(spotId)) ?? null) : null), [spotId])
}

export function useSpots() {
  return useLiveQuery(() => db.spots.toArray(), [], [])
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
