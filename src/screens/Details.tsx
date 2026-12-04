// Screen 3 – optional details: pollution, crowd, products.

import { useEffect, useMemo } from 'react'
import { BigButton, Card, Chip, ChipGroup, IconArrowLeft, LinkButton, SeverityPicker, Stepper, WaveHeader } from '../components'
import { useLastSession, useUserSessions } from '../db/hooks'
import { computeBadges } from '../lib/badges'
import { POLLUTION_TYPES, PRODUCTS, type Crowd, type PollutionType, type Product, type Session, type User } from '../db/types'
import { CROWD_LABELS, POLLUTION_LABELS, PRODUCT_LABELS } from '../lib/labels'
import type { Draft } from './draft'
import s from './screen.module.css'
import { useSaveFlow } from './useSaveFlow'

const CROWD_KEYS = Object.keys(CROWD_LABELS) as Array<keyof Crowd>

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))

export default function Details({
  user,
  draft,
  setDraft,
  onBack,
  onSaved,
}: {
  user: User
  draft: Draft
  setDraft: (update: (d: Draft) => Draft) => void
  onBack: () => void
  onSaved: (session: Session) => void
}) {
  const last = useLastSession(user.id)
  const sessions = useUserSessions(user.id)
  const { save, saving, reviewSheet } = useSaveFlow({ user, draft, setDraft, onSaved })
  const lastProducts = useMemo(() => last?.products ?? [], [last])
  const sentinel = useMemo(() => (sessions ? computeBadges(sessions).find((b) => b.id === 'sentinelle') : undefined), [sessions])

  // Smart default: the products of the last session, once (the user can untick them).
  const prefill = last !== undefined && !draft.productsSet && draft.products.length === 0
  useEffect(() => {
    if (prefill) setDraft((d) => (d.productsSet ? d : { ...d, products: [...lastProducts], productsSet: true }))
  }, [prefill, lastProducts, setDraft])
  const prefilled = lastProducts.length > 0 && sameSet(draft.products, lastProducts)

  const togglePollution = (type: PollutionType) =>
    setDraft((d) => ({
      ...d,
      pollution: d.pollution.some((p) => p.type === type)
        ? d.pollution.filter((p) => p.type !== type)
        : [...d.pollution, { type, severity: 1 }],
    }))

  const toggleProduct = (p: Product) =>
    setDraft((d) => ({
      ...d,
      productsSet: true,
      products: d.products.includes(p) ? d.products.filter((x) => x !== p) : [...d.products, p],
    }))

  return (
    <>
      <WaveHeader title="Détails" subtitle="Tout est facultatif" />
      <main className={`${s.page} ${s.withBar}`}>
        <LinkButton className={s.back} onClick={onBack}>
          <IconArrowLeft size={20} /> Ma session
        </LinkButton>

        <Card title="Pollution observée">
          <div className={s.stack}>
            {sentinel && !sentinel.unlocked && (
              <p className={s.badgeHint}>
                <span aria-hidden="true">{sentinel.emoji}</span> Ces détails comptent pour ton badge Sentinelle (
                {sentinel.current}/{sentinel.target})
              </p>
            )}
            <ChipGroup label="Pollution observée">
              {POLLUTION_TYPES.map((t) => (
                <Chip
                  key={t}
                  selected={draft.pollution.some((p) => p.type === t)}
                  onToggle={() => togglePollution(t)}
                >
                  {POLLUTION_LABELS[t]}
                </Chip>
              ))}
            </ChipGroup>
            {draft.pollution.map((obs) => (
              <SeverityPicker
                key={obs.type}
                label={POLLUTION_LABELS[obs.type]}
                value={obs.severity}
                onChange={(severity) =>
                  setDraft((d) => ({
                    ...d,
                    pollution: d.pollution.map((p) => (p.type === obs.type ? { ...p, severity } : p)),
                  }))
                }
              />
            ))}
          </div>
        </Card>

        <Card title="Fréquentation du spot">
          {CROWD_KEYS.map((key) => (
            <Stepper
              key={key}
              label={CROWD_LABELS[key]}
              value={draft.crowd[key]}
              onChange={(v) => setDraft((d) => ({ ...d, crowd: { ...d.crowd, [key]: v } }))}
            />
          ))}
        </Card>

        <Card title="Produits utilisés aujourd’hui">
          <div className={s.stack}>
            {prefilled ? (
              <p className={s.hint}>Pré-rempli avec ta dernière session. Touche un produit pour le retirer.</p>
            ) : (
              <BigButton
                variant="secondary"
                size="md"
                disabled={lastProducts.length === 0}
                onClick={() => setDraft((d) => ({ ...d, productsSet: true, products: [...lastProducts] }))}
              >
                Comme la dernière fois
              </BigButton>
            )}
            <ChipGroup label="Produits utilisés aujourd’hui">
              {PRODUCTS.map((p) => (
                <Chip key={p} selected={draft.products.includes(p)} onToggle={() => toggleProduct(p)}>
                  {PRODUCT_LABELS[p]}
                </Chip>
              ))}
            </ChipGroup>
          </div>
        </Card>

        <div className={s.bottomBar}>
          <BigButton size="lg" onClick={() => void save()} disabled={!draft.spotId || saving}>
            Enregistrer
          </BigButton>
          {!draft.spotId && <p className={s.hint}>Choisis d’abord un spot dans « Ma session ».</p>}
        </div>
      </main>
      {reviewSheet}
    </>
  )
}
