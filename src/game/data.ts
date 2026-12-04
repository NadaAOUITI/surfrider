// Pollution reports for "Nettoie le spot".
// Online: every session of the anonymised `dashboard_sessions` view (demo seed
// included), cached in Dexie for offline play. Plus this device's sessions not
// synced yet. Offline without cache: this device's sessions only.

import { useEffect, useState } from 'react'
import { db } from '../db/db'
import { supabase } from '../db/supabase'
import type { PollutionObservation, Spot } from '../db/types'
import type { Report } from './level'

const CACHE_KEY = 'nettoie_reports'
const PAGE = 1000
const TIMEOUT_MS = 6000

interface Row {
  surfer_pseudo: string
  spot_id: string
  spot_name: string
  spot_lat: number | string
  spot_lng: number | string
  start_at: string
  pollution: PollutionObservation[] | null
}

function flatten(rows: Row[]): Report[] {
  const out: Report[] = []
  for (const r of rows) {
    if (!Array.isArray(r.pollution)) continue
    for (const p of r.pollution) {
      out.push({
        spot_id: r.spot_id,
        spot_name: r.spot_name,
        spot_lat: Number(r.spot_lat),
        spot_lng: Number(r.spot_lng),
        start_at: r.start_at,
        surfer: r.surfer_pseudo,
        type: p.type,
        severity: p.severity,
      })
    }
  }
  return out
}

async function fetchOnline(): Promise<Report[]> {
  if (!supabase || !navigator.onLine) throw new Error('offline')
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const rows: Row[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('dashboard_sessions')
      .select('surfer_pseudo,spot_id,spot_name,spot_lat,spot_lng,start_at,pollution')
      .order('start_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
      .abortSignal(signal)
    if (error) throw new Error(error.message)
    rows.push(...((data ?? []) as Row[]))
    if (!data || data.length < PAGE) break
  }
  return flatten(rows)
}

/** This device's sessions (all of them, or only those not in Supabase yet). */
async function localReports(onlyPending: boolean, spots: Spot[]): Promise<Report[]> {
  const byId = new Map(spots.map((s) => [s.id, s]))
  const sessions = onlyPending
    ? await db.sessions.where('sync_status').equals('pending').toArray()
    : await db.sessions.toArray()
  const rows: Row[] = []
  for (const s of sessions) {
    const spot = byId.get(s.spot_id)
    if (!spot) continue
    rows.push({
      surfer_pseudo: s.user_id,
      spot_id: s.spot_id,
      spot_name: spot.name,
      spot_lat: spot.lat,
      spot_lng: spot.lng,
      start_at: s.start_at,
      pollution: s.pollution,
    })
  }
  return flatten(rows)
}

export type ReportSource = 'online' | 'cache' | 'device'

export interface GameData {
  reports: Report[]
  spots: Spot[]
  source: ReportSource
}

export async function loadReports(): Promise<GameData> {
  const spots = await db.spots.toArray()
  try {
    const online = await fetchOnline()
    void db.meta.put({ key: CACHE_KEY, value: { fetched_at: new Date().toISOString(), reports: online } })
    return { reports: [...online, ...(await localReports(true, spots))], spots, source: 'online' }
  } catch {
    const cached = (await db.meta.get(CACHE_KEY))?.value as { reports: Report[] } | undefined
    if (cached?.reports?.length) {
      return { reports: [...cached.reports, ...(await localReports(true, spots))], spots, source: 'cache' }
    }
    return { reports: await localReports(false, spots), spots, source: 'device' }
  }
}

/**
 * Reports known at a spot without any network call (for the confirmation card):
 * last downloaded data + this device's sessions not synced yet.
 */
export async function countSpotReports(spotId: string): Promise<number> {
  const spots = await db.spots.toArray()
  const cached = (await db.meta.get(CACHE_KEY))?.value as { reports: Report[] } | undefined
  const local = await localReports(!!cached?.reports?.length, spots)
  return [...(cached?.reports ?? []), ...local].filter((r) => r.spot_id === spotId).length
}

export function useGameData(): GameData | null {
  const [data, setData] = useState<GameData | null>(null)
  useEffect(() => {
    let cancelled = false
    void loadReports().then((d) => !cancelled && setData(d))
    return () => {
      cancelled = true
    }
  }, [])
  return data
}
