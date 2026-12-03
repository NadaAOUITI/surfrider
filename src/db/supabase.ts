import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/**
 * null when the env vars are missing: the app still works fully offline,
 * data simply stays 'pending' on the device.
 */
export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        // No Supabase Auth in Feature 1: don't persist or refresh sessions.
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null

if (!supabase) {
  console.warn('[sync] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing: sync disabled.')
}
