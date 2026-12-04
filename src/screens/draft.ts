// The session being edited, shared by the quick-log and details screens.

import { db } from '../db/db'
import { attachConditions } from '../db/attachConditions'
import { getUserSessions, saveSession } from '../db/repo'
import { requestSync } from '../db/sync'
import {
  EMPTY_CROWD,
  type Crowd,
  type Flag,
  type PollutionObservation,
  type Product,
  type Session,
  type SessionMode,
  type User,
} from '../db/types'
import { computeFlags, type FlagInput } from '../lib/flags'
import type { GpsFix } from '../lib/location'
import { addMinutes, nowToMinute } from '../lib/time'

export interface Draft {
  mode: SessionMode
  spotId: string | null
  /**
   * How the spot was chosen; GPS may only replace 'last', 'usual' or empty.
   * 'usual' = most-used spot (GPS unavailable or nearest spot > 2 km).
   */
  spotSource: 'gps' | 'last' | 'usual' | 'manual' | 'timer' | null
  start_at: string
  end_at: string
  gps: Pick<GpsFix, 'lat' | 'lng' | 'accuracy'> | null
  crowd: Crowd
  products: Product[]
  pollution: PollutionObservation[]
  /** Flags the user already confirmed (e.g. "Non, c'est bon" on a 5h+ timer). */
  ackedFlags: Flag[]
  /**
   * Products were already set (copied from the last session, or touched by the
   * user): the details screen must not pre-fill them again.
   */
  productsSet?: boolean
}

/** "Même chose que la dernière fois": last spot and products, end = now, start = now − usual duration. */
export function newRepeatDraft(user: User, last: Session): Draft {
  return {
    ...newManualDraft(user, last.spot_id, true),
    products: [...last.products],
    productsSet: true,
  }
}

/** "J'ai surfé": end = now, start = now − usual duration, spot = last one until GPS answers. */
export function newManualDraft(user: User, spotId: string | null, chosen = false): Draft {
  const end = nowToMinute()
  return {
    mode: 'manual',
    spotId,
    // A spot chosen on purpose ("J'ai surfé ici") must not be replaced by GPS.
    spotSource: spotId ? (chosen ? 'manual' : 'last') : null,
    start_at: addMinutes(end, -user.usual_duration_min),
    end_at: end,
    gps: null,
    crowd: { ...EMPTY_CROWD },
    products: [],
    pollution: [],
    ackedFlags: [],
  }
}

export function newTimerDraft(timer: {
  start_at: string
  end_at: string
  spot_id: string | null
  gps: Draft['gps']
  ackedFlags?: Flag[]
}): Draft {
  return {
    mode: 'timer',
    spotId: timer.spot_id,
    spotSource: timer.spot_id ? 'timer' : null,
    start_at: timer.start_at,
    end_at: timer.end_at,
    gps: timer.gps,
    crowd: { ...EMPTY_CROWD },
    products: [],
    pollution: [],
    ackedFlags: timer.ackedFlags ?? [],
  }
}

/** Run the anomaly rules against the current DB state. */
export async function checkDraft(user: User, draft: Draft): Promise<{ flags: Flag[]; input: FlagInput }> {
  const spot = draft.spotId ? await db.spots.get(draft.spotId) : undefined
  const input: FlagInput = {
    start_at: draft.start_at,
    end_at: draft.end_at,
    now: new Date(),
    spot: spot ? { lat: spot.lat, lng: spot.lng } : null,
    gps: draft.gps,
    otherSessions: await getUserSessions(user.id),
    crowd: draft.crowd,
  }
  return { flags: computeFlags(input), input }
}

export async function commitDraft(user: User, draft: Draft, flags: Flag[]): Promise<Session> {
  if (!draft.spotId) throw new Error('A spot is required')
  const session = await saveSession(user, {
    spot_id: draft.spotId,
    start_at: draft.start_at,
    end_at: draft.end_at,
    mode: draft.mode,
    gps_lat: draft.gps?.lat ?? null,
    gps_lng: draft.gps?.lng ?? null,
    gps_accuracy: draft.gps ? Math.round(draft.gps.accuracy) : null,
    ...draft.crowd,
    products: draft.products,
    pollution: draft.pollution,
    flags,
  })
  // Conditions snapshot in the background (cache or network); if it can't be
  // obtained now, the next sync fills it. Saving never waits for this.
  void attachConditions(session.id).then((attached) => {
    if (attached) void requestSync()
  })
  return session
}
