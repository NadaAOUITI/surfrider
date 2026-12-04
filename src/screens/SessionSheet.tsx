// Everything recorded for one session, in plain French (bottom sheet).

import { useEffect, useRef, type ReactNode } from 'react'
import { BigButton, IconClose } from '../components'
import { RatingBadge } from '../components/conditions/bits'
import { fmtCelsius, fmtKmh, fmtMeters, fmtSeconds } from '../components/conditions/format'
import type { Crowd, Session } from '../db/types'
import { FLAG_LABELS } from '../lib/flagLabels'
import { CROWD_LABELS, POLLUTION_LABELS, PRODUCT_LABELS, SEVERITY_LABELS } from '../lib/labels'
import { POLLUTION_ICONS } from '../lib/pollutionIcons'
import { inSeason } from '../lib/stats'
import { ratingLabel, WIND_TYPE_LABELS } from '../lib/surf'
import { formatDuration } from '../lib/time'
import styles from './MesSessions.module.css'
import sheet from './useSaveFlow.module.css'

const fmtLongDate = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

export function SessionSheet({ session: x, spotName, onClose }: { session: Session; spotName: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus()
    }
  }, [onClose])

  const c = x.conditions
  const crowd = (Object.keys(CROWD_LABELS) as Array<keyof Crowd>).filter((k) => x[k] > 0)

  return (
    <div
      className={sheet.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-sheet-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={sheet.sheet}>
        <div className={styles.sheetHead}>
          <div>
            <h2 id="session-sheet-title" className={sheet.title}>
              {spotName}
            </h2>
            <p className={styles.sheetDate}>{fmtLongDate(x.start_at)}</p>
          </div>
          <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label="Fermer">
            <IconClose size={26} />
          </button>
        </div>

        <dl className={styles.facts}>
          <Fact label="Horaires">
            {fmtTime(x.start_at)} → {fmtTime(x.end_at)} ({formatDuration(x.duration_min)})
          </Fact>
          <Fact label="Saisie">{x.mode === 'timer' ? 'Avec le chrono' : 'Déclarée après coup'}</Fact>
          <Fact label="Saison de surveillance">
            {inSeason(x.start_at) ? 'Pendant la saison' : 'Hors saison : donnée précieuse'}
          </Fact>
        </dl>

        <h3 className={styles.sheetSection}>Conditions</h3>
        {c ? (
          <dl className={styles.facts}>
            {c.rating != null && (
              <Fact label="Note">
                <RatingBadge score={c.rating} label={ratingLabel(c.rating)} size="sm" />
              </Fact>
            )}
            <Fact label="Vagues">
              {fmtMeters(c.wave_height)} · {fmtSeconds(c.wave_period)}
            </Fact>
            <Fact label="Houle">
              {fmtMeters(c.swell_height)} · {fmtSeconds(c.swell_period)}
            </Fact>
            <Fact label="Vent">
              {fmtKmh(c.wind_speed)}
              {c.wind_type && ` · ${WIND_TYPE_LABELS[c.wind_type]}`}
            </Fact>
            {c.tide_trend && <Fact label="Marée">{c.tide_trend === 'montante' ? 'Montante' : 'Descendante'}</Fact>}
            <Fact label="Eau">{fmtCelsius(c.sea_temp)}</Fact>
            {c.rain_48h_mm != null && <Fact label="Pluie sur 48 h">{Math.round(c.rain_48h_mm)} mm</Fact>}
          </dl>
        ) : (
          <p className={styles.none}>Pas encore récupérées (elles arriveront à la prochaine connexion).</p>
        )}

        <h3 className={styles.sheetSection}>Pollution</h3>
        {x.pollution.length ? (
          <ul className={styles.plainList}>
            {x.pollution.map((p) => (
              <li key={p.type}>
                <span aria-hidden="true">{POLLUTION_ICONS[p.type]}</span> {POLLUTION_LABELS[p.type]} :{' '}
                <b>{SEVERITY_LABELS[p.severity].toLowerCase()}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.none}>Aucune pollution signalée.</p>
        )}

        <h3 className={styles.sheetSection}>Fréquentation</h3>
        {crowd.length ? (
          <ul className={styles.plainList}>
            {crowd.map((k) => (
              <li key={k}>
                {CROWD_LABELS[k]} : <b>{x[k]}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.none}>Non renseignée.</p>
        )}

        <h3 className={styles.sheetSection}>Produits utilisés</h3>
        {x.products.length ? (
          <p className={styles.plain}>{x.products.map((p) => PRODUCT_LABELS[p]).join(', ')}</p>
        ) : (
          <p className={styles.none}>Aucun produit renseigné.</p>
        )}

        {x.flags.length > 0 && (
          <>
            <h3 className={styles.sheetSection}>À vérifier</h3>
            <ul className={styles.plainList}>
              {x.flags.map((f) => (
                <li key={f}>{FLAG_LABELS[f] ?? f}</li>
              ))}
            </ul>
          </>
        )}

        <p className={styles.none}>
          {x.sync_status === 'synced' ? 'Envoyée à Surfrider.' : 'Enregistrée sur ton téléphone, envoi dès que possible.'}
        </p>

        <BigButton variant="secondary" size="md" onClick={onClose}>
          Fermer
        </BigButton>
      </div>
    </div>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.fact}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
