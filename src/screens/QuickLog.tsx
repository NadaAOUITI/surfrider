// Screen 2b – quick log. Everything is pre-filled: "Enregistrer" works at once
// (home → "J'ai surfé" → "Enregistrer" = 2 taps).

import { useEffect, useRef, useState } from 'react'
import { BigButton, Card, IconArrowLeft, IconPin, LinkButton, WaveHeader } from '../components'
import { db } from '../db/db'
import { useSpot } from '../db/hooks'
import type { Session, User } from '../db/types'
import { distanceM, formatDistance, nearest } from '../lib/geo'
import { locate } from '../lib/location'
import { addMinutes, combineLocal, durationMin, formatDuration, toDateInput, toTimeInput } from '../lib/time'
import type { Draft } from './draft'
import s from './screen.module.css'
import SpotPicker from './SpotPicker'
import { useSaveFlow } from './useSaveFlow'

export default function QuickLog({
  user,
  draft,
  setDraft,
  onBack,
  onDetails,
  onSaved,
}: {
  user: User
  draft: Draft
  setDraft: (update: (d: Draft) => Draft) => void
  onBack: () => void
  onDetails: () => void
  onSaved: (session: Session) => void
}) {
  const spot = useSpot(draft.spotId)
  const [picker, setPicker] = useState(false)
  const needsGps = draft.gps === null && draft.mode === 'manual'
  const [locating, setLocating] = useState(needsGps)
  const { save, saving, reviewSheet } = useSaveFlow({ user, draft, setDraft, onSaved, onEditDetails: onDetails })

  const spotIdRef = useRef(draft.spotId)
  useEffect(() => {
    spotIdRef.current = draft.spotId
  }, [draft.spotId])

  // GPS → nearest spot (never overrides a spot picked by hand or by the timer).
  useEffect(() => {
    if (!needsGps) return
    let cancelled = false
    void (async () => {
      const res = await locate()
      if (cancelled) return
      setLocating(false)
      if (!res.ok) {
        // GPS refused/unavailable and no previous spot: let the user pick from the list.
        if (!spotIdRef.current) setPicker(true)
        return
      }
      const { lat, lng, accuracy } = res.fix
      const best = nearest(await db.spots.toArray(), res.fix)
      setDraft((d) =>
        d.spotSource === 'manual' || d.spotSource === 'timer' || !best
          ? { ...d, gps: { lat, lng, accuracy } }
          : { ...d, gps: { lat, lng, accuracy }, spotId: best.id, spotSource: 'gps' },
      )
    })()
    return () => {
      cancelled = true
    }
  }, [needsGps, setDraft])

  const minutes = durationMin(draft.start_at, draft.end_at)
  const date = toDateInput(draft.start_at)

  function setDate(value: string) {
    const newStart = combineLocal(value, toTimeInput(draft.start_at))
    if (!newStart) return
    const delta = Date.parse(newStart) - Date.parse(draft.start_at)
    setDraft((d) => ({ ...d, start_at: newStart, end_at: new Date(Date.parse(d.end_at) + delta).toISOString() }))
  }
  function setStart(value: string) {
    const v = combineLocal(date, value)
    if (v) setDraft((d) => ({ ...d, start_at: v }))
  }
  function setEnd(value: string) {
    // End follows the start's day; only roll to the next day when it would be before the start.
    let v = combineLocal(date, value)
    if (!v) return
    if (Date.parse(v) <= Date.parse(draft.start_at)) v = addMinutes(v, 24 * 60)
    const end = v
    setDraft((d) => ({ ...d, end_at: end }))
  }

  const detailCount = draft.pollution.length + draft.products.length + (Object.values(draft.crowd).some((n) => n > 0) ? 1 : 0)

  return (
    <>
      <WaveHeader title="Ma session" />
      <main className={`${s.page} ${s.withBar}`}>
        <LinkButton className={s.back} onClick={onBack}>
          <IconArrowLeft size={20} /> Accueil
        </LinkButton>

        <Card title="Spot" action={<LinkButton onClick={() => setPicker(true)}>changer</LinkButton>}>
          <p className={s.spotLine}>
            <IconPin />
            {spot ? (
              <b>{spot.name}</b>
            ) : locating ? (
              <span className={s.hint}>Recherche de ta position…</span>
            ) : (
              <LinkButton onClick={() => setPicker(true)}>Choisir un spot</LinkButton>
            )}
          </p>
          {spot && (
            <p className={s.hint}>
              {spot.city}
              {draft.gps && ` · à ${formatDistance(distanceM(draft.gps, spot))}`}
              {draft.spotSource === 'last' && locating && ' · position en cours…'}
            </p>
          )}
        </Card>

        <Card title="Quand">
          <div className={s.stack}>
            <label className={s.field}>
              <span className={s.fieldLabel}>Date</span>
              <input className={s.input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <div className={s.grid2}>
              <label className={s.field}>
                <span className={s.fieldLabel}>Début</span>
                <input
                  className={s.input}
                  type="time"
                  value={toTimeInput(draft.start_at)}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label className={s.field}>
                <span className={s.fieldLabel}>Fin</span>
                <input
                  className={s.input}
                  type="time"
                  value={toTimeInput(draft.end_at)}
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
            </div>
            <p className={minutes > 0 ? s.bigValue : `${s.bigValue} ${s.errorText}`} aria-live="polite">
              Durée : {formatDuration(minutes)}
            </p>
          </div>
        </Card>

        <div className={s.bottomBar}>
          <BigButton size="lg" onClick={() => void save()} disabled={!draft.spotId || saving}>
            Enregistrer
          </BigButton>
          <LinkButton onClick={onDetails}>
            {detailCount > 0 ? `Modifier les détails (${detailCount})` : 'Ajouter des détails (30 s)'}
          </LinkButton>
        </div>
      </main>

      {reviewSheet}

      {picker && (
        <SpotPicker
          user={user}
          position={draft.gps}
          selectedId={draft.spotId}
          onClose={() => setPicker(false)}
          onPick={(id) => {
            setDraft((d) => ({ ...d, spotId: id, spotSource: 'manual' }))
            setPicker(false)
          }}
        />
      )}
    </>
  )
}
