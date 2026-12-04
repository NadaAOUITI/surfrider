// Fetches every session once from the anonymised `dashboard_sessions` view.
// Filtering and computations then happen on the client (a few thousand rows is fine).

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../db/supabase'
import type { DashSession } from '../lib/stats'

const PAGE = 1000 // PostgREST default max rows per request

export type DataState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; sessions: DashSession[] }

function normalize(r: Record<string, unknown>): DashSession {
  const s = r as unknown as DashSession
  return {
    ...s,
    spot_lat: Number(s.spot_lat),
    spot_lng: Number(s.spot_lng),
    products: s.products ?? [],
    pollution: Array.isArray(s.pollution) ? s.pollution : [],
    flags: s.flags ?? [],
    conditions: s.conditions ?? null,
    is_demo: !!s.is_demo,
  }
}

export async function fetchDashboardSessions(): Promise<DashSession[]> {
  if (!supabase) throw new Error('La base de données n’est pas configurée (variables VITE_SUPABASE_*).')
  const out: DashSession[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('dashboard_sessions')
      .select('*')
      .order('start_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205')
        throw new Error('La vue « dashboard_sessions » est introuvable : exécuter la migration 003 dans Supabase.')
      throw new Error(error.message)
    }
    out.push(...(data ?? []).map(normalize))
    if (!data || data.length < PAGE) break
  }
  return out
}

export function useDashboardData() {
  const [state, setState] = useState<DataState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchDashboardSessions().then(
      (sessions) => !cancelled && setState({ status: 'ready', sessions }),
      (e: unknown) =>
        !cancelled &&
        setState({
          status: 'error',
          message: navigator.onLine ? (e instanceof Error ? e.message : String(e)) : 'Pas de connexion internet.',
        }),
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((a) => a + 1)
  }, [])

  return { state, retry }
}
