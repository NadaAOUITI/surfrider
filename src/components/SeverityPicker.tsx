import type { Severity } from '../db/types'
import { SEVERITY_LABELS } from '../lib/labels'
import styles from './SeverityPicker.module.css'

const LEVELS: Severity[] = [1, 2, 3]

/** 3-level segmented control (radio group) for a pollution observation. */
export function SeverityPicker({
  label,
  value,
  onChange,
}: {
  label: string
  value: Severity
  onChange: (v: Severity) => void
}) {
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      <div role="radiogroup" aria-label={`Intensité : ${label}`} className={styles.group}>
        {LEVELS.map((lvl) => (
          <button
            key={lvl}
            type="button"
            role="radio"
            aria-checked={value === lvl}
            className={`${styles.option} ${value === lvl ? styles.selected : ''}`}
            onClick={() => onChange(lvl)}
          >
            {SEVERITY_LABELS[lvl]}
          </button>
        ))}
      </div>
    </div>
  )
}
