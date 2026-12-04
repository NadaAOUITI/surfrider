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
  /** Point a few hundred metres offshore, queried for marine data. */
  forecast_lat: number
  forecast_lng: number
  /** Direction the beach faces toward the sea, degrees (270 = west). */
  facing_deg: number
  created_by: string | null
  is_seed: boolean
  created_at: string
}

/** One forecast hour, merged from the marine + weather APIs. null = not provided. */
export interface HourPoint {
  /** Epoch milliseconds (start of the hour). */
  t: number
  wave_height: number | null
  wave_period: number | null
  wave_direction: number | null
  swell_height: number | null
  swell_period: number | null
  swell_direction: number | null
  sea_temp: number | null
  sea_level: number | null
  wind_speed: number | null
  wind_gusts: number | null
  wind_direction: number | null
  precipitation: number | null
}

/** Cached forecast for a spot (Dexie table `forecasts`, device only). */
export interface ForecastRecord {
  spot_id: string
  /** Epoch ms of the fetch. */
  fetched_at: number
  /** false when the marine API returned only nulls for this spot. */
  marine_available: boolean
  /** Sorted by time: past 2 days + 4 forecast days. */
  hours: HourPoint[]
}

/** Favourite spot (Dexie table `favorites`, device only). */
export interface Favorite {
  spot_id: string
  added_at: string
}

export const DEFAULT_FACING_DEG = 285
/** User-added spots: forecast point = position moved this far along facing_deg. */
export const DEFAULT_FORECAST_OFFSET_M = 500

export type WindType = 'offshore' | 'onshore' | 'cross'
export type TideTrend = 'montante' | 'descendante'

/** Conditions snapshot stored with a session (sessions.conditions, jsonb). */
export interface SessionConditions {
  wave_height: number | null
  wave_period: number | null
  wave_direction: number | null
  swell_height: number | null
  swell_period: number | null
  swell_direction: number | null
  wind_speed: number | null
  wind_gusts: number | null
  wind_direction: number | null
  wind_type: WindType | null
  tide_trend: TideTrend | null
  sea_temp: number | null
  rain_48h_mm: number | null
  rating: number | null
  source: 'open-meteo'
  /** Hour of the forecast used (ISO). */
  forecast_time: string
  fetched_at: string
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
  /** Session without an end time (end_at null). Never set by this app; can come from other sources. */
  'missing_end',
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
  /** Surf conditions at start_at; null until fetched (filled later by sync if offline). */
  conditions: SessionConditions | null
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
