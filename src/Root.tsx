import { lazy, Suspense } from 'react'
import App from './App'
import Landing from './landing/Landing'
import { isDashboardPath } from './lib/route'
import { matchGame, usePathname } from './lib/router'

// "Espace Surfrider" dashboard: a separate page, no onboarding, no local data.
// Loaded on demand so the map/chart libraries don't weigh on the surfer app.
const Dashboard = lazy(() => import('./dashboard/Dashboard'))
// "Nettoie le spot" game: no profile needed, loaded on demand.
const Nettoie = lazy(() => import('./game/Nettoie'))

export default function Root() {
  const pathname = usePathname()
  if (pathname === '/') return <Landing />
  const game = matchGame(pathname)
  if (game) {
    return (
      <Suspense fallback={<div aria-busy="true" style={{ minHeight: '100dvh', background: 'var(--ink)' }} />}>
        <Nettoie route={game} />
      </Suspense>
    )
  }
  if (!isDashboardPath(pathname)) return <App />
  return (
    <Suspense fallback={<div aria-busy="true" style={{ minHeight: '100dvh' }} />}>
      <Dashboard />
    </Suspense>
  )
}
