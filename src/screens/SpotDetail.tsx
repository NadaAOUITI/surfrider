// Spot detail: conditions now, today hour by hour, tide, next 3 days, rating rules.

import type { ReactNode } from 'react'
import { BigButton, Card, IconArrowLeft, IconWave, LinkButton, WaveHeader } from '../components'
import { DirectionArrow, RainBanner, RatingBadge, RatingDot, StarButton } from '../components/conditions/bits'
import { AgeLabel, EmptyState } from '../components/conditions/ConditionsCard'
import { fmtCelsius, fmtDayShort, fmtHour, fmtKmh, fmtMeters, fmtSeconds, fmtTime } from '../components/conditions/format'
import { RatingExplanation } from '../components/conditions/RatingExplanation'
import { useForecast, useNow, useSpot } from '../db/hooks'
import type { HourPoint, Spot } from '../db/types'
import { conditionsNow, dailySummaries, dayKey, surfRating, WIND_TYPE_LABELS, windType } from '../lib/surf'
import { GameCleanedBadge } from '../components/GameCleanedBadge'
import { useCleanedSpots } from '../lib/gameCleaned'
import { gamePath, navigate } from '../lib/router'
import s from './screen.module.css'
import styles from './SpotDetail.module.css'

export default function SpotDetail({
  spotId,
  onBack,
  onLogHere,
}: {
  spotId: string
  onBack: () => void
  onLogHere: (spotId: string) => void
}) {
  const spot = useSpot(spotId)
  if (spot === undefined) return <div className={s.center} aria-busy="true" />
  if (spot === null) {
    return (
      <main className={s.page}>
        <p>Spot introuvable.</p>
        <BigButton onClick={onBack}>Retour</BigButton>
      </main>
    )
  }
  return <SpotDetailView spot={spot} onBack={onBack} onLogHere={onLogHere} />
}

function SpotDetailView({ spot, onBack, onLogHere }: { spot: Spot; onBack: () => void; onLogHere: (id: string) => void }) {
  const { record, refreshing, error, online, refresh } = useForecast(spot)
  const now = useNow()
  const cleaned = useCleanedSpots()
  const c = record ? conditionsNow(record.hours, spot.facing_deg, now) : null
  const h = c?.hour ?? null

  return (
    <>
      <WaveHeader
        title={spot.name}
        subtitle={spot.city ?? undefined}
        right={<StarButton spotId={spot.id} spotName={spot.name} light />}
      />
      <main className={`${s.page} ${s.withBar}`}>
        <LinkButton className={s.back} onClick={onBack}>
          <IconArrowLeft size={20} /> Retour
        </LinkButton>

        {cleaned[spot.id] && <GameCleanedBadge />}

        {!record || !c ? (
          <Card>
            <EmptyState loading={record === undefined || refreshing} online={online} error={error} onRetry={refresh} />
          </Card>
        ) : (
          <>
            <div className={styles.nowRow}>
              {c.rating ? (
                <RatingBadge score={c.rating.score} label={c.rating.label} size="lg" />
              ) : (
                <span className={s.hint}>Pas de note sans données de houle.</span>
              )}
              <span className={s.hint}>
                <AgeLabel fetchedAt={record.fetched_at} now={now} online={online} refreshing={refreshing} failed={!!error} />
              </span>
            </div>

            <RainBanner warning={c.rain} />

            {!record.marine_available && (
              <p className={styles.unavailable}>Données indisponibles pour ce spot (vagues, houle, marée, eau).</p>
            )}

            {h && (
              <Card title="Maintenant">
                <dl className={styles.nowGrid}>
                  <Metric label="Vagues">
                    {fmtMeters(h.wave_height)} · {fmtSeconds(h.wave_period)} <DirectionArrow fromDeg={h.wave_direction} />
                  </Metric>
                  <Metric label="Houle">
                    {fmtMeters(h.swell_height)} · {fmtSeconds(h.swell_period)} <DirectionArrow fromDeg={h.swell_direction} />
                  </Metric>
                  <Metric label="Vent">
                    {fmtKmh(h.wind_speed)} <DirectionArrow fromDeg={h.wind_direction} />
                    {c.wind && <span>{WIND_TYPE_LABELS[c.wind]}</span>}
                  </Metric>
                  <Metric label="Rafales">{fmtKmh(h.wind_gusts)}</Metric>
                  <Metric label="Eau">{fmtCelsius(h.sea_temp)}</Metric>
                  <Metric label="Pluie 48 h">{Math.round(c.rainMm)} mm</Metric>
                </dl>
              </Card>
            )}

            <TodayStrip hours={record.hours} facing={spot.facing_deg} now={now} />

            <Card title="Marée">
              {c.tide.trend ? (
                <div className={styles.tide}>
                  <p className={styles.tideTrend}>
                    {c.tide.trend === 'montante' ? '↑ Marée montante' : '↓ Marée descendante'}
                  </p>
                  <p>
                    Prochaine pleine mer : <b>{c.tide.nextHigh ? fmtTideTime(c.tide.nextHigh, now) : '–'}</b>
                  </p>
                  <p>
                    Prochaine basse mer : <b>{c.tide.nextLow ? fmtTideTime(c.tide.nextLow, now) : '–'}</b>
                  </p>
                </div>
              ) : (
                <p className={s.hint}>Marée indisponible.</p>
              )}
              <p className={styles.note}>Marées estimées (modèle), à titre indicatif.</p>
            </Card>

            <NextDays hours={record.hours} facing={spot.facing_deg} now={now} />
          </>
        )}

        <BigButton variant="secondary" onClick={() => navigate(gamePath(spot.id))}>
          🧽 Nettoie ce spot (jeu)
        </BigButton>

        <RatingExplanation rating={c?.rating ?? null} />

        <p className={s.footer}>
          Prévisions Open-Meteo.com (CC BY 4.0). Vent :{' '}
          {`plage orientée ${Math.round(spot.facing_deg)}°, offshore = vent venant de la terre.`}
        </p>

        <div className={s.bottomBar}>
          <BigButton size="lg" icon={<IconWave size={28} />} onClick={() => onLogHere(spot.id)}>
            J’ai surfé ici
          </BigButton>
        </div>
      </main>
    </>
  )
}

