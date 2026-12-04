// Wave edge between two colour blocks. `from` = colour of the block above,
// `to` = colour of the block below.

import styles from './brand.module.css'

export function WaveDivider({
  from = 'var(--ink)',
  to = 'var(--foam)',
  accent = 'var(--lagoon)',
  height = 36,
}: {
  from?: string
  to?: string
  /** Thin crest line between the two blocks; pass 'none' to hide it. */
  accent?: string
  height?: number
}) {
  return (
    <svg
      className={styles.divider}
      style={{ height, background: from }}
      viewBox="0 0 400 36"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 20 C 55 8, 105 8, 155 20 S 255 34, 305 22 S 372 12, 400 16 V36 H0 Z" fill={to} />
      {/* crest drawn as a line on top of the foam edge (a filled layer under the
          foam would bleed through the anti-aliased bottom row) */}
      {accent !== 'none' && (
        <path
          d="M0 18 C 55 6, 105 6, 155 18 S 255 32, 305 20 S 372 10, 400 14"
          fill="none"
          stroke={accent}
          strokeWidth={5}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  )
}
