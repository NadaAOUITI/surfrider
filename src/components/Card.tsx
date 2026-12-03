import type { ReactNode } from 'react'
import styles from './Card.module.css'

export interface CardProps {
  title?: ReactNode
  /** Small element on the right of the title (e.g. a "changer" link). */
  action?: ReactNode
  /** sand = warm highlight (warnings, tips). */
  tone?: 'default' | 'sand'
  children: ReactNode
  className?: string
}

export function Card({ title, action, tone = 'default', children, className }: CardProps) {
  return (
    <section className={[styles.card, tone === 'sand' && styles.sand, className].filter(Boolean).join(' ')}>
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
