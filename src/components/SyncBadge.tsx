import { useOnline, usePendingCount, useSyncState } from '../db/hooks'
import { requestSync } from '../db/sync'
import { IconCheck, IconCloudOff, IconSync } from './icons'
import styles from './SyncBadge.module.css'

export interface SyncBadgeViewProps {
  pending: number
  online: boolean
  syncing: boolean
  onRetry?: () => void
}

/** Pure view, easy to show in every state (see the component gallery). */
export function SyncBadgeView({ pending, online, syncing, onRetry }: SyncBadgeViewProps) {
  if (pending === 0) {
    return (
      <p className={`${styles.badge} ${styles.ok}`} role="status">
        <IconCheck size={20} /> Tout est synchronisé
      </p>
    )
  }

  const label = `${pending} session${pending > 1 ? 's' : ''} en attente`
  const detail = !online ? 'hors ligne' : syncing ? 'envoi…' : null

  return (
    <button
      type="button"
      className={`${styles.badge} ${styles.pending}`}
      onClick={onRetry}
      disabled={!online || syncing}
      role="status"
      aria-label={`${label}${detail ? `, ${detail}` : ''}. Toucher pour réessayer.`}
    >
      {online ? <IconSync size={20} className={syncing ? styles.spin : undefined} /> : <IconCloudOff size={20} />}
      <span>
        {label}
        {detail && <span className={styles.detail}> · {detail}</span>}
      </span>
    </button>
  )
}

/** Connected badge: live pending count from IndexedDB + network/sync state. */
export function SyncBadge() {
  const pending = usePendingCount()
  const online = useOnline()
  const { syncing } = useSyncState()
  return <SyncBadgeView pending={pending} online={online} syncing={syncing} onRetry={() => void requestSync()} />
}
