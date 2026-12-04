// Screen 2b – quick log. Everything is pre-filled: "Enregistrer" works at once
// (home → "J'ai surfé" → "Enregistrer" = 2 taps).

import { useEffect, useRef, useState } from 'react'
import { BigButton, Card, IconArrowLeft, IconPin, LinkButton, WaveHeader } from '../components'
import { db } from '../db/db'
import { useSpot } from '../db/hooks'
import { getUserSessions } from '../db/repo'
import type { Session, User } from '../db/types'
import { distanceM, formatDistance, nearest } from '../lib/geo'
import { locate } from '../lib/location'
import { mostUsedSpot } from '../lib/personalStats'
import { addMinutes, combineLocal, durationMin, formatDuration, toDateInput, toTimeInput } from '../lib/time'
import type { Draft } from './draft'
import s from './screen.module.css'
import SpotPicker from './SpotPicker'
import { useSaveFlow } from './useSaveFlow'

/** Farther than this from every spot, the GPS guess is ignored for the usual spot. */
const NEAR_SPOT_M = 2000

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
  // GPS unavailable, or nearest spot more than 2 km away → the most-used spot.
  useEffect(() => {
    if (!needsGps) return
    let cancelled = false
    const locked = (d: Draft) => d.spotSource === 'manual' || d.spotSource === 'timer'
    void (async () => {
      const res = await locate()
      if (cancelled) return
      const usual = mostUsedSpot(await getUserSessions(user.id))
      if (cancelled) return
      setLocating(false)
      if (!res.ok) {
        if (usual) setDraft((d) => (locked(d) ? d : { ...d, spotId: usual, spotSource: 'usual' }))
        // GPS refused/unavailable and no spot at all: let the user pick from the list.
        else if (!spotIdRef.current) setPicker(true)
        return
      }
      const { lat, lng, accuracy } = res.fix
      const gps = { lat, lng, accuracy }
      const best = nearest(await db.spots.toArray(), res.fix)
      const near = best && distanceM(res.fix, best) <= NEAR_SPOT_M ? best : null
      setDraft((d) => {
        if (locked(d)) return { ...d, gps }
        if (near) return { ...d, gps, spotId: near.id, spotSource: 'gps' }
        if (usual) return { ...d, gps, spotId: usual, spotSource: 'usual' }
        return best ? { ...d, gps, spotId: best.id, spotSource: 'gps' } : { ...d, gps }
      })
    })()
    return () => {
      cancelled = true
    }
  }, [needsGps, setDraft, user.id])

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
          <IconArrowLeft size={20} /> Retour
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
              {draft.spotSource === 'usual' && ' · ton spot habituel'}
              {draft.spotSource === 'gps' && ' · spot le plus proche'}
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
