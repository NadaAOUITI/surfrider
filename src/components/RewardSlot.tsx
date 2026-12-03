import type { Session } from '../db/types'

/**
 * ============================================================
 *  RESERVED SLOT – MINI-GAME (added in a later feature)
 * ============================================================
 * Rendered on the confirmation screen right after a session is saved.
 * Receives the saved session so the game can react to it (duration,
 * pollution reported, ...). Renders nothing for now.
 */
export function RewardSlot(_props: { session: Session }) {
  return <div data-slot="reward" aria-hidden="true" />
}
