// French number formatting for the dashboard.
const int = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const dec1 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export const fmtInt = (n: number) => int.format(n)
export const fmtHours = (h: number) => `${dec1.format(h)} h`
/** "61 %" (non-breaking space), "–" when undefined. */
export const fmtPct = (p: number | null) => (p == null ? '–' : `${int.format(p)} %`)

/** "1 h 32" / "48 min" */
export function fmtMinutes(min: number | null): string {
  if (min == null) return '–'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min`
}

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
/** "2026-07" → "juil. 26" */
export function fmtMonth(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`
}
/** "2026-07" → "juillet 2026" */
export function fmtMonthLong(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
}
