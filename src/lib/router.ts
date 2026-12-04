// Tiny History-API router (no dependency). Landing page at /, the app under
// /app, the "Espace Surfrider" dashboard at /surfrider.

import { useSyncExternalStore } from 'react'

export type AppRoute =
  | { name: 'home' }
  | { name: 'sessions' }
  | { name: 'spots' }
  | { name: 'spot'; spotId: string }
  | { name: 'quicklog' }
  | { name: 'details' }
  | { name: 'confirm' }

export const PATHS = {
  home: '/app',
  sessions: '/app/mes-sessions',
  spots: '/app/spots',
  spot: (id: string) => `/app/spots/${encodeURIComponent(id)}`,
  quicklog: '/app/noter',
  details: '/app/noter/details',
  confirm: '/app/merci',
  dashboard: '/surfrider',
} as const

const clean = (path: string) => path.replace(/\/+$/, '') || '/'

/** Old or shorthand URLs → their place under /app (null = no redirect). */
export function redirectFor(path: string): string | null {
  const p = clean(path)
  if (p === '/index.html') return '/'
  if (p === '/mes-sessions') return PATHS.sessions
  if (p === '/spots') return PATHS.spots
  const spot = p.match(/^\/spots\/([^/]+)$/)
  if (spot) return `/app/spots/${spot[1]}`
  if (p.startsWith('/app') && matchRoute(p) === null && matchGame(p) === null) return PATHS.home
  return null
}

export function matchRoute(path: string): AppRoute | null {
  const p = clean(path)
  switch (p) {
    case '/app':
      return { name: 'home' }
    case '/app/mes-sessions':
      return { name: 'sessions' }
    case '/app/spots':
      return { name: 'spots' }
    case '/app/noter':
      return { name: 'quicklog' }
    case '/app/noter/details':
      return { name: 'details' }
    case '/app/merci':
      return { name: 'confirm' }
  }
  const spot = p.match(/^\/app\/spots\/([^/]+)$/)
  if (spot) return { name: 'spot', spotId: decodeURIComponent(spot[1]) }
  return null
}

/**
 * "Nettoie le spot" game: /app/nettoie, /app/nettoie/:spotId, /app/nettoie/tempete.
 * Handled outside the surfer app (no profile needed: opened cold by examiners).
 */
export type GameRoute = { mode: 'game'; spotId: string | null } | { mode: 'tempete' }

export function matchGame(path: string): GameRoute | null {
  const p = clean(path)
  if (p === '/app/nettoie') return { mode: 'game', spotId: null }
  if (p === '/app/nettoie/tempete') return { mode: 'tempete' }
  const m = p.match(/^\/app\/nettoie\/([^/]+)$/)
  return m ? { mode: 'game', spotId: decodeURIComponent(m[1]) } : null
}

export const gamePath = (spotId?: string | null) =>
  spotId ? `/app/nettoie/${encodeURIComponent(spotId)}` : '/app/nettoie'

// --- History -------------------------------------------------------------------------

/** Position in this tab's history, to know whether "back" stays inside the app. */
interface HistoryState {
  idx: number
}
const currentIdx = () => (window.history.state as HistoryState | null)?.idx ?? 0

const listeners = new Set<() => void>()
function emit() {
  for (const l of listeners) l()
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (opts.replace) window.history.replaceState({ idx: currentIdx() } satisfies HistoryState, '', to)
  else window.history.pushState({ idx: currentIdx() + 1 } satisfies HistoryState, '', to)
  emit()
}

/** Browser back when there is an in-app page to go back to, else go to `fallback`. */
export function goBack(fallback: string) {
  if (currentIdx() > 0) window.history.back()
  else navigate(fallback, { replace: true })
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname)
}
