// Badges grid: unlocked in colour, locked greyed out with what is left to do.

import type { Badge } from '../../lib/badges'
import styles from './personal.module.css'

export function BadgeGrid({ badges }: { badges: Badge[] }) {
  const count = badges.filter((b) => b.unlocked).length
  return (
    <section className={styles.section} aria-labelledby="badges-title">
      <h2 id="badges-title" className={styles.sectionTitle}>
        Mes badges <span className={styles.count}>{count}/{badges.length}</span>
      </h2>
      <ul className={styles.badges}>
        {badges.map((b) => (
          <li key={b.id} className={b.unlocked ? styles.badge : `${styles.badge} ${styles.locked}`}>
            <span className={styles.badgeIcon} aria-hidden="true">
              {b.emoji}
            </span>
            <span className={styles.badgeName}>{b.name}</span>
            <span className={styles.badgeRule}>
              {b.unlocked ? (
                <>
                  <span className="visually-hidden">Débloqué : </span>
                  {b.rule}
                </>
              ) : (
                <>
                  <span className="visually-hidden">Pas encore débloqué. </span>
                  {b.remaining}
                </>
              )}
            </span>
            {!b.unlocked && b.target > 1 && (
              <span className={styles.progress} aria-hidden="true">
                <span style={{ width: `${(100 * b.current) / b.target}%` }} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** "Nouveau badge : Sentinelle !" with a pop animation (none with reduced motion). */
export function BadgeCelebration({ badges }: { badges: Badge[] }) {
  if (badges.length === 0) return null
  return (
    <section className={styles.celebration} aria-live="polite">
      {badges.map((b, i) => (
        <div key={b.id} className={styles.newBadge} style={{ animationDelay: `${150 + i * 200}ms` }}>
          <span className={styles.newBadgeIcon} aria-hidden="true">
            {b.emoji}
          </span>
          <p>
            <b>Nouveau badge : {b.name} !</b>
            <span>{b.rule}</span>
          </p>
        </div>
      ))}
    </section>
  )
}
