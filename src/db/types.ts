// Shared data model. Field names mirror the Supabase columns (snake_case)
// so records can be sent as-is, minus the local-only fields.

export const ACTIVITIES = ['surf', 'bodyboard', 'kitesurf', 'natation', 'autre'] as const
export type Activity = (typeof ACTIVITIES)[number]

export type SyncStatus = 'pending' | 'synced'

/** Fields that only exist on the device and are never sent to Supabase. */
export interface LocalSyncFields {
  sync_status: SyncStatus
  /** Incremented on every local change; a sync only marks a row synced if it did not change meanwhile. */
  local_rev: number
}

export interface User extends LocalSyncFields {
  id: string
  nickname: string
  activity: Activity
  consent_share: boolean
  usual_duration_min: number
  created_at: string
}

export interface Spot extends LocalSyncFields {
  id: string
  name: string
  city: string | null
  lat: number
  lng: number
  created_by: string | null
  is_seed: boolean
  created_at: string
}

export const POLLUTION_TYPES = [
  'dechets',
  'mousse',
  'couleur_eau',
  'odeur',
  'film_huileux',
  'animaux_morts',
] as const
export type PollutionType = (typeof POLLUTION_TYPES)[number]
export type Severity = 1 | 2 | 3

export interface PollutionObservation {
  type: PollutionType
  severity: Severity
}

export const PRODUCTS = [
  'creme_solaire',
  'parfum_deodorant',
  'creme_hydratante',
  'maquillage',
  'essence',
  'cigarette',
  'engrais_pesticides',
  'peintures',
  'autre',
] as const
export type Product = (typeof PRODUCTS)[number]

export const FLAGS = [
  'end_before_start',
  'long_duration',
  'future_start',
  'gps_far_from_spot',
  'possible_duplicate',
  'crowd_outlier',
] as const
export type Flag = (typeof FLAGS)[number]

export type SessionMode = 'timer' | 'manual'

export interface Crowd {
  crowd_swimmers: number
  crowd_watersports: number
  crowd_boats_fishing: number
  crowd_boats_leisure: number
  crowd_boats_sailing: number
}

export interface Session extends Crowd, LocalSyncFields {
  id: string
  user_id: string
  spot_id: string
  gps_lat: number | null
  gps_lng: number | null
  gps_accuracy: number | null
  start_at: string // ISO 8601
  end_at: string // ISO 8601
  duration_min: number
  mode: SessionMode
  products: Product[]
  pollution: PollutionObservation[]
  flags: Flag[]
  device_id: string
  created_at: string
  updated_at: string
  synced_at: string | null
}

/** What a screen provides when saving a session; ids, timestamps and sync fields are filled in by the repo. */
export type SessionInput = Pick<Session, 'spot_id' | 'start_at' | 'end_at' | 'mode'> &
  Partial<
    Pick<Session, 'gps_lat' | 'gps_lng' | 'gps_accuracy' | 'products' | 'pollution' | 'flags'> & Crowd
  >

export const EMPTY_CROWD: Crowd = {
  crowd_swimmers: 0,
  crowd_watersports: 0,
  crowd_boats_fishing: 0,
  crowd_boats_leisure: 0,
  crowd_boats_sailing: 0,
}

export const DEFAULT_USUAL_DURATION_MIN = 90