function Metric({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.metric}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function fmtTideTime(t: number, now: number): string {
  return dayKey(t) === dayKey(now) ? fmtTime(t) : `demain ${fmtTime(t)}`
}

/** Current hour → end of today (at least the next 12 hours). */
function TodayStrip({ hours, facing, now }: { hours: HourPoint[]; facing: number; now: number }) {
  const startHour = now - (now % 3600_000) // start of the current hour
  const today = dayKey(now)
  let strip = hours.filter((h) => h.t >= startHour && dayKey(h.t) === today)
  if (strip.length < 12) strip = hours.filter((h) => h.t >= startHour).slice(0, 12)
  if (strip.length === 0) return null

  return (
    <section className={styles.today} aria-label="Aujourd’hui heure par heure">
      <h2 className={styles.sectionTitle}>Aujourd’hui</h2>
      <ol className={styles.strip}>
        {strip.map((h) => {
          const rating = surfRating(h, facing)
          const type = h.wind_direction != null ? windType(h.wind_direction, facing) : null
          const isNewDay = dayKey(h.t) !== today
          return (
            <li key={h.t} className={styles.hour}>
              <span className={styles.hourTime}>
                {isNewDay && new Date(h.t).getHours() === 0 ? 'demain ' : ''}
                {fmtHour(h.t)}
              </span>
              <RatingDot score={rating?.score ?? null} />
              <span className={styles.hourSwell}>{fmtMeters(h.swell_height)}</span>
              <span className={styles.hourSub}>{fmtSeconds(h.swell_period)}</span>
              <span className={styles.hourWind}>
                <DirectionArrow fromDeg={h.wind_direction} size={16} />
              </span>
              <span className={styles.hourSub}>
                {h.wind_speed != null ? Math.round(h.wind_speed) : '–'}
                {type === 'offshore' ? ' off' : type === 'onshore' ? ' on' : ''}
              </span>
            </li>
          )
        })}
      </ol>
      <p className={styles.legend}>Note /5 · houle · période · vent (km/h, off = offshore, on = onshore)</p>
    </section>
  )
}

function NextDays({ hours, facing, now }: { hours: HourPoint[]; facing: number; now: number }) {
  const days = dailySummaries(hours, facing, now, 3)
  if (days.length === 0) return null
  return (
    <Card title="Prochains jours">
      <ul className={styles.days}>
        {days.map((d) => (
          <li key={d.day} className={styles.day}>
            <span className={styles.dayName}>{fmtDayShort(d.day)}</span>
            <RatingDot score={d.bestRating} />
            <span>
              Houle max <b>{fmtMeters(d.maxSwell)}</b>
            </span>
            <span>
              Vent moy. <b>{fmtKmh(d.avgWind)}</b>
            </span>
          </li>
        ))}
      </ul>
      <p className={styles.note}>Meilleure note de la journée (7 h–20 h).</p>
    </Card>
  )
}
