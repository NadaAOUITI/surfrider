import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { registerSW } from 'virtual:pwa-register'
import { startSync } from './db/sync'

// Auto-update the service worker so a new deploy is picked up on next launch.
registerSW({ immediate: true })

// Push pending data now, on reconnect, and when the app comes back to the foreground.
startSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
