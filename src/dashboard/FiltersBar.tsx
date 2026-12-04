import { useEffect, useRef } from 'react'
import { Chip } from '../components'
import { ACTIVITIES, type Activity } from '../db/types'
import { ACTIVITY_LABELS } from '../lib/labels'
import { normalize } from '../lib/text'
import { PERIOD_LABELS, type FilterState, type PeriodPreset } from './filters'
import d from './dashboard.module.css'

export interface SpotOption {
  id: string
  name: string
  city: string | null
}

export function FiltersBar({
  value,
  onChange,
  spots,
}: {
  value: FilterState
  onChange: (f: FilterState) => void
  spots: SpotOption[]
}) {
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch })
  const toggleActivity = (a: Activity) =>
    set({ activities: value.activities.includes(a) ? value.activities.filter((x) => x !== a) : [...value.activities, a] })

  return (
    <div className={d.filters} role="search" aria-label="Filtres">
      <fieldset className={d.filterGroup}>
        <legend className={d.filterLabel}>Période</legend>
        <div className={d.segmented}>
          {(Object.keys(PERIOD_LABELS) as PeriodPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              className={d.segment}
              aria-pressed={value.period === p}
              onClick={() => set({ period: p })}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>
        {value.period === 'custom' && (
          <div className={d.dates}>
            <label>
              <span>Du</span>
              <input
                type="date"
                className={d.input}
                value={value.customFrom}
                max={value.customTo || undefined}
                onChange={(e) => set({ customFrom: e.target.value })}
              />
            </label>
            <label>
              <span>au</span>
              <input
                type="date"
                className={d.input}
                value={value.customTo}
                min={value.customFrom || undefined}
                onChange={(e) => set({ customTo: e.target.value })}
              />
            </label>
          </div>
        )}
      </fieldset>

      <div className={d.filterGroup}>
        <span className={d.filterLabel} id="spots-label">
          Spots
        </span>
        <SpotSelect spots={spots} selected={value.spotIds} onChange={(spotIds) => set({ spotIds })} />
      </div>

      <fieldset className={d.filterGroup}>
        <legend className={d.filterLabel}>Activité</legend>
        <div className={d.chips}>
          {ACTIVITIES.map((a) => (
            <Chip key={a} selected={value.activities.includes(a)} onToggle={() => toggleActivity(a)}>
              {ACTIVITY_LABELS[a]}
            </Chip>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

function SpotSelect({
  spots,
  selected,
  onChange,
}: {
  spots: SpotOption[]
  selected: string[]
  onChange: (ids: string[]) => void
}) {
  const ref = useRef<HTMLDetailsElement>(null)

  // Close the dropdown when clicking elsewhere or pressing Escape.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && ref.current?.open) {
        ref.current.open = false
        ref.current.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  const label =
    selected.length === 0
      ? `Tous les spots (${spots.length})`
      : selected.length === 1
        ? (spots.find((s) => s.id === selected[0])?.name ?? '1 spot')
        : `${selected.length} spots sélectionnés`
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
  const sorted = [...spots].sort((a, b) => normalize(a.name).localeCompare(normalize(b.name)))

  return (
    <details className={d.dropdown} ref={ref}>
      <summary className={d.dropdownButton} aria-describedby="spots-label">
        {label}
      </summary>
      <div className={d.dropdownPanel}>
        <div className={d.dropdownActions}>
          <button type="button" className={d.textButton} onClick={() => onChange([])} disabled={!selected.length}>
            Tous les spots
          </button>
        </div>
        <ul className={d.checkList}>
          {sorted.map((s) => (
            <li key={s.id}>
              <label className={d.check}>
                <input type="checkbox" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} />
                <span>
                  {s.name}
                  {s.city && <span className={d.muted}> · {s.city}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}

export function DemoToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={d.toggle}>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={d.toggleTrack} aria-hidden="true" />
      <span>Inclure les données de démonstration</span>
    </label>
  )
}
