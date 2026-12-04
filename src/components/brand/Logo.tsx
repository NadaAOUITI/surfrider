import { LogoMark } from './LogoMark'
import styles from './brand.module.css'

const SIZES = { sm: 24, md: 36, lg: 64 } as const

/**
 * Écume logo: wave mark + lowercase wordmark "écume".
 * `tone="dark"` for dark blocks (light text), default for light backgrounds.
 */
export function Logo({
  size = 'md',
  tone = 'light',
  wordmark = true,
}: {
  size?: keyof typeof SIZES
  tone?: 'light' | 'dark'
  wordmark?: boolean
}) {
  const px = SIZES[size]
  return (
    <span className={`${styles.logo} ${styles[size]} ${tone === 'dark' ? styles.onDark : ''}`}>
      <LogoMark
        size={px}
        tile={tone === 'dark' ? undefined : 'var(--ink)'}
        waveColor="var(--lagoon)"
        foamColor={tone === 'dark' ? 'var(--foam)' : 'var(--sun)'}
        title={wordmark ? undefined : 'écume'}
      />
      {wordmark && <span className={styles.wordmark}>écume</span>}
    </span>
  )
}
