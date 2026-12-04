// "Espace Surfrider": public dashboard turning surfers' sessions into evidence
// for year-round bathing-water monitoring. Route /surfrider (see main.tsx).

import { useEffect, useMemo, useState } from 'react'
import { WaveHeader } from '../components'
import { downloadCsv, sessionsToCsv } from '../lib/csv'
import { POLLUTION_LABELS, PRODUCT_LABELS } from '../lib/labels'
import {
  applyFilters,
  byMonth,
  byPollutionType,
  byProduct,
  exposureBySpot,
  keyFigures,
  rainVsDry,
  type DashSession,
} from '../lib/stats'
import { HBarChart, MonthChart } from './Charts'
import { DEFAULT_FILTERS, toStatsFilters, type FilterState } from './filters'
import { DemoToggle, FiltersBar, type SpotOption } from './FiltersBar'
import { fmtHours, fmtInt } from './format'
import { AdvocacyBand, KeyFigureCards } from './KeyFigures'
import { RainPollution } from './RainPollution'
import { SpotMap } from './SpotMap'
import { useDashboardData } from './useDashboardData'
import d from './dashboard.module.css'

const MAX_SPOTS_IN_CHART = 12

export default function Dashboard() {
  const { state, retry } = useDashboardData()
  // /surfrider?spot=<id> (link from the game's end screen) pre-filters on that spot.
  const [filters, setFilters] = useState<FilterState>(() => {
    const spot = new URLSearchParams(window.location.search).get('spot')
    return spot ? { ...DEFAULT_FILTERS, spotIds: [spot] } : DEFAULT_FILTERS
  })

  useEffect(() => {
    document.title = 'Espace Surfrider – écume'
  }, [])

  const all = state.status === 'ready' ? state.sessions : null
  const spots = useMemo<SpotOption[]>(() => {
    const m = new Map<string, SpotOption>()
    for (const s of all ?? []) if (!m.has(s.spot_id)) m.set(s.spot_id, { id: s.spot_id, name: s.spot_name, city: s.spot_city })
    return [...m.values()]
  }, [all])
  const filtered = useMemo(() => (all ? applyFilters(all, toStatsFilters(filters)) : []), [all, filters])

  const exportCsv = () => {
    const today = new Date().toISOString().slice(0, 10)
    downloadCsv(sessionsToCsv(filtered), `surftrack-sessions-${today}.csv`)
  }

  return (
    <div className={d.page}>
      <WaveHeader
        title="Espace Surfrider"
        subtitle="Les sessions des surfeurs au service de la qualité de l’eau"
        right={
          <a href="/app" className={d.backLink}>
            ← Retour à l’application
          </a>
        }
      />
      <main className={d.main}>
        <p className={d.demoBanner} role="note">
          <b>Démo</b> · {filters.includeDemo ? 'données de démonstration incluses' : 'données de démonstration masquées'}
        </p>

        <div className={d.toolbar}>
          <FiltersBar value={filters} onChange={setFilters} spots={spots} />
          <div className={d.toolbarEnd}>
            <DemoToggle checked={filters.includeDemo} onChange={(includeDemo) => setFilters({ ...filters, includeDemo })} />
            <button type="button" className={d.textButton} onClick={() => setFilters(DEFAULT_FILTERS)}>
              Réinitialiser les filtres
            </button>
            <button
              type="button"
              className={d.primaryButton}
              onClick={exportCsv}
              disabled={state.status !== 'ready' || filtered.length === 0}
            >
              Exporter en CSV
              {state.status === 'ready' && <span className={d.buttonSub}>{fmtInt(filtered.length)} sessions, anonymisées</span>}
            </button>
          </div>
        </div>

        {state.status === 'loading' && <Skeleton />}
        {state.status === 'error' && (
          <div className={d.stateBox} role="alert">
            <p className={d.stateTitle}>Impossible de charger les données.</p>
            <p className={d.muted}>{state.message}</p>
            <button type="button" className={d.primaryButton} onClick={retry}>
              Réessayer
            </button>
          </div>
        )}
        {state.status === 'ready' &&
          (filtered.length === 0 ? (
            <div className={d.stateBox} role="status">
              <p className={d.stateTitle}>Aucune session pour ces filtres</p>
              <p className={d.muted}>
                {all!.length === 0
                  ? 'La base ne contient encore aucune session.'
                  : 'Élargis la période, choisis d’autres spots ou inclus les données de démonstration.'}
              </p>
            </div>
          ) : (
            <Content sessions={filtered} />
          ))}

        <footer className={d.footer}>
          <p>
            <b>Sources :</b> déclarations des surfeurs via l’application Écume (anonymisées) · conditions de surf et
            pluie : <a href="https://open-meteo.com">Open-Meteo</a> (CC BY 4.0) · fond de carte :{' '}
            <a href="https://www.openstreetmap.org/copyright">© contributeurs OpenStreetMap</a> (ODbL).
          </p>
          <p>
            Les données de démonstration sont fictives. Logiciel libre sous licence MIT · Nuit de l’Info 2026 · Surfrider
            Foundation Europe.
          </p>
        </footer>
      </main>
    </div>
  )
}

