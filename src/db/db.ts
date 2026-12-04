import Dexie, { type EntityTable } from 'dexie'
import { destinationPoint } from '../lib/geo'
import { SEED_SPOTS } from './seedSpots'
import {
  DEFAULT_FACING_DEG,
  DEFAULT_FORECAST_OFFSET_M,
  type Favorite,
  type ForecastRecord,
  type Session,
  type Spot,
  type User,
} from './types'

/** Key/value store for device-level settings (device id, current user, running timer...). */
export interface MetaEntry {
  key: string
  value: unknown
}

/** A badge whose unlocking was already celebrated (table `badges`, device only). */
export interface SeenBadge {
  /** `${user_id}:${badge_id}` */
  key: string
  user_id: string
  badge_id: string
  seen_at: string
}

/**
 * Fill the Feature 2 fields of a spot that lacks them (user spot created by an
 * older app version, or pulled from Supabase before the migration).
 */
export function withForecastFields<T extends Omit<Spot, 'forecast_lat' | 'forecast_lng' | 'facing_deg'>>(
  spot: T & Partial<Pick<Spot, 'forecast_lat' | 'forecast_lng' | 'facing_deg'>>,
): T & Pick<Spot, 'forecast_lat' | 'forecast_lng' | 'facing_deg'> {
  const facing_deg = spot.facing_deg ?? DEFAULT_FACING_DEG
  const point =
    spot.forecast_lat != null && spot.forecast_lng != null
      ? { lat: spot.forecast_lat, lng: spot.forecast_lng }
      : destinationPoint(spot, facing_deg, DEFAULT_FORECAST_OFFSET_M)
  return { ...spot, facing_deg, forecast_lat: point.lat, forecast_lng: point.lng }
}

export class SurfTrackDB extends Dexie {
  users!: EntityTable<User, 'id'>
  spots!: EntityTable<Spot, 'id'>
  sessions!: EntityTable<Session, 'id'>
  meta!: EntityTable<MetaEntry, 'key'>
  forecasts!: EntityTable<ForecastRecord, 'spot_id'>
  favorites!: EntityTable<Favorite, 'spot_id'>
  badges!: EntityTable<SeenBadge, 'key'>

  constructor() {
    super('surftrack')
    // Only indexed fields are listed here; every other field is still stored.
    this.version(1).stores({
      users: 'id, sync_status',
      spots: 'id, name, is_seed, sync_status',
      sessions: 'id, user_id, start_at, sync_status, [user_id+start_at]',
      meta: 'key',
    })

    // Feature 2: surf conditions.
    this.version(2)
      .stores({
        forecasts: 'spot_id',
        favorites: 'spot_id, added_at',
      })
      .upgrade(async (tx) => {
        // Existing user-added spots get a default facing + offshore forecast point.
        // They are re-sent to Supabase so the new columns are filled there too.
        await tx
          .table<Spot, string>('spots')
          .filter((s) => !s.is_seed && s.facing_deg == null)
          .modify((s) => {
            Object.assign(s, withForecastFields(s), { sync_status: 'pending', local_rev: s.local_rev + 1 })
          })
        // Sessions logged before Feature 2 have no conditions.
        await tx
          .table<Session, string>('sessions')
          .filter((s) => s.conditions === undefined)
          .modify({ conditions: null })
      })

    // Prompt ①: badges already celebrated (device only; badges themselves are computed from the sessions).
    this.version(3).stores({
      badges: 'key, user_id',
    })

    // Refresh the bundled seed spots on every open (cheap, keeps them current after an app update).
    this.on('ready', (vipDb) => (vipDb as SurfTrackDB).spots.bulkPut(SEED_SPOTS))
  }
}

export const db = new SurfTrackDB()
