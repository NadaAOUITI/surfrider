// Minimal state-machine router (no router dependency needed for 6 screens).
//
//   onboarding ─► home ─┬─ "J'ai surfé" ──────────────► quicklog ⇄ details ─► confirm ─► home
//                       └─ "Je pars surfer" ─► timer ─► quicklog …
//
// A running timer lives in IndexedDB: whenever one exists and we are "home",
// the timer screen is shown, so it survives closing / reloading the app.

import { useCallback, useEffect, useState } from 'react'
import { useProfile, useRunningTimer } from './db/hooks'
import { clearTimer, startTimer } from './db/repo'
import type { Session } from './db/types'
import Confirmation from './screens/Confirmation'
import Details from './screens/Details'
import { newManualDraft, type Draft } from './screens/draft'
import Home from './screens/Home'
import Onboarding from './screens/Onboarding'
import QuickLog from './screens/QuickLog'
import s from './screens/screen.module.css'
import SpotDetail from './screens/SpotDetail'
import SpotsList from './screens/SpotsList'
import Timer from './screens/Timer'

type Route =
  | { name: 'home' }
  | { name: 'quicklog' }
  | { name: 'details' }
  | { name: 'confirm'; session: Session }
  | { name: 'spots' }
  | { name: 'spot'; spotId: string; from: 'home' | 'spots' }

export default function App() {
  const profile = useProfile()
  const timer = useRunningTimer()
  const [route, setRoute] = useState<Route>({ name: 'home' })
  const [draft, setDraftState] = useState<Draft | null>(null)

  const setDraft = useCallback((update: (d: Draft) => Draft) => setDraftState((d) => (d ? update(d) : d)), [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route.name])

  if (profile === undefined || timer === undefined) {
    return <div className={s.center} aria-busy="true" />
  }
  if (profile === null) return <Onboarding />

  const goHome = () => {
    setDraftState(null)
    setRoute({ name: 'home' })
  }

  const onSaved = (session: Session) => {
    if (session.mode === 'timer') void clearTimer()
    setDraftState(null)
    setRoute({ name: 'confirm', session })
  }

  if (route.name === 'confirm') return <Confirmation session={route.session} onHome={goHome} />

  if ((route.name === 'quicklog' || route.name === 'details') && draft) {
    return route.name === 'quicklog' ? (
      <QuickLog
        user={profile}
        draft={draft}
        setDraft={setDraft}
        onBack={goHome}
        onDetails={() => setRoute({ name: 'details' })}
        onSaved={onSaved}
      />
    ) : (
      <Details
        user={profile}
        draft={draft}
        setDraft={setDraft}
        onBack={() => setRoute({ name: 'quicklog' })}
        onSaved={onSaved}
      />
    )
  }

  const logAt = (spotId: string | null, chosen = false) => {
    setDraftState(newManualDraft(profile, spotId, chosen))
    setRoute({ name: 'quicklog' })
  }

  if (route.name === 'spots') {
    return <SpotsList onBack={goHome} onOpenSpot={(spotId) => setRoute({ name: 'spot', spotId, from: 'spots' })} />
  }

  if (route.name === 'spot') {
    return (
      <SpotDetail
        spotId={route.spotId}
        onBack={() => setRoute(route.from === 'spots' ? { name: 'spots' } : { name: 'home' })}
        onLogHere={(spotId) => logAt(spotId, true)}
      />
    )
  }

  if (timer) {
    return (
      <Timer
        user={profile}
        timer={timer}
        onStopped={(d) => {
          setDraftState(d)
          setRoute({ name: 'quicklog' })
        }}
      />
    )
  }

  return (
    <Home
      user={profile}
      onLogNow={(lastSpotId) => logAt(lastSpotId)}
      onStartTimer={(lastSpotId) =>
        void startTimer({ start_at: new Date().toISOString(), spot_id: lastSpotId, gps: null })
      }
      onOpenSpot={(spotId) => setRoute({ name: 'spot', spotId, from: 'home' })}
      onOpenSpots={() => setRoute({ name: 'spots' })}
    />
  )
}
