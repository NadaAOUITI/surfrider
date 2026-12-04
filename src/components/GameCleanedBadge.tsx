import styles from './GameCleanedBadge.module.css'

/** Green badge on a spot cleared in the game "Nettoie le spot" (game progress, not water quality). */
export function GameCleanedBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span className={styles.badge} title="Tu as nettoyé ce spot dans le jeu « Nettoie le spot »">
      🟢 {compact ? 'Assaini (jeu)' : 'Spot assaini via le jeu « Nettoie le spot »'}
    </span>
  )
}
