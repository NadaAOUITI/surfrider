// Screen 2a – live timer ("Je pars surfer").
// The start timestamp lives in IndexedDB, so the timer survives closing the app.

import { useEffect, useState } from 'react'
import { BigButton, Card, IconPin, LinkButton, SyncBadge, WaveHeader } from '../components'
import { db } from '../db/db'
import { useSpot } from '../db/hooks'
import { clearTimer, updateTimer, type RunningTimer } from '../db/repo'
import type { User } from '../db/types'
import { LONG_DURATION_MIN } from '../lib/flags'
import { nearest } from '../lib/geo'
import { locate } from '../lib/location'
import { addMinutes, combineLocal, durationMin, formatClock, formatDuration, nowToMinute, toDateInput, toTimeInput } from '../lib/time'
import { newTimerDraft, type Draft } from './draft'
import s from './screen.module.css'
import SpotPicker from './SpotPicker'
import styles from './Timer.module.css'

const isTooLong = (startIso: string) => durationMin(startIso, new Date().toISOString()) > LONG_DURATION_MIN

export default function Timer({
  user,
  timer,
  onStopped,
}: {
  user: User
  timer: RunningTimer
  onStopped: (draft: Draft) => void
}) {
  const [now, setNow] = useState(() => Date.now())
  const [picker, setPicker] = useState(false)
  // Reopened after more than 5 h: ask straight away.
  const [forgot, setForgot] = useState<null | 'stop' | 'reopen'>(() => (isTooLong(timer.start_at) ? 'reopen' : null))
  const spot = useSpot(timer.spot_id)

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  // Detect the spot once, unless the user chose one by hand.
  useEffect(() => {
    if (timer.gps || timer.spot_manual) return
    let cancelled = false
    void (async () => {
      const res = await locate()
      if (cancelled || !res.ok) return
      const { lat, lng, accuracy } = res.fix
      const best = nearest(await db.spots.toArray(), res.fix)
      await updateTimer({ gps: { lat, lng, accuracy }, ...(best ? { spot_id: best.id } : {}) })
    })()
    return () => {
      cancelled = true
    }
  }, [timer.gps, timer.spot_manual])

  function finish(endIso: string, ackedFlags: Draft['ackedFlags'] = []) {
    onStopped(newTimerDraft({ ...timer, end_at: endIso, ackedFlags }))
  }

  function stop() {
    if (isTooLong(timer.start_at)) setForgot('stop')
    else finish(nowToMinute())
  }

  return (
    <>
      <WaveHeader title="À l’eau !" right={<SyncBadge />} />
      <main className={`${s.page} ${s.withBar}`}>
        <Card title="Spot" action={<LinkButton onClick={() => setPicker(true)}>changer</LinkButton>}>
          <p className={s.spotLine}>
            <IconPin />
            {spot ? <b>{spot.name}</b> : <span className={s.hint}>Recherche de ta position…</span>}
          </p>
        </Card>

        <section className={styles.clockBox} aria-label="Temps écoulé">
          <p className={styles.clock} role="timer">
            {formatClock(now - Date.parse(timer.start_at))}
          </p>
          <p className={s.hint}>Parti à {toTimeInput(timer.start_at)}</p>
        </section>

        <LinkButton
          className={styles.cancel}
          onClick={() => {
            if (confirm('Annuler ce chrono ? La session ne sera pas enregistrée.')) void clearTimer()
          }}
        >
          Annuler le chrono
        </LinkButton>

        <div className={s.bottomBar}>
          <BigButton variant="danger" size="xl" onClick={stop}>
            Je sors de l’eau
          </BigButton>
        </div>
      </main>

      {forgot && (
        <ForgotSheet
          startIso={timer.start_at}
          usualMin={user.usual_duration_min}
          canContinue={forgot === 'reopen'}
          onCorrect={(endIso) => finish(endIso)}
          onKeep={() => finish(nowToMinute(), ['long_duration'])}
          onContinue={() => setForgot(null)}
        />
      )}

      {picker && (
        <SpotPicker
          user={user}
          position={timer.gps}
          selectedId={timer.spot_id}
          onClose={() => setPicker(false)}
          onPick={(id) => {
            void updateTimer({ spot_id: id, spot_manual: true })
            setPicker(false)
          }}
        />
      )}
    </>
  )
}

/** "Tu as oublié d'arrêter ?" – let the user fix the end time. */
function ForgotSheet({
  startIso,
  usualMin,
  canContinue,
  onCorrect,
  onKeep,
  onContinue,
}: {
  startIso: string
  usualMin: number
  canContinue: boolean
  onCorrect: (endIso: string) => void
  onKeep: () => void
  onContinue: () => void
}) {
  const [endTime, setEndTime] = useState(() => toTimeInput(addMinutes(startIso, usualMin)))

  function correctedEnd(): string | null {
    let end = combineLocal(toDateInput(startIso), endTime)
    if (!end) return null
    if (Date.parse(end) <= Date.parse(startIso)) end = addMinutes(end, 24 * 60) // crossed midnight
    return end
  }

  const end = correctedEnd()
  const [elapsed] = useState(() => durationMin(startIso, new Date().toISOString()))

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="forgot-title">
      <div className={styles.sheet}>
        <h2 id="forgot-title">Tu as oublié d’arrêter ?</h2>
        <p>
          Le chrono tourne depuis <b>{formatDuration(elapsed)}</b> (départ à {toTimeInput(startIso)}).
        </p>
        <label className={s.field}>
          <span className={s.fieldLabel}>Je suis sorti·e de l’eau à</span>
          <input className={s.input} type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
        </label>
        {end && <p className={s.hint}>Durée : {formatDuration(durationMin(startIso, end))}</p>}
        <BigButton size="lg" disabled={!end} onClick={() => end && onCorrect(end)}>
          Corriger l’heure de sortie
        </BigButton>
        <BigButton variant="secondary" size="md" onClick={onKeep}>
          Non, j’ai vraiment surfé {formatDuration(elapsed)}
        </BigButton>
        {canContinue && <LinkButton onClick={onContinue}>Je suis encore à l’eau</LinkButton>}
      </div>
    </div>
  )
}
