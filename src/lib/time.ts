/** Whole minutes between two ISO timestamps (negative if end is before start). */
export function durationMin(startIso: string, endIso: string): number {
  return Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60_000)
}

/** "1 h 30", "45 min" */
export function formatDuration(min: number): string {
  const sign = min < 0 ? '−' : ''
  const abs = Math.abs(min)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  if (h === 0) return `${sign}${m} min`
  return `${sign}${h} h ${String(m).padStart(2, '0')}`
}
