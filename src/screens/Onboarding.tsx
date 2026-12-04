// Screen 0 – first launch. Shown once, until the local profile is cleared.

import { useState, type FormEvent } from 'react'
import { BigButton, Card, Chip, ChipGroup, WaveHeader } from '../components'
import { createProfile } from '../db/repo'
import { ACTIVITIES, type Activity } from '../db/types'
import { ACTIVITY_LABELS } from '../lib/labels'
import { navigate } from '../lib/router'
import s from './screen.module.css'

const MAX_NICKNAME = 30

export default function Onboarding() {
  const [nickname, setNickname] = useState('')
  const [activity, setActivity] = useState<Activity | null>(null)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)

  const valid = nickname.trim().length > 0 && activity !== null && consent
  const missing = [
    !nickname.trim() && 'un pseudo',
    !activity && 'ton activité',
    !consent && 'ton accord',
  ].filter(Boolean)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || busy || !activity) return
    setBusy(true)
    await createProfile({ nickname, activity, consent_share: consent })
    // The profile live query switches App to the home screen.
  }

  return (
    <>
      <WaveHeader title="Bienvenue !" subtitle="Note tes sessions, aide Surfrider à protéger l’océan." />
      <form className={`${s.page} ${s.withBar}`} onSubmit={submit} noValidate>
        <a
          href="/"
          className={s.back}
          onClick={(e) => {
            e.preventDefault()
            navigate('/')
          }}
        >
          ← Retour au site
        </a>
        <p className={s.hint}>
          Pas de compte, pas de mot de passe : ton pseudo reste sur ton téléphone avec un identifiant anonyme.
        </p>

        <label className={s.field}>
          <span className={s.fieldLabel}>Ton pseudo</span>
          <input
            className={s.input}
            value={nickname}
            onChange={(e) => setNickname(e.target.value.slice(0, MAX_NICKNAME))}
            autoComplete="nickname"
            enterKeyHint="done"
            placeholder="ex. Léa64"
          />
        </label>

        <div className={s.field}>
          <span className={s.fieldLabel} id="activity-label">
            Ton activité
          </span>
          <ChipGroup label="Ton activité">
            {ACTIVITIES.map((a) => (
              <Chip key={a} selected={activity === a} onToggle={() => setActivity(a)}>
                {ACTIVITY_LABELS[a]}
              </Chip>
            ))}
          </ChipGroup>
        </div>

        <Card tone="sand">
          <label className={s.checkboxRow}>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>J’accepte que mes données de session soient partagées avec Surfrider Foundation</span>
          </label>
          <p className={s.hint}>
            Durée, spot et observations servent à défendre un suivi de la qualité de l’eau toute l’année.
          </p>
        </Card>

        <div className={s.bottomBar}>
          <BigButton type="submit" size="lg" disabled={!valid || busy}>
            C’est parti
          </BigButton>
          {!valid && <p className={s.hint}>Il manque {missing.join(', ')}.</p>}
        </div>
      </form>
    </>
  )
}
