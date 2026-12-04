// "Mes sessions": this month, week streak, best session, impact, badges, history.

import { useMemo, useState } from 'react'
import { BigButton, Card, IconWave, SyncBadge, WaveHeader } from '../components'
import { RatingBadge } from '../components/conditions/bits'
import { fmtMeters, fmtSeconds } from '../components/conditions/format'
import { BadgeGrid } from '../components/personal/BadgeGrid'
import { ImpactBlock } from '../components/personal/ImpactBlock'
import { useNow, useSpots, useUserSessions } from '../db/hooks'
import type { Session, User } from '../db/types'
import { computeBadges } from '../lib/badges'
import { bestSession, groupByMonth, plural, thisMonth, weekStreak } from '../lib/personalStats'
import { POLLUTION_LABELS } from '../lib/labels'
import { POLLUTION_ICONS } from '../lib/pollutionIcons'
import { ratingLabel, WIND_TYPE_LABELS } from '../lib/surf'
import { formatDuration } from '../lib/time'
import s from './screen.module.css'
import styles from './MesSessions.module.css'
import { SessionSheet } from './SessionSheet'

const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })

const fmtDate =(iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })

export default function MesSessions({ user, onLog }: { user: User; onLog: () => void }) {
  const sessions = useUserSessions(user.id)
  const spots = useSpots()
  const [open, setOpen] = useState<Session | null>(null)
  const spotName = useMemo(() => {
    const names = new Map(spots.map((sp) => [sp.id, sp.name]))
    return (id: string) => names.get(id) ?? 'Spot inconnu'
  }, [spots])

  return (
    <>
      <WaveHeader
        title="Mes sessions"
        subtitle={sessions?.length ? plural(sessions.length, 'session enregistrée', 'sessions enregistrées') : undefined}
        right={<SyncBadge />}
      />
      <main className={s.page}>
        {sessions === undefined ? (
          <div className={s.center} aria-busy="true" />
        ) : sessions.length === 0 ? (
          <Card tone="sand" featured>
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true">
                🏄
              </span>
              <h2>Ton carnet est vide</h2>
              <p>
                Chaque session déclarée aide Surfrider à surveiller la qualité de l’eau, même hors saison. Ça prend 10
                secondes.
              </p>
              <BigButton size="lg" icon={<IconWave size={28} />} onClick={onLog}>
                Déclarer ma première session
              </BigButton>
            </div>
          </Card>
        ) : (
          <Content user={user} sessions={sessions} spotName={spotName} onOpen={setOpen} />
        )}
      </main>
      {open && <SessionSheet session={open} spotName={spotName(open.spot_id)} onClose={() => setOpen(null)} />}
    </>
  )
}

