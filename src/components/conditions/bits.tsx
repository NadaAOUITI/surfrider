// Small building blocks for conditions: direction arrow, rating badge, star, rain banner.

import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { toggleFavorite } from '../../db/repo'
import { compass, type RainWarning } from '../../lib/surf'
import { COMPASS_FROM } from './format'
import styles from './conditions.module.css'

/**
 * Arrow pointing where the wind/swell GOES (from + 180°), plus the compass
 * letters of where it comes FROM, so it reads without colour.
 */
export function DirectionArrow({ fromDeg, size = 20 }: { fromDeg: number | null; size?: number }) {
  if (fromDeg == null) return null
  const letters = compass(fromDeg)
  return (
    <span className={styles.dir} title={`Vient ${COMPASS_FROM[letters]} (${Math.round(fromDeg)}°)`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        aria-hidden="true"
        style={{ transform: `rotate(${(fromDeg + 180) % 360}deg)` }}
      >
        <path d="M12 3l6 9h-4v9h-4v-9H6z" fill="currentColor" />
      </svg>
      <span>
        <span className="visually-hidden">venant {COMPASS_FROM[letters]}, </span>
        {letters}
      </span>
    </span>
  )
}

/** "4/5 · Bon" — the number keeps it readable without colour. */
export function RatingBadge({ score, label, size = 'md' }: { score: number; label: string; size?: 'sm' | 'md' | 'lg' }) {
  const tone = score >= 4 ? styles.good : score === 3 ? styles.medium : styles.poor
  return (
    <span className={`${styles.rating} ${tone} ${styles[size]}`} aria-label={`Note ${score} sur 5 : ${label}`}>
      <b>{score}/5</b>
      {size !== 'sm' && <span> · {label}</span>}
    </span>
  )
}

/** Rating colour dot for the hourly strip (with the number for colour-blind users). */
export function RatingDot({ score }: { score: number | null }) {
  if (score == null) return <span className={`${styles.dot} ${styles.none}`}>–</span>
  const tone = score >= 4 ? styles.good : score === 3 ? styles.medium : styles.poor
  return (
    <span className={`${styles.dot} ${tone}`} aria-label={`Note ${score} sur 5`}>
      {score}
    </span>
  )
}

export function StarButton({ spotId, spotName, light = false }: { spotId: string; spotName: string; light?: boolean }) {
  const isFav = useLiveQuery(async () => !!(await db.favorites.get(spotId)), [spotId], false)
  return (
    <button
      type="button"
      className={`${styles.star} ${light ? styles.starLight : ''}`}
      aria-pressed={isFav}
      aria-label={isFav ? `Retirer ${spotName} des favoris` : `Ajouter ${spotName} aux favoris`}
      onClick={(e) => {
        e.stopPropagation()
        void toggleFavorite(spotId)
      }}
    >
      <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 2.8l2.8 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17l-5.7 3.1 1.2-6.3L2.9 9.4l6.3-.8z"
          fill={isFav ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  )
}

export function RainBanner({ warning }: { warning: RainWarning | null }) {
  if (!warning) return null
  return (
    <p className={`${styles.rain} ${warning.level === 'red' ? styles.rainRed : styles.rainOrange}`} role="note">
      <span aria-hidden="true" className={styles.rainIcon}>
        !
      </span>
      <span>
        {warning.message} <b>({Math.round(warning.mm)} mm)</b>
      </span>
    </p>
  )
}
