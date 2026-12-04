import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import Root from './Root.tsx'
import { isDashboardPath } from './lib/route'
import { registerSW } from 'virtual:pwa-register'
import { startSync } from './db/sync'

// Auto-update the service worker so a new deploy is picked up on next launch.
registerSW({ immediate: true })

// Push pending data now, on reconnect, and when the app comes back to the foreground.
// Not on the dashboard page, which never touches the device's data.
if (!isDashboardPath()) startSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
