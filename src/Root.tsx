import { lazy, Suspense } from 'react'
import App from './App'
import Landing from './landing/Landing'
import { isDashboardPath } from './lib/route'
import { usePathname } from './lib/router'

// "Espace Surfrider" dashboard: a separate page, no onboarding, no local data.
// Loaded on demand so the map/chart libraries don't weigh on the surfer app.
const Dashboard = lazy(() => import('./dashboard/Dashboard'))

export default function Root() {
  const pathname = usePathname()
  if (pathname === '/') return <Landing />
  if (!isDashboardPath(pathname)) return <App />
  return (
    <Suspense fallback={<div aria-busy="true" style={{ minHeight: '100dvh' }} />}>
      <Dashboard />
    </Suspense>
  )
}
