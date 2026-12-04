import type { ReactNode } from 'react'
import { ContourPattern } from './brand/ContourPattern'
import { WaveDivider } from './brand/WaveDivider'
import styles from './WaveHeader.module.css'

/** Dark ink top block with contour lines, ending in a wave. `right` holds e.g. the sync badge. */
export function WaveHeader({
  title,
  subtitle,
  right,
  eyebrow,
}: {
  title: ReactNode
  subtitle?: ReactNode
  right?: ReactNode
  /** Small element above the title (e.g. the logo). */
  eyebrow?: ReactNode
}) {
  return (
    <header className={styles.header}>
      <ContourPattern color="var(--lagoon)" opacity={0.22} />
      <div className={styles.inner}>
        <div className={styles.titles}>
          {eyebrow}
          <h1 className={styles.title}>{title}</h1>
          {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        </div>
        {right}
      </div>
      <WaveDivider from="transparent" to="var(--foam)" accent="var(--lagoon)" />
    </header>
  )
}
