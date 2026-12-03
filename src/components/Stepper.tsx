import { useEffect, useId, useRef } from 'react'
import { IconMinus, IconPlus } from './icons'
import styles from './Stepper.module.css'

export interface StepperProps {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
}

/**
 * +/− counter. The number is also typeable for big crowds (e.g. 80 swimmers).
 * `max` only bounds typing; outliers are flagged later, never blocked.
 */
export function Stepper({ label, value, onChange, min = 0, max = 99_999 }: StepperProps) {
  const id = useId()
  // Latest value, so fast repeated taps (before React re-renders) all count.
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  }, [value])
  const set = (v: number) => {
    const next = Math.min(max, Math.max(min, v))
    latest.current = next
    onChange(next)
  }

  return (
    <div className={styles.row}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.btn}
          onClick={() => set(latest.current - 1)}
          disabled={value <= min}
          aria-label={`Moins : ${label}`}
        >
          <IconMinus />
        </button>
        <input
          id={id}
          className={styles.value}
          inputMode="numeric"
          pattern="[0-9]*"
          value={String(value)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => set(Number(e.currentTarget.value.replace(/\D/g, '')) || 0)}
        />
        <button
          type="button"
          className={styles.btn}
          onClick={() => set(latest.current + 1)}
          disabled={value >= max}
          aria-label={`Plus : ${label}`}
        >
          <IconPlus />
        </button>
      </div>
    </div>
  )
}
