import { useEffect, useState } from 'react'
import type { Session } from '../db/types'
import { useSpot } from '../db/hooks'
import { countSpotReports } from '../game/data'
import { gamePath, navigate } from '../lib/router'
import styles from './RewardSlot.module.css'

/**
 * Mini-game slot on the confirmation screen: "Nettoie le spot" for the spot
 * just logged (its bricks are the pollution reports of that spot).
 */
export function RewardSlot({ session }: { session: Session }) {
  const spot = useSpot(session.spot_id)
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    let cancelled = false
    void countSpotReports(session.spot_id).then((n) => !cancelled && setCount(n))
    return () => {
      cancelled = true
    }
  }, [session.spot_id])

  const href = gamePath(session.spot_id)
  return (
    <a
      data-slot="reward"
      href={href}
      className={styles.card}
      onClick={(e) => {
        e.preventDefault()
        navigate(href)
      }}
    >
      <span className={styles.icon} aria-hidden="true">
        🧽
      </span>
      <span className={styles.text}>
        <b>Nettoie le spot</b>
        <span>
          {count ? `${count} signalement${count > 1 ? 's' : ''} à ${spot?.name ?? 'ce spot'}` : `Casse la pollution de ${spot?.name ?? 'ce spot'}`}
        </span>
      </span>
      <span className={styles.play} aria-hidden="true">
        ▶
      </span>
    </a>
  )
}
