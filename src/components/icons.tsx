// Tiny inline icon set (original, MIT). Decorative by default: pair with visible text.
import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function Svg({ size = 24, children, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const IconCheck = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12.5l5 5L20 6.5" />
  </Svg>
)

export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)

export const IconMinus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12h14" />
  </Svg>
)

export const IconSync = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <path d="M20 11a8 8 0 0 0-14.5-4.5M4 13a8 8 0 0 0 14.5 4.5" />
    <path d="M5 3v4h4M19 21v-4h-4" />
  </Svg>
)

export const IconCloudOff = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <path d="M7 18h10a4 4 0 0 0 1.2-7.8A6 6 0 0 0 7.3 8.6 4.7 4.7 0 0 0 7 18z" />
    <path d="M3 3l18 18" />
  </Svg>
)

export const IconWave = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" />
    <path d="M2 10c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2" />
  </Svg>
)

export const IconTimer = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2.5M9 2h6" />
  </Svg>
)

export const IconArrowLeft = (p: IconProps) => (
  <Svg {...p}>
    <path d="M19 12H5M11 5l-7 7 7 7" />
  </Svg>
)

export const IconClose = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
)

export const IconSearch = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </Svg>
)

export const IconPin = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" />
    <circle cx="12" cy="10" r="2.5" />
  </Svg>
)

export const IconHome = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <path d="M3 11l9-7 9 7" />
    <path d="M5.5 9.5V20h13V9.5" />
    <path d="M10 20v-5h4v5" />
  </Svg>
)

/** Logbook: list of sessions. */
export const IconLog = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <rect x="4" y="3" width="16" height="18" rx="3" />
    <path d="M8 8h8M8 12h8M8 16h5" />
  </Svg>
)

export const IconMenu = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
)

export const IconChart = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <path d="M4 20V4M4 20h16" />
    <path d="M8 16v-4M12 16V8M16 16v-6" />
  </Svg>
)

export const IconRepeat = (p: IconProps) => (
  <Svg {...p} strokeWidth={2.5}>
    <path d="M4 12a7 7 0 0 1 12-5l3 3" />
    <path d="M19 4v6h-6" />
    <path d="M20 12a7 7 0 0 1-12 5l-3-3" />
    <path d="M5 20v-6h6" />
  </Svg>
)