function Content({ sessions }: { sessions: DashSession[] }) {
  const k = useMemo(() => keyFigures(sessions), [sessions])
  const months = useMemo(() => byMonth(sessions), [sessions])
  const spotStats = useMemo(() => exposureBySpot(sessions), [sessions])
  const pollution = useMemo(() => byPollutionType(sessions), [sessions])
  const products = useMemo(() => byProduct(sessions), [sessions])
  const rain = useMemo(() => rainVsDry(sessions), [sessions])

  const topSpots = spotStats.filter((s) => s.hours > 0).slice(0, MAX_SPOTS_IN_CHART)
  return (
    <>
      <AdvocacyBand k={k} />
      <KeyFigureCards k={k} />
      <SpotMap spots={spotStats} />
      <section className={d.section} aria-labelledby="charts-title">
        <h2 id="charts-title" className={d.sectionTitle}>
          Analyses
        </h2>
        <div className={d.chartsGrid}>
          <div className={d.chartWide}>
            <MonthChart months={months} />
          </div>
          <HBarChart
            title="Types de pollution signalés"
            caption="Nombre de sessions où chaque type de pollution a été signalé (une session peut en signaler plusieurs)."
            items={pollution.map((p) => ({ label: POLLUTION_LABELS[p.key] ?? p.key, value: p.count }))}
            valueTitle="Sessions"
            categoryTitle="Type de pollution"
            empty="Aucune pollution signalée pour ces filtres."
          />
          <HBarChart
            title="Produits utilisés"
            caption="Nombre de sessions où chaque produit a été déclaré (crème solaire, parfum…), susceptibles de se retrouver dans l’eau."
            items={products.map((p) => ({ label: PRODUCT_LABELS[p.key as keyof typeof PRODUCT_LABELS] ?? p.key, value: p.count }))}
            valueTitle="Sessions"
            categoryTitle="Produit"
            empty="Aucun produit déclaré pour ces filtres."
          />
          <div className={d.chartWide}>
            <HBarChart
              title="Temps d’exposition par spot"
              caption={`Heures passées dans l’eau sur chaque spot${spotStats.length > MAX_SPOTS_IN_CHART ? ` (les ${MAX_SPOTS_IN_CHART} spots les plus fréquentés)` : ''}.`}
              items={topSpots.map((s) => ({ label: s.spot_name, value: s.hours }))}
              valueTitle="Heures d’exposition"
              categoryTitle="Spot"
              format={fmtHours}
              empty="Aucune durée valide pour ces filtres."
            />
          </div>
        </div>
      </section>
      <RainPollution r={rain} />
    </>
  )
}

function Skeleton() {
  return (
    <div className={d.skeleton} aria-busy="true" aria-label="Chargement des données">
      <div className={`${d.skel} ${d.skelBand}`} />
      <div className={d.kpis}>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={`${d.skel} ${d.skelKpi}`} />
        ))}
      </div>
      <div className={`${d.skel} ${d.skelMap}`} />
      <div className={d.chartsGrid}>
        <div className={`${d.skel} ${d.skelChart}`} />
        <div className={`${d.skel} ${d.skelChart}`} />
      </div>
    </div>
  )
}