function Content({
  user,
  sessions,
  spotName,
  onOpen,
}: {
  user: User
  sessions: Session[]
  spotName: (id: string) => string
  onOpen: (s: Session) => void
}) {
  const now = new Date(useNow())
  const month = thisMonth(sessions, now)
  const streak = weekStreak(sessions, now)
  const best = bestSession(sessions)
  const badges = computeBadges(sessions)
  const groups = groupByMonth(sessions)

  return (
    <>
      <section aria-labelledby="month-title" className={styles.block}>
        <h2 id="month-title" className={styles.title}>
          Ce mois-ci
        </h2>
        <dl className={styles.tiles}>
          <div className={styles.tile}>
            <dt>Sessions</dt>
            <dd>{month.sessions}</dd>
          </div>
          <div className={styles.tile}>
            <dt>Heures à l’eau</dt>
            <dd>{nf1.format(month.hours)}</dd>
          </div>
          <div className={`${styles.tile} ${styles.tileWide}`}>
            <dt>Spot préféré</dt>
            <dd className={styles.tileText}>{month.favoriteSpotId ? spotName(month.favoriteSpotId) : '–'}</dd>
          </div>
        </dl>
      </section>

      <Card title="Série" tone="ink">
        <p className={styles.streak}>
          {streak.weeks > 0 ? (
            <>
              <b>{plural(streak.weeks, 'semaine')}</b> d’affilée 🌊
            </>
          ) : (
            'Pas de série en cours : une session cette semaine pour la lancer !'
          )}
        </p>
        <ol className={styles.dots} aria-label="Les 8 dernières semaines">
          {streak.last8.map((on, i) => (
            <li key={i} className={on ? styles.dotOn : styles.dot}>
              <span className="visually-hidden">
                {i === 7 ? 'Cette semaine' : `Il y a ${7 - i} semaine${7 - i > 1 ? 's' : ''}`} :{' '}
                {on ? 'au moins une session' : 'aucune session'}
              </span>
            </li>
          ))}
        </ol>
        <p className={styles.dotsLegend} aria-hidden="true">
          <span>il y a 8 sem.</span>
          <span>cette semaine</span>
        </p>
      </Card>

      {best && best.conditions?.rating != null && (
        <Card title="Ma meilleure session" tone="sun" featured>
          <button type="button" className={styles.bestButton} onClick={() => onOpen(best)}>
            <span className={styles.bestSpot}>{spotName(best.spot_id)}</span>
            <span className={styles.bestMeta}>
              {fmtDate(best.start_at)} · {formatDuration(best.duration_min)}
            </span>
            <span className={styles.bestRow}>
              <RatingBadge score={best.conditions.rating} label={ratingLabel(best.conditions.rating)} />
              <span>
                Houle <b>{fmtMeters(best.conditions.swell_height)}</b> · {fmtSeconds(best.conditions.swell_period)}
              </span>
            </span>
          </button>
        </Card>
      )}

      <ImpactBlock userId={user.id} sessions={sessions} spotName={spotName} />

      <BadgeGrid badges={badges} />

      <section aria-labelledby="history-title" className={styles.block}>
        <h2 id="history-title" className={styles.title}>
          Historique
        </h2>
        {groups.map((g) => (
          <div key={g.key} className={styles.month}>
            <h3 className={styles.monthTitle}>
              {g.label} <span>· {plural(g.sessions.length, 'session')}</span>
            </h3>
            <ul className={styles.list}>
              {g.sessions.map((x) => (
                <li key={x.id}>
                  <SessionRow session={x} spotName={spotName(x.spot_id)} onOpen={() => onOpen(x)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </>
  )
}

function SessionRow({ session: x, spotName, onOpen }: { session: Session; spotName: string; onOpen: () => void }) {
  const c = x.conditions
  const types = [...new Set(x.pollution.map((p) => p.type))]
  return (
    <button type="button" className={styles.row} onClick={onOpen}>
      <span className={styles.rowMain}>
        <span className={styles.rowSpot}>{spotName}</span>
        <span className={styles.rowMeta}>
          {fmtDate(x.start_at)} · {formatDuration(x.duration_min)}
        </span>
        {c && (
          <span className={styles.rowMeta}>
            {fmtMeters(c.swell_height)} · {fmtSeconds(c.swell_period)}
            {c.wind_type && ` · ${WIND_TYPE_LABELS[c.wind_type]}`}
          </span>
        )}
      </span>
      <span className={styles.rowSide}>
        {c?.rating != null ? (
          <RatingBadge score={c.rating} label={ratingLabel(c.rating)} size="sm" />
        ) : (
          <span className={styles.noRating}>–</span>
        )}
        {types.length > 0 && (
          <span className={styles.pollution}>
            {types.map((t) => (
              <span key={t} title={POLLUTION_LABELS[t]} aria-hidden="true">
                {POLLUTION_ICONS[t]}
              </span>
            ))}
            <span className="visually-hidden">Pollution : {types.map((t) => POLLUTION_LABELS[t]).join(', ')}</span>
          </span>
        )}
      </span>
    </button>
  )
}
