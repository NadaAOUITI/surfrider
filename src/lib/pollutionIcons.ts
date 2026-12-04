import type { PollutionType } from '../db/types'

/** Emoji shown next to a session that has a pollution report (always paired with a text label). */
export const POLLUTION_ICONS: Record<PollutionType, string> = {
  dechets: '🗑️',
  mousse: '🫧',
  couleur_eau: '💧',
  odeur: '👃',
  film_huileux: '🛢️',
  animaux_morts: '🐟',
}
