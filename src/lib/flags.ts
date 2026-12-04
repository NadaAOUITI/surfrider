// Anomaly rules. Pure functions only (no DB, no DOM, no Date.now()):
// everything comes in through FlagInput, so the module is unit-testable.
// Anomalies are FLAGGED, never blocking: the UI warns, suggests a fix, and
// saves with the flag if the user keeps the values.

import type { Crowd, Flag } from '../db/types'
import { distanceM, type LatLng } from './geo'
import { addMinutes, durationMin, toTimeInput } from './time'

export const LONG_DURATION_MIN = 5 * 60
export const GPS_FAR_FROM_SPOT_M = 2_000
export const CROWD_OUTLIER = 500
/** Clock skew tolerated before a start counts as "in the future". */
export const FUTURE_TOLERANCE_MIN = 1

export interface FlagInput {
  start_at: string
  end_at: string
  now: Date
  /** Chosen spot position. */
  spot: LatLng | null
  /** Raw device position when logging (null if GPS refused/unavailable). */
  gps: LatLng | null
  /** The user's other sessions (to detect overlaps). */
  otherSessions: ReadonlyArray<{ start_at: string; end_at: string }>
  crowd: Crowd
}

/** Flags recorded without bothering the user. */
export const SILENT_FLAGS: readonly Flag[] = ['gps_far_from_spot']

export function isSilent(flag: Flag): boolean {
  return SILENT_FLAGS.includes(flag)
}

/** Ordered list of flags raised by a session. */
export function computeFlags(input: FlagInput): Flag[] {
  const flags: Flag[] = []
  const start = Date.parse(input.start_at)
  const end = Date.parse(input.end_at)
  const minutes = durationMin(input.start_at, input.end_at)

  if (end <= start) flags.push('end_before_start')
  if (minutes > LONG_DURATION_MIN) flags.push('long_duration')
  if (start > input.now.getTime() + FUTURE_TOLERANCE_MIN * 60_000) flags.push('future_start')

  if (input.gps && input.spot && distanceM(input.gps, input.spot) > GPS_FAR_FROM_SPOT_M) {
    flags.push('gps_far_from_spot')
  }

  // Compare as proper intervals even if this session's end is before its start.
  const [a0, a1] = start <= end ? [start, end] : [end, start]
  const overlaps = input.otherSessions.some((s) => {
    const b0 = Date.parse(s.start_at)
    const b1 = Date.parse(s.end_at)
    const [lo, hi] = b0 <= b1 ? [b0, b1] : [b1, b0]
    return a0 < hi && lo < a1
  })
  if (overlaps) flags.push('possible_duplicate')

  if (Object.values(input.crowd).some((n) => n > CROWD_OUTLIER)) flags.push('crowd_outlier')

  return flags
}

// ---------------------------------------------------------------------------
// User-facing explanations and suggested fixes (French UI text)
// ---------------------------------------------------------------------------

export interface FlagFix {
  label: string
  patch: { start_at?: string; end_at?: string }
}

export interface FlagExplanation {
  title: string
  message: string
  /** Suggested automatic correction, if one makes sense. */
  fix: FlagFix | null
  /** The issue is in the details screen (counts), not in the times. */
  editDetails?: boolean
}

export function explainFlag(flag: Flag, input: FlagInput, usualDurationMin: number): FlagExplanation {
  const usualEnd = addMinutes(input.start_at, usualDurationMin)
  switch (flag) {
    case 'end_before_start':
      return {
        title: 'La fin est avant le début',
        message: 'L’heure de sortie de l’eau est avant (ou égale à) l’heure d’entrée.',
        fix: { label: `Mettre la fin à ${toTimeInput(usualEnd)}`, patch: { end_at: usualEnd } },
      }
    case 'long_duration':
      return {
        title: 'Tu es sûr ?',
        message: `Cette session dure ${Math.floor(durationMin(input.start_at, input.end_at) / 60)} h ou plus.`,
        fix: { label: `Mettre la fin à ${toTimeInput(usualEnd)}`, patch: { end_at: usualEnd } },
      }
    case 'future_start': {
      const end = input.now.toISOString()
      const start = addMinutes(end, -usualDurationMin)
      return {
        title: 'Session dans le futur',
        message: 'Le début de la session est après l’heure actuelle.',
        fix: {
          label: `Mettre ${toTimeInput(start)} → ${toTimeInput(end)}`,
          patch: { start_at: start, end_at: end },
        },
      }
    }
    case 'possible_duplicate':
      return {
        title: 'Session déjà notée ?',
        message: 'Tu as déjà une session qui chevauche ce créneau. Vérifie que ce n’est pas un doublon.',
        fix: null,
      }
    case 'crowd_outlier':
      return {
        title: 'Fréquentation très élevée',
        message: `Un des compteurs dépasse ${CROWD_OUTLIER}. Vérifie qu’il n’y a pas de faute de frappe.`,
        fix: null,
        editDetails: true,
      }
    case 'gps_far_from_spot':
      return {
        title: 'Loin du spot',
        message: 'Ta position est à plus de 2 km du spot choisi.',
        fix: null,
      }
    case 'missing_end':
      // Not produced by this app (the end is always set), kept for exhaustiveness.
      return {
        title: 'Heure de fin manquante',
        message: 'Cette session n’a pas d’heure de sortie de l’eau.',
        fix: { label: `Mettre la fin à ${toTimeInput(usualEnd)}`, patch: { end_at: usualEnd } },
      }
  }
}
