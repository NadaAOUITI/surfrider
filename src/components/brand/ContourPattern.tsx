// Bathymetry / contour lines, as a subtle background for dark blocks.
// Absolutely positioned: put it first inside a `position: relative` block.

import styles from './brand.module.css'

const LINES = [
  'M-20 40 C 60 10, 140 70, 220 40 S 380 10, 460 45',
  'M-20 80 C 70 50, 150 110, 230 80 S 390 50, 460 85',
  'M-20 120 C 50 95, 160 150, 240 118 S 380 90, 460 125',
  'M-20 160 C 80 130, 150 190, 250 158 S 400 130, 460 165',
  'M-20 200 C 60 175, 170 228, 240 198 S 390 170, 460 205',
  'M-20 240 C 70 215, 140 268, 230 238 S 380 212, 460 245',
  'M-20 280 C 60 255, 160 305, 250 278 S 400 252, 460 285',
]

export function ContourPattern({ color = 'currentColor', opacity = 0.12 }: { color?: string; opacity?: number }) {
  return (
    <svg
      className={styles.contour}
      viewBox="0 0 440 300"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="none" stroke={color} strokeWidth="1.5" opacity={opacity}>
        {LINES.map((d) => (
          <path key={d} d={d} />
        ))}
        {/* a small "sounding" ring, like on a nautical chart */}
        <ellipse cx="340" cy="120" rx="34" ry="18" />
        <ellipse cx="340" cy="120" rx="18" ry="9" />
      </g>
    </svg>
  )
}
