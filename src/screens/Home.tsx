// Screen 1 – Home.

import { useEffect } from 'react'
import { BigButton, Card, IconPin, IconTimer, IconWave, SyncBadge, WaveHeader } from '../components'
import { useLastSession, useSpot } from '../db/hooks'
import type { Session, User } from '../db/types'
import { warmUpLocation } from '../lib/location'
import { formatDayFr, formatDuration } from '../lib/time'
import s from './screen.module.css'

export default function Home({
  user,
  onLogNow,
  onStartTimer,
}: {
  user: User
  onLogNow: (lastSpotId: string | null) => void
  onStartTimer: (lastSpotId: string | null) => void
}) {
  const last = useLastSession(user.id)

  // Fetch a GPS fix early (only if already allowed) so the quick log is instant.
  useEffect(() => {
    void warmUpLocation()
  }, [])

  const lastSpotId = last?.spot_id ?? null

  return (
    <>
      <WaveHeader title={`Salut ${user.nickname}`} right={<SyncBadge />} />
      <main className={s.page}>
        <BigButton size="xl" icon={<IconWave size={32} />} sublabel="Noter ma session" onClick={() => onLogNow(lastSpotId)}>
          J’ai surfé
        </BigButton>
        <BigButton
          variant="secondary"
          icon={<IconTimer size={28} />}
          sublabel="Lancer le chrono"
          onClick={() => onStartTimer(lastSpotId)}
        >
          Je pars surfer
        </BigButton>

        {last === undefined ? null : last ? (
          <LastSessionCard session={last} />
        ) : (
          <Card title="Dernière session">
            <p className={s.hint}>Aucune session pour l’instant. À l’eau !</p>
          </Card>
        )}

        <p className={s.footer}>
          Tes sessions aident Surfrider Foundation à surveiller la qualité de l’eau.
          <br />
          Logiciel libre (MIT) · Nuit de l’Info 2026
        </p>
      </main>
    </>
  )
}

function LastSessionCard({ session }: { session: Session }) {
  const spot = useSpot(session.spot_id)
  return (
    <Card title="Dernière session">
      <p className={s.spotLine}>
        <IconPin size={22} />
        <b>{spot?.name ?? '…'}</b>
        {spot?.city && <span className={s.hint}>{spot.city}</span>}
      </p>
      <p className={s.hint}>
        {formatDayFr(session.start_at)} · {formatDuration(session.duration_min)}
      </p>
    </Card>
  )
}
