// Small HUD pieces shared by the game and Mode Tempête.

import g from './nettoie.module.css'

/**
 * One heart per life. Slots stay in the DOM: a lost heart switches to the
 * `lost` class, whose animation makes it crack and fade out.
 */
export function Hearts({ lives, max = 3 }: { lives: number; max?: number }) {
  const slots = Math.max(max, lives)
  return (
    <span className={g.lives} aria-label={`${lives} cœur${lives > 1 ? 's' : ''}`} role="img">
      {Array.from({ length: slots }, (_, i) => (
        <span key={i} className={i < lives ? g.heart : `${g.heart} ${g.lost}`} aria-hidden="true">
          ❤️
        </span>
      ))}
    </span>
  )
}

export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button type="button" className={g.iconButton} onClick={onClick} aria-label={label}>
      <span aria-hidden="true">{children}</span>
    </button>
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
