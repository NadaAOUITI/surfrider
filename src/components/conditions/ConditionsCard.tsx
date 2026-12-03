// Home conditions card: rating, swell, wind, tide, water temp, rain banner, age.

import { useForecast, useNow } from '../../db/hooks'
import type { Spot } from '../../db/types'
import { formatAge, type ConditionsError } from '../../lib/conditions'
import { conditionsNow, WIND_TYPE_LABELS } from '../../lib/surf'
import { BigButton } from '../BigButton'
import { DirectionArrow, RainBanner, RatingBadge, StarButton } from './bits'
import { fmtCelsius, fmtKmh, fmtMeters, fmtSeconds, fmtTime } from './format'
import styles from './conditions.module.css'

export function ConditionsCard({ spot, onOpen }: { spot: Spot; onOpen: () => void }) {
  const { record, refreshing, error, online, refresh } = useForecast(spot)
  const now = useNow()

  const header = (
    <div className={styles.head}>
      <button type="button" className={styles.titleBtn} onClick={onOpen}>
        <span className={styles.title}>{spot.name}</span>
        {spot.city && <span className={styles.sub}>{spot.city}</span>}
      </button>
      <StarButton spotId={spot.id} spotName={spot.name} />
    </div>
  )

  if (!record) {
    return (
      <section className={styles.card} aria-label={`Conditions à ${spot.name}`} aria-busy={refreshing || record === undefined}>
        {header}
        <EmptyState loading={record === undefined || refreshing} online={online} error={error} onRetry={refresh} />
      </section>
    )
  }

  const c = conditionsNow(record.hours, spot.facing_deg, now)
  const h = c.hour
  const nextTide =
    c.tide.nextHigh != null && (c.tide.nextLow == null || c.tide.nextHigh < c.tide.nextLow)
      ? `PM ${fmtTime(c.tide.nextHigh)}`
      : c.tide.nextLow != null
        ? `BM ${fmtTime(c.tide.nextLow)}`
        : null

  return (
    <section className={styles.card} aria-label={`Conditions à ${spot.name}`}>
      {header}
      <button type="button" className={styles.body} onClick={onOpen}>
        {c.rating && <RatingBadge score={c.rating.score} label={c.rating.label} />}
        {!h ? (
          <span className={styles.empty}>Prévisions trop anciennes : connecte-toi pour les mettre à jour.</span>
        ) : (
          <span className={styles.grid}>
            <span className={styles.cell}>
              <span className={styles.label}>Houle</span>
              {record.marine_available && h.swell_height != null ? (
                <span className={styles.value}>
                  {fmtMeters(h.swell_height)} · {fmtSeconds(h.swell_period)} <DirectionArrow fromDeg={h.swell_direction} />
                </span>
              ) : (
                <span className={styles.empty}>Données indisponibles pour ce spot</span>
              )}
            </span>
            <span className={styles.cell}>
              <span className={styles.label}>Vent</span>
              <span className={styles.value}>
                {fmtKmh(h.wind_speed)} <DirectionArrow fromDeg={h.wind_direction} />
                {c.wind && <span>{WIND_TYPE_LABELS[c.wind]}</span>}
              </span>
            </span>
            <span className={styles.cell}>
              <span className={styles.label}>Marée</span>
              <span className={styles.value}>
                {c.tide.trend ? (c.tide.trend === 'montante' ? 'Montante' : 'Descendante') : '–'}
                {nextTide && <span className={styles.subValue}>{nextTide}</span>}
              </span>
            </span>
            <span className={styles.cell}>
              <span className={styles.label}>Eau</span>
              <span className={styles.value}>{fmtCelsius(h.sea_temp)}</span>
            </span>
          </span>
        )}
      </button>
      <RainBanner warning={c.rain} />
      <p className={styles.foot}>
        <AgeLabel fetchedAt={record.fetched_at} now={now} online={online} refreshing={refreshing} failed={!!error} />
        <span className={styles.more} aria-hidden="true">
          Prévisions →
        </span>
      </p>
    </section>
  )
}

export function AgeLabel({
  fetchedAt,
  now,
  online,
  refreshing,
  failed,
}: {
  fetchedAt: number
  now: number
  online: boolean
  refreshing: boolean
  failed: boolean
}) {
  const age = formatAge(fetchedAt, now)
  if (!online) return <span>Hors ligne · mis à jour {age}</span>
  if (refreshing) return <span>Mise à jour…</span>
  if (failed) return <span>Mise à jour impossible · données {age.replace('il y a', 'd’il y a')}</span>
  return <span>Mis à jour {age}</span>
}

export function EmptyState({
  loading,
  online,
  error,
  onRetry,
}: {
  loading: boolean
  online: boolean
  error: ConditionsError | null
  onRetry: () => void
}) {
  if (!online || error?.kind === 'offline') {
    return (
      <p className={styles.empty}>
        Hors ligne : les conditions s’afficheront dès le retour du réseau. Tu peux quand même noter ta session.
      </p>
    )
  }
  if (loading) return <p className={styles.empty}>Chargement des conditions…</p>
  return (
    <>
      <p className={styles.empty}>Conditions indisponibles pour le moment.</p>
      <BigButton size="md" variant="secondary" onClick={onRetry}>
        Réessayer
      </BigButton>
    </>
  )
}
