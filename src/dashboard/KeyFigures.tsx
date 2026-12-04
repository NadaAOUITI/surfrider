import { useRef } from 'react'
import { FLAG_LABELS } from '../lib/flagLabels'
import { EXCLUSION_LABELS, MONITORING_SEASON, seasonLabel, type KeyFigures } from '../lib/stats'
import { fmtHours, fmtInt, fmtMinutes, fmtPct } from './format'
import d from './dashboard.module.css'

export function AdvocacyBand({ k }: { k: KeyFigures }) {
  const { sessions, hours } = k.offSeason
  return (
    <section className={d.band} aria-labelledby="band-title">
      <h2 id="band-title" className="visually-hidden">
        Sessions hors saison de surveillance
      </h2>
      <div className={d.bandFigures}>
        <p className={d.bandFigure}>
          <span className={d.bandNumber}>{fmtPct(sessions.pct)}</span>
          <span className={d.bandText}>
            des sessions ont lieu <b>hors de la saison de surveillance</b>
            <span className={d.bandSub}>
              {fmtInt(sessions.part)} sessions sur {fmtInt(sessions.total)}
            </span>
          </span>
        </p>
        <p className={d.bandFigure}>
          <span className={d.bandNumber}>{fmtPct(hours.pct)}</span>
          <span className={d.bandText}>
            des heures d’exposition ont lieu <b>hors de la saison de surveillance</b>
            <span className={d.bandSub}>
              {fmtHours(hours.part)} sur {fmtHours(hours.total)}
            </span>
          </span>
        </p>
      </div>
      <p className={d.bandContext}>
        La surveillance réglementaire ne couvre que l’été. Ces sessions sont exposées sans contrôle officiel de la qualité
        de l’eau.
      </p>
      <p className={d.bandNote}>Saison de surveillance considérée : {seasonLabel(MONITORING_SEASON)} (paramétrable)</p>
    </section>
  )
}

export function KeyFigureCards({ k }: { k: KeyFigures }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const excludedByReason = new Map<string, number>()
  for (const e of k.exposure.excluded) excludedByReason.set(e.reason, (excludedByReason.get(e.reason) ?? 0) + 1)

  return (
    <section aria-labelledby="kpi-title" className={d.section}>
      <div className={d.sectionHead}>
        <h2 id="kpi-title" className={d.sectionTitle}>
          Chiffres clés
        </h2>
        <FlaggedBadge k={k} />
      </div>
      <ul className={d.kpis}>
        <Kpi label="Sessions" value={fmtInt(k.sessions)} />
        <Kpi
          label="Temps d’exposition total"
          value={fmtHours(k.exposure.hours)}
          hint={`${fmtInt(k.exposure.usedIds.length)} sessions avec une durée valide`}
        >
          <button type="button" className={d.verifyButton} onClick={() => dialog.current?.showModal()}>
            Vérifier ce chiffre
          </button>
        </Kpi>
        <Kpi label="Surfeurs actifs" value={fmtInt(k.surfers)} hint="pseudonymes distincts" />
        <Kpi
          label="Sessions avec pollution signalée"
          value={fmtPct(k.pollution.pct)}
          hint={`${fmtInt(k.pollution.part)} sur ${fmtInt(k.pollution.total)}`}
        />
        <Kpi label="Durée moyenne d’une session" value={fmtMinutes(k.average.minutes)} />
      </ul>

      {/* Placeholder for the upcoming "Data Detective" feature. */}
      <dialog ref={dialog} className={d.dialog} aria-labelledby="detective-title">
        <h2 id="detective-title" className={d.sectionTitle}>
          Vérifier ce chiffre
        </h2>
        <p className={d.soon}>Bientôt disponible</p>
        <p>
          Le « Data Detective » permettra de remonter aux sessions qui composent ce total et de repérer les données
          douteuses.
        </p>
        <p className={d.muted}>
          Aujourd’hui : {fmtInt(k.exposure.usedIds.length)} sessions comptées
          {k.exposure.excluded.length > 0 && (
            <>
              , {fmtInt(k.exposure.excluded.length)} écartées (
              {[...excludedByReason].map(([r, n]) => `${EXCLUSION_LABELS[r as keyof typeof EXCLUSION_LABELS]} : ${n}`).join(', ')})
            </>
          )}
          .
        </p>
        <form method="dialog">
          <button type="submit" className={d.primaryButton}>
            Fermer
          </button>
        </form>
      </dialog>
    </section>
  )
}

function Kpi({ label, value, hint, children }: { label: string; value: string; hint?: string; children?: React.ReactNode }) {
  return (
    <li className={d.kpi}>
      <span className={d.kpiLabel}>{label}</span>
      <span className={d.kpiValue}>{value}</span>
      {hint && <span className={d.kpiHint}>{hint}</span>}
      {children}
    </li>
  )
}

function FlaggedBadge({ k }: { k: KeyFigures }) {
  const { count, byFlag } = k.flagged
  return (
    <div className={d.flagged}>
      <button type="button" className={d.flaggedButton} aria-describedby="flag-tip">
        <span aria-hidden="true" className={d.flaggedIcon}>
          !
        </span>
        {fmtInt(count)} {count > 1 ? 'sessions signalées' : 'session signalée'}
      </button>
      <div role="tooltip" id="flag-tip" className={d.tooltip}>
        {byFlag.length ? (
          <>
            <p>Incluses dans les chiffres. Types de signalement :</p>
            <ul>
              {byFlag.map((f) => (
                <li key={f.flag}>
                  {FLAG_LABELS[f.flag] ?? f.flag} : {f.count}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p>Aucune session signalée pour ces filtres.</p>
        )}
      </div>
    </div>
  )
}
