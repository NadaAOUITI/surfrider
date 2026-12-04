// Local data access. Every write lands in IndexedDB first with sync_status
// 'pending'; the sync engine (src/db/sync.ts) pushes it to Supabase later.

import { computeBadges, newBadges, type Badge } from '../lib/badges'
import { uuid } from '../lib/id'
import { durationMin } from '../lib/time'
import { db, withForecastFields } from './db'
import { requestSync } from './sync'
import {
  DEFAULT_USUAL_DURATION_MIN,
  EMPTY_CROWD,
  type Activity,
  type Session,
  type SessionInput,
  type Spot,
  type User,
} from './types'

const META_DEVICE_ID = 'device_id'
const META_CURRENT_USER = 'current_user_id'

/** Sessions longer than this are ignored when learning the usual duration (likely a forgotten timer). */
const MAX_LEARN_DURATION_MIN = 5 * 60

const nowIso = () => new Date().toISOString()

// ---------------------------------------------------------------------------
// Device & profile
// ---------------------------------------------------------------------------

export async function getDeviceId(): Promise<string> {
  const existing = await db.meta.get(META_DEVICE_ID)
  if (typeof existing?.value === 'string') return existing.value
  const id = uuid()
  await db.meta.put({ key: META_DEVICE_ID, value: id })
  return id
}

export async function getProfile(): Promise<User | undefined> {
  const entry = await db.meta.get(META_CURRENT_USER)
  return typeof entry?.value === 'string' ? db.users.get(entry.value) : undefined
}

export async function createProfile(input: {
  nickname: string
  activity: Activity
  consent_share: boolean
}): Promise<User> {
  const user: User = {
    id: uuid(),
    nickname: input.nickname.trim(),
    activity: input.activity,
    consent_share: input.consent_share,
    usual_duration_min: DEFAULT_USUAL_DURATION_MIN,
    created_at: nowIso(),
    sync_status: 'pending',
    local_rev: 1,
  }
  await getDeviceId()
  await db.transaction('rw', db.users, db.meta, async () => {
    await db.users.add(user)
    await db.meta.put({ key: META_CURRENT_USER, value: user.id })
  })
  requestSync()
  return user
}

/** Forget the local profile (screen 0 shows again). Sessions stay on the device and in Supabase. */
export async function clearProfile(): Promise<void> {
  await db.meta.delete(META_CURRENT_USER)
}

// ---------------------------------------------------------------------------
// Spots
// ---------------------------------------------------------------------------

export function getAllSpots(): Promise<Spot[]> {
  return db.spots.orderBy('name').toArray()
}

export async function addSpot(input: {
  name: string
  city?: string | null
  lat: number
  lng: number
  created_by: string
}): Promise<Spot> {
  // Default facing (285°) and a forecast point ~500 m offshore along it.
  const spot: Spot = withForecastFields({
    id: uuid(),
    name: input.name.trim(),
    city: input.city?.trim() || null,
    lat: input.lat,
    lng: input.lng,
    created_by: input.created_by,
    is_seed: false,
    created_at: nowIso(),
    sync_status: 'pending' as const,
    local_rev: 1,
  })
  await db.spots.add(spot)
  requestSync()
  return spot
}

// ---------------------------------------------------------------------------
// Favourites (device only)
// ---------------------------------------------------------------------------

export async function toggleFavorite(spotId: string): Promise<void> {
  await db.transaction('rw', db.favorites, async () => {
    if (await db.favorites.get(spotId)) await db.favorites.delete(spotId)
    else await db.favorites.put({ spot_id: spotId, added_at: nowIso() })
  })
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export async function saveSession(user: User, input: SessionInput): Promise<Session> {
  const now = nowIso()
  const session: Session = {
    ...EMPTY_CROWD,
    gps_lat: null,
    gps_lng: null,
    gps_accuracy: null,
    products: [],
    pollution: [],
    flags: [],
    conditions: null,
    ...input,
    id: uuid(),
    user_id: user.id,
    duration_min: durationMin(input.start_at, input.end_at),
    device_id: await getDeviceId(),
    created_at: now,
    updated_at: now,
    synced_at: null,
    sync_status: 'pending',
    local_rev: 1,
  }
  await db.sessions.add(session)
  await refreshUsualDuration(user.id)
  requestSync()
  return session
}

export function getUserSessions(userId: string): Promise<Session[]> {
  return db.sessions.where('[user_id+start_at]').between([userId, ''], [userId, '￿']).toArray()
}

/** The session the user logged most recently (by creation, not by surf date). */
export async function getLastSession(userId: string): Promise<Session | undefined> {
  const sessions = await db.sessions.where('user_id').equals(userId).sortBy('created_at')
  return sessions.at(-1)
}

// ---------------------------------------------------------------------------
// Badges: computed from the sessions; only "already celebrated" is stored.
// ---------------------------------------------------------------------------

/**
 * Badges unlocked since the last call, marked as seen in the same transaction
 * so each one is celebrated exactly once.
 */
export async function claimNewBadges(userId: string): Promise<Badge[]> {
  return db.transaction('rw', db.sessions, db.badges, async () => {
    const sessions = await getUserSessions(userId)
    const seen = (await db.badges.where('user_id').equals(userId).toArray()).map((b) => b.badge_id)
    const fresh = newBadges(computeBadges(sessions), seen)
    const now = nowIso()
    await db.badges.bulkPut(
      fresh.map((b) => ({ key: `${userId}:${b.id}`, user_id: userId, badge_id: b.id, seen_at: now })),
    )
    return fresh
  })
}

// ---------------------------------------------------------------------------
// Running timer ("Je pars surfer"). We store the START TIMESTAMP, not a
// counter, so the timer survives closing / reloading the app.
// ---------------------------------------------------------------------------

const META_TIMER = 'running_timer'

export interface RunningTimer {
  start_at: string
  spot_id: string | null
  gps: { lat: number; lng: number; accuracy: number } | null
  /** The user picked the spot by hand: GPS must not override it. */
  spot_manual?: boolean
}

export async function getRunningTimer(): Promise<RunningTimer | null> {
  const entry = await db.meta.get(META_TIMER)
  return (entry?.value as RunningTimer | undefined) ?? null
}

export async function startTimer(timer: RunningTimer): Promise<void> {
  await db.meta.put({ key: META_TIMER, value: timer })
}

export async function updateTimer(patch: Partial<RunningTimer>): Promise<void> {
  const current = await getRunningTimer()
  if (current) await db.meta.put({ key: META_TIMER, value: { ...current, ...patch } })
}

export async function clearTimer(): Promise<void> {
  await db.meta.delete(META_TIMER)
}

/** usual_duration_min = average duration of the user's plausible past sessions. */
async function refreshUsualDuration(userId: string): Promise<void> {
  const durations = (await getUserSessions(userId))
    .map((s) => s.duration_min)
    .filter((d) => d > 0 && d <= MAX_LEARN_DURATION_MIN)
  if (durations.length === 0) return
  const avg = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
  await db.transaction('rw', db.users, async () => {
    const u = await db.users.get(userId)
    if (!u || u.usual_duration_min === avg) return
    await db.users.update(userId, {
      usual_duration_min: avg,
      sync_status: 'pending',
      local_rev: u.local_rev + 1,
    })
  })
}
