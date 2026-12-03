import type { ReactNode } from 'react'
import styles from './WaveHeader.module.css'

/** Dark ocean top bar ending in a wave. `right` holds e.g. the sync badge. */
export function WaveHeader({ title, subtitle, right }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div>
          <h1 className={styles.title}>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {right}
      </div>
      <svg className={styles.wave} viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 18 C 60 0, 110 0, 170 18 S 290 36, 400 12 V40 H0 Z" fill="var(--ocean-400)" />
        <path d="M0 28 C 70 12, 130 14, 200 28 S 320 40, 400 24 V40 H0 Z" fill="var(--foam)" />
      </svg>
    </header>
  )
}
