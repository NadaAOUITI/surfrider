// Screen 1 – Home.

import { useEffect, useMemo, useState } from 'react'
import { BigButton, Card, IconPin, IconRepeat, IconTimer, IconWave, LinkButton, Logo, SyncBadge, WaveHeader } from '../components'
import { ConditionsCard } from '../components/conditions/ConditionsCard'
import { useFavoriteIds, useLastSession, useSpot, useSpots } from '../db/hooks'
import type { Session, Spot, User } from '../db/types'
import { nearest, type LatLng } from '../lib/geo'
import { getCachedFix, locate, warmUpLocation } from '../lib/location'
import { formatDayFr, formatDuration } from '../lib/time'
import s from './screen.module.css'

export default function Home({
  user,
  onLogNow,
  onRepeat,
  onStartTimer,
  onOpenSpot,
  onOpenSpots,
}: {
  user: User
  onLogNow: (lastSpotId: string | null) => void
  onRepeat: (last: Session) => void
  onStartTimer: (lastSpotId: string | null) => void
  onOpenSpot: (spotId: string) => void
  onOpenSpots: () => void
}) {
  const last = useLastSession(user.id)
  const [position, requestPosition] = useHomePosition()
  const lastSpotId = last?.spot_id ?? null
  const conditionsSpot = useConditionsSpot(position, lastSpotId)

  return (
    <>
      <WaveHeader eyebrow={<Logo size="sm" tone="dark" />} title={`Salut ${user.nickname}`} right={<SyncBadge />} />
      <main className={s.page}>
        <BigButton size="xl" icon={<IconWave size={32} />} sublabel="Noter ma session" onClick={() => onLogNow(lastSpotId)}>
          J’ai surfé
        </BigButton>
        {last && (
          <BigButton variant="secondary" icon={<IconRepeat size={26} />} onClick={() => onRepeat(last)}>
            Même chose que la dernière fois
          </BigButton>
        )}
        <BigButton
          variant="secondary"
          icon={<IconTimer size={28} />}
          sublabel="Lancer le chrono"
          onClick={() => onStartTimer(lastSpotId)}
        >
          Je pars surfer
        </BigButton>

        {conditionsSpot ? (
          <ConditionsCard spot={conditionsSpot} onOpen={() => onOpenSpot(conditionsSpot.id)} />
        ) : (
          <Card title="Conditions de surf">
            <p className={s.hint}>Ajoute un spot en favori ⭐ pour voir ses conditions ici.</p>
            <LinkButton onClick={requestPosition}>Utiliser ma position</LinkButton>
          </Card>
        )}
        <LinkButton className={s.back} onClick={onOpenSpots}>
          Tous les spots et leurs conditions →
        </LinkButton>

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
          Prévisions : Open-Meteo.com (CC BY 4.0) · Logiciel libre (MIT) · Nuit de l’Info 2026
          <br />
          <a href="/surfrider" className={s.footerLink}>
            Espace Surfrider : voir les données collectées
          </a>
        </p>
      </main>
    </>
  )
}

/** Position for "nearest spot": cached fix, or a background fix if GPS is already allowed. */
function useHomePosition(): [LatLng | null, () => void] {
  const [pos, setPos] = useState<LatLng | null>(() => getCachedFix())
  useEffect(() => {
    let cancelled = false
    void warmUpLocation().then((fix) => {
      if (!cancelled && fix) setPos(fix)
    })
    return () => {
      cancelled = true
    }
  }, [])
  // Explicit request (may show the permission prompt).
  const request = () =>
    void locate().then((res) => {
      if (res.ok) setPos(res.fix)
    })
  return [pos, request]
}

/** First favourite, otherwise the nearest spot, otherwise the last session's spot. */
function useConditionsSpot(position: LatLng | null, lastSpotId: string | null): Spot | null {
  const favorites = useFavoriteIds()
  const spots = useSpots()
  const lastSpot = useSpot(lastSpotId)
  return useMemo(() => {
    const fav = favorites.map((id) => spots.find((sp) => sp.id === id)).find(Boolean)
    if (fav) return fav
    if (position && spots.length) return nearest(spots, position)
    return lastSpot ?? null
  }, [favorites, spots, position, lastSpot])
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
