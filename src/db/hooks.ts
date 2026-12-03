import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { db } from './db'
import { getProfile } from './repo'
import { getSyncState, subscribeSync } from './sync'

/** Number of sessions not yet in Supabase (for the sync badge). */
export function usePendingCount(): number {
  return useLiveQuery(() => db.sessions.where('sync_status').equals('pending').count(), [], 0)
}

/** Current local profile; `undefined` while loading, `null` if none (show screen 0). */
export function useProfile() {
  return useLiveQuery(async () => (await getProfile()) ?? null, [])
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
