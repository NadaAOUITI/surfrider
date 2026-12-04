import type { Activity } from '../db/types'
import type { DashFilters } from '../lib/stats'

export type PeriodPreset = '30d' | '3m' | '12m' | 'all' | 'custom'

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  '30d': '30 derniers jours',
  '3m': '3 mois',
  '12m': '12 mois',
  all: 'Tout',
  custom: 'Dates…',
}

export interface FilterState {
  period: PeriodPreset
  /** yyyy-mm-dd, used when period = custom. */
  customFrom: string
  customTo: string
  spotIds: string[]
  activities: Activity[]
  includeDemo: boolean
}

export const DEFAULT_FILTERS: FilterState = {
  period: '12m',
  customFrom: '',
  customTo: '',
  spotIds: [],
  activities: [],
  includeDemo: true,
}

/** Local date input "yyyy-mm-dd" → ISO at the start (or end) of that day, device time. */
function dayBound(date: string, end: boolean): string | null {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return null
  return (end ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d)).toISOString()
}

export function toStatsFilters(f: FilterState, now = new Date()): DashFilters {
  let from: string | null = null
  let to: string | null = null
  const back = (fn: (d: Date) => void) => {
    const d = new Date(now)
    fn(d)
    return d.toISOString()
  }
  switch (f.period) {
    case '30d':
      from = back((d) => d.setDate(d.getDate() - 30))
      break
    case '3m':
      from = back((d) => d.setMonth(d.getMonth() - 3))
      break
    case '12m':
      from = back((d) => d.setFullYear(d.getFullYear() - 1))
      break
    case 'custom':
      from = f.customFrom ? dayBound(f.customFrom, false) : null
      to = f.customTo ? dayBound(f.customTo, true) : null
      break
    case 'all':
      break
  }
  return { from, to, spotIds: f.spotIds, activities: f.activities, includeDemo: f.includeDemo }
}
