// Écume mark: a curling wave crest with foam dots. Original artwork, MIT.
// Same drawing as public/favicon.svg (which adds the ink tile behind it).

const WAVE_PATH =
  'M4 54 C 13 52, 16 39, 24 31 C 32 22, 45 18, 54 24 C 61 29, 59 40, 50 40 C 44 40, 42 33, 47 31 C 40 29, 34 33, 32 41 C 30 48, 33 53, 39 56 L 4 56 Z'

export function LogoMark({
  size = 32,
  waveColor = 'var(--lagoon)',
  foamColor = 'var(--foam)',
  tile,
  title,
}: {
  size?: number
  waveColor?: string
  foamColor?: string
  /** Optional rounded tile behind the mark (app icon look). */
  tile?: string
  title?: string
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      {tile && <rect width="64" height="64" rx="16" fill={tile} />}
      <path d={WAVE_PATH} fill={waveColor} />
      <circle cx="57" cy="15" r="3" fill={foamColor} />
      <circle cx="50" cy="10.5" r="2" fill={foamColor} />
      <circle cx="61.5" cy="22" r="1.6" fill={foamColor} />
      <circle cx="44" cy="13" r="1.3" fill={foamColor} />
    </svg>
  )
}
