import type { ReactNode } from 'react'
import { IconCheck } from './icons'
import styles from './Chip.module.css'

export interface ChipProps {
  selected: boolean
  onToggle: () => void
  children: ReactNode
  disabled?: boolean
}

/** Toggleable pill for multi-select lists (activities, pollution, products). */
export function Chip({ selected, onToggle, children, disabled }: ChipProps) {
  return (
    <button
      type="button"
      className={`${styles.chip} ${selected ? styles.selected : ''}`}
      aria-pressed={selected}
      onClick={onToggle}
      disabled={disabled}
    >
      {selected && <IconCheck size={18} />}
      <span>{children}</span>
    </button>
  )
}

/** Wrapping row of chips with an accessible group label. */
export function ChipGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={styles.group}>
      {children}
    </div>
  )
}
