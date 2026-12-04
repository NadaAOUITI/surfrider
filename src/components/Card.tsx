import type { ReactNode } from 'react'
import styles from './Card.module.css'

export type CardTone = 'default' | 'sand' | 'ink' | 'lagoon' | 'coral' | 'sun'

export interface CardProps {
  title?: ReactNode
  /** Small element on the right of the title (e.g. a "changer" link). */
  action?: ReactNode
  /** Solid colour fill. sand = warm highlight (warnings, tips); ink = dark block. */
  tone?: CardTone
  /** Featured card: thick 3px outline in a darker shade of its fill. */
  featured?: boolean
  children: ReactNode
  className?: string
}

export function Card({ title, action, tone = 'default', featured = false, children, className }: CardProps) {
  return (
    <section
      className={[styles.card, tone !== 'default' && styles[tone], featured && styles.featured, className]
        .filter(Boolean)
        .join(' ')}
    >
      {(title || action) && (
        <header className={styles.header}>
          {title && <h2 className={styles.title}>{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  )
}
