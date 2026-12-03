import Dexie, { type EntityTable } from 'dexie'
import { SEED_SPOTS } from './seedSpots'
import type { Session, Spot, User } from './types'

/** Key/value store for device-level settings (device id, current user, running timer...). */
export interface MetaEntry {
  key: string
  value: unknown
}

export class SurfTrackDB extends Dexie {
  users!: EntityTable<User, 'id'>
  spots!: EntityTable<Spot, 'id'>
  sessions!: EntityTable<Session, 'id'>
  meta!: EntityTable<MetaEntry, 'key'>

  constructor() {
    super('surftrack')
    // Only indexed fields are listed here; every other field is still stored.
    this.version(1).stores({
      users: 'id, sync_status',
      spots: 'id, name, is_seed, sync_status',
      sessions: 'id, user_id, start_at, sync_status, [user_id+start_at]',
      meta: 'key',
    })

    // Refresh the bundled seed spots on every open (cheap, keeps them current after an app update).
    this.on('ready', (vipDb) => (vipDb as SurfTrackDB).spots.bulkPut(SEED_SPOTS))
  }
}

export const db = new SurfTrackDB()
