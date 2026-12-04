import type { RainVsDry } from '../lib/stats'
import { fmtInt, fmtPct } from './format'
import d from './dashboard.module.css'

export function RainPollution({ r }: { r: RainVsDry }) {
  const rows = [
    { key: 'wet', label: `Après de la pluie (≥ ${r.thresholdMm} mm sur 48 h)`, rate: r.wet, tone: d.barWet },
    { key: 'dry', label: `Temps sec (< ${r.thresholdMm} mm sur 48 h)`, rate: r.dry, tone: d.barDry },
  ]
  const ratio = r.wet.pct != null && r.dry.pct ? r.wet.pct / r.dry.pct : null
  return (
    <section className={d.section} aria-labelledby="rain-title">
      <h2 id="rain-title" className={d.sectionTitle}>
        Pluie et pollution
      </h2>
      <p className={d.caption}>
        Part des sessions avec une pollution signalée, selon la pluie tombée dans les 48 heures avant la session.
        {ratio != null && ratio >= 1.5 && (
          <>
            {' '}
            Après la pluie, les signalements sont <b>{ratio.toFixed(1).replace('.', ',')} fois plus fréquents</b>.
          </>
        )}
      </p>
      <div className={d.rainRows}>
        {rows.map((row) => (
          <div key={row.key} className={d.rainRow}>
            <p className={d.rainLabel}>{row.label}</p>
            <p className={d.rainNumber}>{fmtPct(row.rate.pct)}</p>
            <div className={d.rainTrack} aria-hidden="true">
              <div className={`${d.rainBar} ${row.tone}`} style={{ width: `${row.rate.pct ?? 0}%` }} />
            </div>
            <p className={d.kpiHint}>
              {fmtInt(row.rate.part)} sessions avec pollution sur {fmtInt(row.rate.total)}
            </p>
          </div>
        ))}
      </div>
      <p className={d.muted}>
        {r.excluded > 0
          ? `${fmtInt(r.excluded)} session${r.excluded > 1 ? 's' : ''} sans données de conditions ${r.excluded > 1 ? 'sont exclues' : 'est exclue'} de cette comparaison uniquement.`
          : 'Toutes les sessions ont des données de conditions.'}
      </p>
      <p className={d.note}>Indication basée sur les déclarations des surfeurs et les données Open-Meteo.</p>
    </section>
  )
}
