// Badges, computed from the surfer's own sessions (nothing stored but the ids
// of the badges already celebrated, see db.badges).

import type { Session } from '../db/types'
import { localParts } from './stats'
import { longestWeekStreak, plural } from './personalStats'

type S = Pick<Session, 'id' | 'spot_id' | 'start_at' | 'duration_min' | 'pollution'>

export const BADGE_IDS = ['premiere_vague', 'surfeur_hiver', 'sentinelle', 'fidele', 'explorateur'] as const
export type BadgeId = (typeof BADGE_IDS)[number]

export interface Badge {
  id: BadgeId
  emoji: string
  name: string
  /** The rule, in plain French. */
  rule: string
  unlocked: boolean
  current: number
  target: number
  /** What is left to do, e.g. "Encore 2 signalements" (empty once unlocked). */
  remaining: string
}

/** Sessions with a pollution report needed for Sentinelle. */
export const SENTINEL_TARGET = 5

const isWinter = (iso: string) => {
  const { month } = localParts(iso)
  return month === 12 || month <= 2
}

export function computeBadges(sessions: S[]): Badge[] {
  const n = sessions.length
  const winter = sessions.some((s) => isWinter(s.start_at)) ? 1 : 0
  const polluted = sessions.filter((s) => s.pollution.length > 0).length
  const streak = longestWeekStreak(sessions)
  const spots = new Set(sessions.map((s) => s.spot_id)).size

  const make = (
    id: BadgeId,
    emoji: string,
    name: string,
    rule: string,
    current: number,
    target: number,
    left: (k: number) => string,
  ): Badge => {
    const unlocked = current >= target
    return { id, emoji, name, rule, unlocked, current: Math.min(current, target), target, remaining: unlocked ? '' : left(target - current) }
  }

  return [
    make('premiere_vague', '🌊', 'Première vague', 'Déclarer sa première session', n, 1, () => 'Déclare ta première session'),
    make('surfeur_hiver', '❄️', 'Surfeur d’hiver', 'Surfer entre le 1er décembre et la fin février', winter, 1, () =>
      'Surfe entre le 1er décembre et la fin février',
    ),
    make('sentinelle', '🛡️', 'Sentinelle', `Signaler une pollution lors de ${SENTINEL_TARGET} sessions`, polluted, SENTINEL_TARGET, (k) =>
      `Encore ${plural(k, 'signalement')}`,
    ),
    make('fidele', '🔥', 'Fidèle', 'Surfer 4 semaines d’affilée', streak, 4, (k) => `Encore ${plural(k, 'semaine')} d’affilée`),
    make('explorateur', '🧭', 'Explorateur', 'Surfer sur 3 spots différents', spots, 3, (k) => `Encore ${plural(k, 'spot')} à découvrir`),
  ]
}

/** Badges unlocked but never celebrated yet, in display order. */
export function newBadges(badges: Badge[], seen: Iterable<string>): Badge[] {
  const seenSet = new Set(seen)
  return badges.filter((b) => b.unlocked && !seenSet.has(b.id))
}
