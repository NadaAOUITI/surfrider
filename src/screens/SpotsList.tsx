// Spots list: favourites first, then by distance; current rating when cached.

import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { IconArrowLeft, IconSearch, LinkButton, WaveHeader } from '../components'
import { RatingBadge, StarButton } from '../components/conditions/bits'
import { GameCleanedBadge } from '../components/GameCleanedBadge'
import { db } from '../db/db'
import { useCleanedSpots } from '../lib/gameCleaned'
import { useFavoriteIds, useNow, useSpots } from '../db/hooks'
import { distanceM, formatDistance, type LatLng } from '../lib/geo'
import { getCachedFix, warmUpLocation } from '../lib/location'
import { closestHour, surfRating } from '../lib/surf'
import { normalize } from '../lib/text'
import s from './screen.module.css'
import picker from './SpotPicker.module.css'
import styles from './SpotsList.module.css'

export default function SpotsList({ onBack, onOpenSpot }: { onBack: () => void; onOpenSpot: (spotId: string) => void }) {
  const spots = useSpots()
  const favorites = useFavoriteIds()
  const forecasts = useLiveQuery(() => db.forecasts.toArray(), [], [])
  const now = useNow()
  const cleaned = useCleanedSpots()
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState<LatLng | null>(() => getCachedFix())

  useEffect(() => {
    void warmUpLocation().then((fix) => fix && setPosition(fix))
  }, [])

  const rows = useMemo(() => {
    const q = normalize(query.trim())
    const favRank = new Map(favorites.map((id, i) => [id, i]))
    const scoreBySpot = new Map(
      forecasts.map((f) => {
        const spot = spots.find((sp) => sp.id === f.spot_id)
        const h = closestHour(f.hours, now, 60)
        return [f.spot_id, spot && h ? (surfRating(h, spot.facing_deg) ?? null) : null] as const
      }),
    )
    return spots
      .filter((sp) => !q || normalize(`${sp.name} ${sp.city ?? ''}`).includes(q))
      .map((sp) => ({
        ...sp,
        fav: favRank.get(sp.id),
        distance: position ? distanceM(position, sp) : null,
        rating: scoreBySpot.get(sp.id) ?? null,
      }))
      .sort((a, b) => {
        if (a.fav !== undefined || b.fav !== undefined) return (a.fav ?? Infinity) - (b.fav ?? Infinity)
        if (a.distance !== null && b.distance !== null) return a.distance - b.distance
        return a.name.localeCompare(b.name, 'fr')
      })
  }, [spots, favorites, forecasts, position, query, now])

  return (
    <>
      <WaveHeader title="Spots" subtitle="Favoris d’abord, puis les plus proches" />
      <main className={s.page}>
        <LinkButton className={s.back} onClick={onBack}>
          <IconArrowLeft size={20} /> Accueil
        </LinkButton>

        <label className={picker.search}>
          <IconSearch />
          <span className="visually-hidden">Rechercher un spot</span>
          <input
            className={s.input}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher (nom ou ville)"
          />
        </label>

        <ul className={picker.list}>
          {rows.map((sp) => (
            <li key={sp.id} className={styles.row}>
              <button type="button" className={`${picker.item} ${styles.main}`} onClick={() => onOpenSpot(sp.id)}>
                <span className={picker.itemName}>{sp.name}</span>
                <span className={picker.itemMeta}>
                  {sp.city}
                  {sp.distance !== null && ` · ${formatDistance(sp.distance)}`}
                </span>
                {cleaned[sp.id] && <GameCleanedBadge compact />}
                {sp.rating && (
                  <span className={styles.rating}>
                    <RatingBadge score={sp.rating.score} label={sp.rating.label} size="sm" />
                  </span>
                )}
              </button>
              <StarButton spotId={sp.id} spotName={sp.name} />
            </li>
          ))}
          {rows.length === 0 && <li className={s.hint}>Aucun spot ne correspond à « {query} ».</li>}
        </ul>
        <p className={s.hint}>La note s’affiche pour les spots dont les prévisions ont déjà été chargées.</p>
      </main>
    </>
  )
}
