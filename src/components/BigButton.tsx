import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styles from './BigButton.module.css'

export interface BigButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary = main action (dark ocean), secondary = outlined, danger = destructive/stop. */
  variant?: 'primary' | 'secondary' | 'danger'
  /** xl: hero action on a screen (88px), lg: 64px, md: 48px. */
  size?: 'xl' | 'lg' | 'md'
  icon?: ReactNode
  /** Optional second line under the label. */
  sublabel?: ReactNode
  /** Take the full width of the container (default true). */
  block?: boolean
}

export function BigButton({
  variant = 'primary',
  size = 'lg',
  icon,
  sublabel,
  block = true,
  className,
  children,
  type = 'button',
  ...rest
}: BigButtonProps) {
  const cls = [styles.button, styles[variant], styles[size], block && styles.block, className]
    .filter(Boolean)
    .join(' ')
  return (
    <button type={type} className={cls} {...rest}>
      {icon && <span className={styles.icon}>{icon}</span>}
      <span className={styles.text}>
        <span className={styles.label}>{children}</span>
        {sublabel && <span className={styles.sublabel}>{sublabel}</span>}
      </span>
    </button>
  )
}

/** Inline text action ("changer"), still a 48px touch target. */
export function LinkButton({
  className,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={[styles.link, className].filter(Boolean).join(' ')} {...rest} />
}
