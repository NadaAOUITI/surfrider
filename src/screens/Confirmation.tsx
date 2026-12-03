// Screen 4 – confirmation.

import { BigButton, IconCheck, SyncBadge, WaveHeader } from '../components'
import { RewardSlot } from '../components/RewardSlot'
import { useSpot } from '../db/hooks'
import type { Session } from '../db/types'
import { formatDuration } from '../lib/time'
import s from './screen.module.css'
import styles from './Confirmation.module.css'

export default function Confirmation({ session, onHome }: { session: Session; onHome: () => void }) {
  const spot = useSpot(session.spot_id)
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

        <RewardSlot session={session} />

        <BigButton size="lg" onClick={onHome} autoFocus>
          Retour à l’accueil
        </BigButton>
      </main>
    </>
  )
}
