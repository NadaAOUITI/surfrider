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
  // Live region so screen readers hear when the state changes.
  return (
    <div role="status" aria-live="polite" className={styles.wrap}>
      {pending === 0 ? (
        <span className={`${styles.badge} ${styles.ok}`}>
          <IconCheck size={20} /> Tout est synchronisé
        </span>
      ) : (
        <button
          type="button"
          className={`${styles.badge} ${styles.pending}`}
          onClick={onRetry}
          disabled={!online || syncing}
          title="Toucher pour réessayer l’envoi"
        >
          {online ? <IconSync size={20} className={syncing ? styles.spin : undefined} /> : <IconCloudOff size={20} />}
          <span>
            {pending} session{pending > 1 ? 's' : ''} en attente
            {!online && <span className={styles.detail}> · hors ligne</span>}
            {online && syncing && <span className={styles.detail}> · envoi…</span>}
          </span>
        </button>
      )}
    </div>
  )
}

/** Connected badge: live pending count from IndexedDB + network/sync state. */
export function SyncBadge() {
  const pending = usePendingCount()
  const online = useOnline()
  const { syncing } = useSyncState()
  return <SyncBadgeView pending={pending} online={online} syncing={syncing} onRetry={() => void requestSync()} />
}
