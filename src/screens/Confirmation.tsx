// Screen 4 – confirmation: saved ✓ → new badge(s) → impact line → RewardSlot → buttons.

import { BigButton, IconCheck, SyncBadge, WaveHeader } from '../components'
import { BadgeCelebration } from '../components/personal/BadgeGrid'
import { RewardSlot } from '../components/RewardSlot'
import { useSpot, useUserSessions } from '../db/hooks'
import type { Session, User } from '../db/types'
import type { Badge } from '../lib/badges'
import { useSpotRank } from '../lib/community'
import { ordinalFr, sessionsInMonthOf } from '../lib/personalStats'
import { formatDuration } from '../lib/time'
import s from './screen.module.css'
import styles from './Confirmation.module.css'

export default function Confirmation({
  user,
  session,
  newBadges,
  onHome,
  onSessions,
}: {
  user: User
  session: Session
  newBadges: Badge[]
  onHome: () => void
  onSessions: () => void
}) {
  const spot = useSpot(session.spot_id)
  const sessions = useUserSessions(user.id)
  const rank = useSpotRank(user.id, session.spot_id, session.start_at)
  const nth = sessions ? sessionsInMonthOf(sessions, session.start_at) : 0

  return (
    <>
      <WaveHeader title="Merci !" />
      <main className={s.page}>
        <section className={styles.hero} role="status">
          <span className={styles.check}>
            <IconCheck size={56} />
          </span>
          <h2 className={styles.title}>Session enregistrée</h2>
          <p className={styles.summary}>
            {formatDuration(session.duration_min)} à {spot?.name ?? '…'}
          </p>
          <SyncBadge />
        </section>

        <BadgeCelebration badges={newBadges} />

        {rank != null ? (
          <p className={styles.impact}>
            Tu es le <b>{ordinalFr(rank)}</b> surfeur à documenter ce spot ce mois-ci.
          </p>
        ) : rank === null && nth > 0 ? (
          <p className={styles.impact}>
            Ta <b>{ordinalFr(nth, true)}</b> session ce mois-ci.
          </p>
        ) : null}

        <RewardSlot session={session} />

        <BigButton size="lg" onClick={onSessions} autoFocus>
          Voir mes sessions
        </BigButton>
        <BigButton variant="secondary" onClick={onHome}>
          Retour à l’accueil
        </BigButton>
      </main>
    </>
  )
}
