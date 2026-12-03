// French number/time formatting for conditions.

const nf = (digits: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: digits })
const nf1 = nf(1)
const nf0 = nf(0)

export const fmtMeters = (m: number | null) => (m == null ? '–' : `${nf1.format(m)} m`)
export const fmtSeconds = (s: number | null) => (s == null ? '–' : `${nf0.format(s)} s`)
export const fmtKmh = (k: number | null) => (k == null ? '–' : `${nf0.format(k)} km/h`)
export const fmtCelsius = (c: number | null) => (c == null ? '–' : `${nf0.format(c)} °C`)
export const fmtMm = (mm: number) => `${nf0.format(mm)} mm`

/** "14:32" in the device time zone. */
export const fmtTime = (t: number) =>
  new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** "14 h" for the hourly strip. */
export const fmtHour = (t: number) => `${new Date(t).getHours()} h`

/** "ven. 5" */
export const fmtDayShort = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })
}

/** "du nord", "de l’est"… for "vient du nord" / "venant de l’ouest". */
export const COMPASS_FROM: Record<string, string> = {
  N: 'du nord',
  NE: 'du nord-est',
  E: 'de l’est',
  SE: 'du sud-est',
  S: 'du sud',
  SO: 'du sud-ouest',
  O: 'de l’ouest',
  NO: 'du nord-ouest',
}
