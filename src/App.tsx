// The surfer app, under /app (see src/lib/router.ts for the URLs).
//
//   onboarding ─► /app ─┬─ "J'ai surfé" / "+" ─────────► /app/noter ⇄ /app/noter/details ─► /app/merci
//                       └─ "Je pars surfer" ─► timer ─► /app/noter …
//   tab bar: /app · /app/mes-sessions · [+] · /app/spots · menu (Espace Surfrider)
//
// A running timer lives in IndexedDB: whenever one exists and we are on /app,
// the timer screen is shown, so it survives closing / reloading the app.
// The draft being logged and the confirmed session stay in memory: reloading
// /app/noter or /app/merci falls back to /app.

import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { TabBar, type Tab } from './components/TabBar'
import { useLastSession, useProfile, useRunningTimer } from './db/hooks'
import { claimNewBadges, clearTimer, startTimer } from './db/repo'
import type { Session } from './db/types'
import type { Badge } from './lib/badges'
import { goBack, matchRoute, navigate, PATHS, usePathname } from './lib/router'
import Confirmation from './screens/Confirmation'
import Details from './screens/Details'
import { newManualDraft, newRepeatDraft, type Draft } from './screens/draft'
import Home from './screens/Home'
import MesSessions from './screens/MesSessions'
import Onboarding from './screens/Onboarding'
import QuickLog from './screens/QuickLog'
import s from './screens/screen.module.css'
import SpotDetail from './screens/SpotDetail'
import SpotsList from './screens/SpotsList'
import Timer from './screens/Timer'

export default function App() {
  const profile = useProfile()
  const timer = useRunningTimer()
  const last = useLastSession(profile?.id)
  const pathname = usePathname()
  const route = matchRoute(pathname) ?? { name: 'home' as const }
  const [draft, setDraftState] = useState<Draft | null>(null)
  const [confirmed, setConfirmed] = useState<{ session: Session; badges: Badge[] } | null>(null)

  const setDraft = useCallback((update: (d: Draft) => Draft) => setDraftState((d) => (d ? update(d) : d)), [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  // Flow pages opened without their in-memory state (reload, shared link): back to /app.
  const orphan =
    ((route.name === 'quicklog' || route.name === 'details') && !draft) || (route.name === 'confirm' && !confirmed)
  useEffect(() => {
    if (orphan && profile) navigate(PATHS.home, { replace: true })
  }, [orphan, profile])

  if (profile === undefined || timer === undefined) {
    return <div className={s.center} aria-busy="true" />
  }
  if (profile === null) return <Onboarding />
  if (orphan) return <div className={s.center} aria-busy="true" />

  // State first (flushSync), URL second: the new page never renders without its data.
  const startLog = (d: Draft) => {
    flushSync(() => setDraftState(d))
    navigate(PATHS.quicklog)
  }
  const logAt = (spotId: string | null, chosen = false) => startLog(newManualDraft(profile, spotId, chosen))
  const lastSpotId = last?.spot_id ?? null

  const onSaved = (session: Session) => {
    if (session.mode === 'timer') void clearTimer()
    return claimNewBadges(profile.id)
      .catch((): Badge[] => [])
      .then((badges) => {
        flushSync(() => setConfirmed({ session, badges }))
        // The form is done: "back" from the thank-you page must not reopen it.
        navigate(PATHS.confirm, { replace: true })
        setDraftState(null)
      })
  }

  switch (route.name) {
    case 'confirm':
      return (
        <Confirmation
          user={profile}
          session={confirmed!.session}
          newBadges={confirmed!.badges}
          onHome={() => navigate(PATHS.home, { replace: true })}
          onSessions={() => navigate(PATHS.sessions, { replace: true })}
        />
      )
    case 'quicklog':
      return (
        <QuickLog
          user={profile}
          draft={draft!}
          setDraft={setDraft}
          onBack={() => goBack(PATHS.home)}
          onDetails={() => navigate(PATHS.details)}
          onSaved={onSaved}
        />
      )
    case 'details':
      return (
        <Details
          user={profile}
          draft={draft!}
          setDraft={setDraft}
          onBack={() => goBack(PATHS.quicklog)}
          onSaved={onSaved}
        />
      )
    case 'spot':
      return (
        <SpotDetail
          spotId={route.spotId}
          onBack={() => goBack(PATHS.spots)}
          onLogHere={(spotId) => logAt(spotId, true)}
        />
      )
  }

  // Pages with the tab bar.
  let page
  let tab: Tab
  if (route.name === 'spots') {
    tab = 'spots'
    page = <SpotsList onBack={() => goBack(PATHS.home)} onOpenSpot={(id) => navigate(PATHS.spot(id))} />
  } else if (route.name === 'sessions') {
    tab = 'sessions'
    page = <MesSessions user={profile} onLog={() => logAt(lastSpotId)} />
  } else if (timer) {
    return (
      <Timer
        user={profile}
        timer={timer}
        onStopped={(d) => startLog(d)}
      />
    )
  } else {
    tab = 'home'
    page = (
      <Home
        user={profile}
        onLogNow={(lastSpotId) => logAt(lastSpotId)}
        onRepeat={(session) => startLog(newRepeatDraft(profile, session))}
        onStartTimer={(lastSpotId) =>
          void startTimer({ start_at: new Date().toISOString(), spot_id: lastSpotId, gps: null })
        }
        onOpenSpot={(spotId) => navigate(PATHS.spot(spotId))}
        onOpenSpots={() => navigate(PATHS.spots)}
      />
    )
  }

  return (
    <>
      {page}
      <TabBar active={tab} onPlus={() => logAt(lastSpotId)} />
    </>
  )
}
