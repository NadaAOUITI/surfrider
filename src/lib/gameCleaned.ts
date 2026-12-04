// Link between the game and the app: spots cleared in "Nettoie le spot" on this
// device (localStorage), shown as a badge on the spot list and spot page.
// Game progress only: it says nothing about the real water quality.

import { useState } from 'react'

const KEY = 'ecume_cleaned_spots'

/** spot id → ISO date of the last clear in the game. */
export function readCleanedSpots(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {}
  } catch {
    return {}
  }
}

export function markSpotCleaned(spotId: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readCleanedSpots(), [spotId]: new Date().toISOString() }))
  } catch {
    // storage unavailable: no badge, the game still works
  }
}

/** Read once per screen (screens remount when navigating back from the game). */
export function useCleanedSpots(): Record<string, string> {
  const [spots] = useState(readCleanedSpots)
  return spots
}
