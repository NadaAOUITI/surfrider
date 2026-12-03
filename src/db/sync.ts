// Offline-first sync: push every 'pending' row to Supabase with an upsert on
// `id` (re-sending never duplicates), then pull spots created by others.
// Triggers: app start, the `online` event, after each save, and a retry timer
// after a failure. Nothing is ever deleted locally.

import type { EntityTable, Table } from 'dexie'
import { fillMissingConditions } from './attachConditions'
import { db, withForecastFields } from './db'
import { supabase } from './supabase'
import type { LocalSyncFields, Spot } from './types'

export interface SyncState {
  syncing: boolean
  lastSyncAt: string | null
  lastError: string | null
}

let state: SyncState = { syncing: false, lastSyncAt: null, lastError: null }
const listeners = new Set<() => void>()

function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function getSyncState(): SyncState {
  return state
}

export function subscribeSync(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// ---------------------------------------------------------------------------

const RETRY_MS = 30_000
let inFlight: Promise<void> | null = null
let rerun = false
let retryTimer: ReturnType<typeof setTimeout> | undefined

/** Ask for a sync. Coalesces concurrent calls; safe to call as often as needed. */
export function requestSync(): Promise<void> {
  if (inFlight) {
    rerun = true
    return inFlight
  }
  inFlight = (async () => {
    do {
      rerun = false
      await runOnce()
    } while (rerun)
  })().finally(() => {
    inFlight = null
  })
  return inFlight
}

/** Call once at app start. */
export function startSync(): void {
  window.addEventListener('online', () => void requestSync())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void requestSync()
  })
  void requestSync()
}

async function runOnce(): Promise<void> {
  clearTimeout(retryTimer)
  if (!navigator.onLine) return
  if (!supabase) {
    // No backend configured: still enrich local sessions with conditions.
    await fillMissingConditions()
    return
  }

  setState({ syncing: true })
  try {
    // Order matters: sessions reference users and spots (foreign keys).
    await pushTable(db.users, 'users')
    await pushTable(db.spots, 'spots')
    const pushSessions = () => pushTable(db.sessions, 'sessions', () => ({ synced_at: new Date().toISOString() }))
    await pushSessions()
    // Sessions saved offline get their conditions now, then are upserted again.
    if ((await fillMissingConditions()) > 0) await pushSessions()
    await pullSpots()
    setState({ syncing: false, lastSyncAt: new Date().toISOString(), lastError: null })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.warn('[sync] failed, will retry:', message)
    setState({ syncing: false, lastError: message })
    retryTimer = setTimeout(() => void requestSync(), RETRY_MS)
  }
}

/** Remove device-only fields before sending a row. */
function toRemote<T extends LocalSyncFields>(row: T): Omit<T, keyof LocalSyncFields> {
  const { sync_status: _s, local_rev: _r, ...rest } = row
  return rest
}

type SyncRow = LocalSyncFields & { id: string }

async function pushTable<T extends SyncRow>(
  entityTable: EntityTable<T, 'id'>,
  remoteName: string,
  extra: () => Record<string, unknown> = () => ({}),
): Promise<void> {
  // Dexie's generic typings don't compose well here; all synced tables share the SyncRow shape.
  const table = entityTable as unknown as Table<SyncRow, string>
  const pending = await table.where('sync_status').equals('pending').toArray()
  if (pending.length === 0) return

  const sent = pending.map((row) => ({ row, extra: extra() }))
  const { error } = await supabase!
    .from(remoteName)
    .upsert(
      sent.map(({ row, extra }) => ({ ...toRemote(row), ...extra })),
      { onConflict: 'id' },
    )
  if (error) throw new Error(`${remoteName}: ${error.message}`)

  // Mark as synced only rows that were not modified while the request was in flight.
  await db.transaction('rw', table, async () => {
    for (const { row, extra } of sent) {
      const current = await table.get(row.id)
      if (current && current.local_rev === row.local_rev) {
        await table.update(row.id, { ...extra, sync_status: 'synced' })
      }
    }
  })
}

/** Fetch spots added by other surfers so they show up in the list. */
async function pullSpots(): Promise<void> {
  const { data, error } = await supabase!.from('spots').select('*').eq('is_seed', false)
  if (error) throw new Error(`spots (pull): ${error.message}`)
  await db.transaction('rw', db.spots, async () => {
    for (const remote of (data ?? []) as Array<Omit<Spot, 'sync_status' | 'local_rev'>>) {
      const local = await db.spots.get(remote.id)
      if (local?.sync_status === 'pending') continue // local edit wins until pushed
      await db.spots.put(withForecastFields({ ...remote, sync_status: 'synced', local_rev: local?.local_rev ?? 0 }))
    }
  })
}
