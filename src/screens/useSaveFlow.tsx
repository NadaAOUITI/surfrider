// Shared "Enregistrer" behaviour: run the flag rules, and if a visible anomaly
// was not acknowledged yet, show the review sheet instead of saving.
// Anomalies never block: "Garder quand même" saves with the flags.

import { useState } from 'react'
import { BigButton, Card, LinkButton } from '../components'
import type { Flag, Session, User } from '../db/types'
import { explainFlag, isSilent, type FlagInput } from '../lib/flags'
import { checkDraft, commitDraft, type Draft } from './draft'
import styles from './useSaveFlow.module.css'

interface Review {
  flags: Flag[]
  visible: Flag[]
  input: FlagInput
}

export function useSaveFlow(opts: {
  user: User
  draft: Draft
  setDraft: (update: (d: Draft) => Draft) => void
  onSaved: (session: Session) => void | Promise<void>
  /** Called when an issue must be fixed in the details screen. */
  onEditDetails?: () => void
}) {
  const { user, draft, setDraft, onSaved, onEditDetails } = opts
  const [review, setReview] = useState<Review | null>(null)
  const [saving, setSaving] = useState(false)

  async function commit(flags: Flag[]) {
    setSaving(true)
    try {
      // awaited: the button stays disabled until we have left the form
      await onSaved(await commitDraft(user, draft, flags))
    } finally {
      setSaving(false)
    }
  }

  async function save() {
    if (saving || !draft.spotId) return
    const { flags, input } = await checkDraft(user, draft)
    const visible = flags.filter((f) => !isSilent(f) && !draft.ackedFlags.includes(f))
    if (visible.length > 0) setReview({ flags, visible, input })
    else await commit(flags)
  }

  const reviewSheet = review && (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="flag-review-title">
      <div className={styles.sheet}>
        <h2 id="flag-review-title" className={styles.title}>
          Vérifie ta session
        </h2>
        {review.visible.map((flag) => {
          const ex = explainFlag(flag, review.input, user.usual_duration_min)
          return (
            <Card key={flag} tone="sand" title={ex.title}>
              <p className={styles.message}>{ex.message}</p>
              {ex.fix && (
                <BigButton
                  size="md"
                  variant="secondary"
                  onClick={() => {
                    setDraft((d) => ({ ...d, ...ex.fix!.patch }))
                    setReview(null)
                  }}
                >
                  {ex.fix.label}
                </BigButton>
              )}
              {ex.editDetails && onEditDetails && (
                <BigButton
                  size="md"
                  variant="secondary"
                  onClick={() => {
                    setReview(null)
                    onEditDetails()
                  }}
                >
                  Corriger les compteurs
                </BigButton>
              )}
            </Card>
          )
        })}
        <BigButton size="lg" onClick={() => void commit(review.flags)} disabled={saving}>
          Garder quand même et enregistrer
        </BigButton>
        <LinkButton onClick={() => setReview(null)}>Modifier</LinkButton>
      </div>
    </div>
  )

  return { save, saving, reviewSheet }
}
