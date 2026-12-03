// Full-screen spot chooser: search, sorted by distance when GPS is known,
// and "add a new spot" saved at the current GPS position.

import { useMemo, useState, type FormEvent } from 'react'
import { BigButton, IconClose, IconPin, IconPlus, IconSearch } from '../components'
import { useFavoriteIds, useSpots } from '../db/hooks'
import { addSpot } from '../db/repo'
import type { User } from '../db/types'
import { distanceM, formatDistance, type LatLng } from '../lib/geo'
import { locate } from '../lib/location'
import { normalize } from '../lib/text'
import s from './screen.module.css'
import styles from './SpotPicker.module.css'

export default function SpotPicker({
  user,
  position,
  selectedId,
  onPick,
  onClose,
}: {
  user: User
  position: LatLng | null
  selectedId: string | null
  onPick: (spotId: string) => void
  onClose: () => void
}) {
  const spots = useSpots()
  const favorites = useFavoriteIds()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)

  // Favourites first, then nearest (or alphabetical without GPS).
  const list = useMemo(() => {
    const q = normalize(query.trim())
    const favRank = new Map(favorites.map((id, i) => [id, i]))
    const withDistance = spots.map((sp) => ({
      ...sp,
      fav: favRank.get(sp.id),
      distance: position ? distanceM(position, sp) : null,
    }))
    const filtered = q
      ? withDistance.filter((sp) => normalize(`${sp.name} ${sp.city ?? ''}`).includes(q))
      : withDistance
    return filtered.sort((a, b) => {
      if (a.fav !== undefined || b.fav !== undefined) return (a.fav ?? Infinity) - (b.fav ?? Infinity)
      return a.distance !== null && b.distance !== null ? a.distance - b.distance : a.name.localeCompare(b.name, 'fr')
    })
  }, [spots, favorites, query, position])

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-labelledby="spot-picker-title">
      <header className={styles.header}>
        <h2 id="spot-picker-title">{adding ? 'Nouveau spot' : 'Choisir un spot'}</h2>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Fermer">
          <IconClose />
        </button>
      </header>

      {adding ? (
        <AddSpotForm user={user} onCancel={() => setAdding(false)} onAdded={onPick} />
      ) : (
        <div className={styles.body}>
          <label className={styles.search}>
            <IconSearch />
            <span className="visually-hidden">Rechercher un spot</span>
            <input
              className={s.input}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher (nom ou ville)"
              autoFocus={!position}
            />
          </label>
          {!position && <p className={s.hint}>Position GPS indisponible : choisis ton spot dans la liste.</p>}

          <ul className={styles.list}>
            {list.map((sp) => (
              <li key={sp.id}>
                <button
                  type="button"
                  className={`${styles.item} ${sp.id === selectedId ? styles.selected : ''}`}
                  onClick={() => onPick(sp.id)}
                  aria-current={sp.id === selectedId}
                >
                  <span className={styles.itemName}>{sp.name}</span>
                  <span className={styles.itemMeta}>
                    {sp.city}
                    {sp.distance !== null && ` · ${formatDistance(sp.distance)}`}
                  </span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className={s.hint}>Aucun spot ne correspond à « {query} ».</li>}
          </ul>

          <div className={styles.addBar}>
            <BigButton variant="secondary" size="md" icon={<IconPlus />} onClick={() => setAdding(true)}>
              Ajouter un nouveau spot ici
            </BigButton>
          </div>
        </div>
      )}
    </div>
  )
}

function AddSpotForm({
  user,
  onCancel,
  onAdded,
}: {
  user: User
  onCancel: () => void
  onAdded: (spotId: string) => void
}) {
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [status, setStatus] = useState<'idle' | 'locating' | 'error'>('idle')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setStatus('locating')
    const res = await locate()
    if (!res.ok) {
      setStatus('error')
      return
    }
    const spot = await addSpot({ name, city, lat: res.fix.lat, lng: res.fix.lng, created_by: user.id })
    onAdded(spot.id)
  }

  return (
    <form className={styles.body} onSubmit={submit}>
      <p className={s.spotLine}>
        <IconPin /> Le spot sera enregistré à ta position actuelle.
      </p>
      <label className={s.field}>
        <span className={s.fieldLabel}>Nom du spot</span>
        <input className={s.input} value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} autoFocus />
      </label>
      <label className={s.field}>
        <span className={s.fieldLabel}>Ville (facultatif)</span>
        <input className={s.input} value={city} onChange={(e) => setCity(e.target.value.slice(0, 60))} />
      </label>
      {status === 'error' && (
        <p className={s.errorText}>Impossible d’obtenir ta position. Active la localisation et réessaie.</p>
      )}
      <BigButton type="submit" size="lg" disabled={!name.trim() || status === 'locating'}>
        {status === 'locating' ? 'Localisation…' : 'Enregistrer le spot'}
      </BigButton>
      <BigButton variant="secondary" size="md" onClick={onCancel}>
        Retour à la liste
      </BigButton>
    </form>
  )
}
