// "Tu es le 12ᵉ surfeur à documenter ce spot ce mois-ci": one number from
// Supabase (RPC spot_month_rank, migration 004). Online only; any problem
// (offline, not configured, error, slow) → null and the line is simply hidden.

import { useEffect, useState } from 'react'
import { supabase } from '../db/supabase'
import { useOnline } from '../db/hooks'

const TIMEOUT_MS = 5000

export async function fetchSpotRank(userId: string, spotId: string, at: string): Promise<number | null> {
  if (!supabase || !navigator.onLine) return null
  try {
    const call = supabase
      .rpc('spot_month_rank', { p_user_id: userId, p_spot_id: spotId, p_at: at })
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    const { data, error } = await call
    return !error && typeof data === 'number' && data >= 1 ? data : null
  } catch {
    return null
  }
}

/** Rank; undefined while loading; null when offline, not configured or on error. */
export function useSpotRank(userId: string | null | undefined, spotId: string | null | undefined, at: string | null | undefined) {
  const online = useOnline()
  const [result, setResult] = useState<{ key: string; rank: number | null } | null>(null)
  const key = userId && spotId && at ? `${userId}|${spotId}|${at}` : null
  useEffect(() => {
    if (!key || !online) return
    let cancelled = false
    const [u, s, a] = key.split('|')
    void fetchSpotRank(u, s, a).then((rank) => {
      if (!cancelled) setResult({ key, rank })
    })
    return () => {
      cancelled = true
    }
  }, [key, online])
  if (!key || !online || !supabase) return null
  return result?.key === key ? result.rank : undefined
}
