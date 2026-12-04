// Small HUD pieces shared by the game and Mode Tempête.

import g from './nettoie.module.css'

/** A tiny surfboard (one per life). */
export function BoardIcon() {
  return (
    <svg width="26" height="10" viewBox="0 0 26 10" aria-hidden="true" focusable="false">
      <path d="M3 1h15q7 0 8 4-1 4-8 4H3Q0 9 0 5t3-4z" fill="#ff6b4a" stroke="#f4fbfa" strokeWidth="1.2" />
      <path d="M3 5h19" stroke="#f4fbfa" strokeWidth="1" />
    </svg>
  )
}

export function Hearts({ lives }: { lives: number }) {
  return (
    <span className={g.lives} aria-label={`${lives} vie${lives > 1 ? 's' : ''}`} role="img">
      {Array.from({ length: Math.max(0, lives) }, (_, i) => (
        <BoardIcon key={i} />
      ))}
    </span>
  )
}

export function MuteButton({ muted, onToggle, withLabel = false }: { muted: boolean; onToggle: () => void; withLabel?: boolean }) {
  return (
    <button
      type="button"
      className={withLabel ? g.textToggle : g.iconButton}
      onClick={onToggle}
      aria-pressed={!muted}
      aria-label={withLabel ? undefined : muted ? 'Activer le son' : 'Couper le son'}
    >
      <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
      {withLabel && (muted ? ' Son coupé' : ' Son activé')}
    </button>
  )
}
