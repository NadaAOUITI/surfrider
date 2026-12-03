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

/** "01:23:45" for the live timer. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Local date for <input type="date">: "2026-12-03". */
export function toDateInput(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Local time for <input type="time">: "14:05". */
export function toTimeInput(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Local date + local time inputs → ISO (UTC). Returns null on invalid input. */
export function combineLocal(date: string, time: string): string | null {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  if ([y, mo, d, h, mi].some((n) => Number.isNaN(n))) return null
  return new Date(y, mo - 1, d, h, mi).toISOString()
}

/** Shift an ISO timestamp by a number of minutes. */
export function addMinutes(iso: string, min: number): string {
  return new Date(Date.parse(iso) + min * 60_000).toISOString()
}

/** Current time truncated to the minute (time inputs have minute precision). */
export function nowToMinute(now = new Date()): string {
  const d = new Date(now)
  d.setSeconds(0, 0)
  return d.toISOString()
}

/** "aujourd’hui", "hier", or "lun. 2 déc." */
export function formatDayFr(iso: string, now = new Date()): string {
  const day = toDateInput(iso)
  if (day === toDateInput(now.toISOString())) return 'aujourd’hui'
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (day === toDateInput(yesterday.toISOString())) return 'hier'
  return new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
}
