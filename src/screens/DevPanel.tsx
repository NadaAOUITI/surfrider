// TEMPORARY (step 1): lets you exercise the data layer before the real
// screens exist. Removed once screens 0–4 are built.

import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/db'
import { useOnline, usePendingCount, useProfile, useSyncState } from '../db/hooks'
import { clearProfile, createProfile, saveSession } from '../db/repo'
import { supabase } from '../db/supabase'
import { requestSync } from '../db/sync'
import { formatDuration } from '../lib/time'

export default function DevPanel() {
  const profile = useProfile()
  const pending = usePendingCount()
  const sync = useSyncState()
  const online = useOnline()
  const spotCount = useLiveQuery(() => db.spots.count(), [], 0)
  const sessions = useLiveQuery(() => db.sessions.orderBy('start_at').reverse().limit(5).toArray(), [], [])

  async function addTestSession() {
    if (!profile) return
    const spots = await db.spots.toArray()
    const spot = spots[Math.floor(Math.random() * spots.length)]
    const end = new Date()
    const start = new Date(end.getTime() - profile.usual_duration_min * 60_000)
    await saveSession(profile, {
      spot_id: spot.id,
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      mode: 'manual',
      products: ['creme_solaire'],
    })
  }

  return (
    <main className="dev">
      <h1>SurfTrack – test de la couche données</h1>
      <p className="muted">Écran temporaire (étape 1).</p>

      <ul>
        <li>Supabase configuré : {supabase ? 'oui' : 'non (.env manquant)'}</li>
        <li>En ligne : {online ? 'oui' : 'non'}</li>
        <li>Spots en local : {spotCount}</li>
        <li>
          Sync : {sync.syncing ? 'en cours…' : pending === 0 ? 'Tout est synchronisé' : `${pending} session(s) en attente`}
        </li>
        {sync.lastError && <li className="error">Dernière erreur : {sync.lastError}</li>}
      </ul>

      {profile === null && (
        <button onClick={() => createProfile({ nickname: 'Testeur', activity: 'surf', consent_share: true })}>
          Créer un profil test
        </button>
      )}

      {profile && (
        <>
          <p>
            Profil : <b>{profile.nickname}</b> ({profile.activity}) · durée habituelle{' '}
            {formatDuration(profile.usual_duration_min)} · {profile.sync_status}
          </p>
          <button onClick={addTestSession}>Ajouter une session test</button>
          <button onClick={() => requestSync()}>Synchroniser maintenant</button>
          <button onClick={() => clearProfile()}>Oublier le profil</button>
        </>
      )}

      <h2>Dernières sessions</h2>
      <ul>
        {sessions.map((s) => (
          <li key={s.id}>
            {new Date(s.start_at).toLocaleString('fr-FR')} · {formatDuration(s.duration_min)} · {s.sync_status}
          </li>
        ))}
      </ul>
    </main>
  )
}
