// Landing page (/): what Écume is, why it matters, and "Commencer" → /app.

import type { ReactNode } from 'react'
import { ContourPattern, IconWave, Logo, WaveDivider } from '../components'
import { navigate, PATHS } from '../lib/router'
import { seasonLabel } from '../lib/stats'
import l from './Landing.module.css'

/** In-app link: no page reload. */
function Go({ to, className, children }: { to: string; className: string; children: ReactNode }) {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        navigate(to)
      }}
    >
      {children}
    </a>
  )
}

const STEPS = [
  {
    n: '1',
    title: 'J’ai surfé',
    text: 'En sortant de l’eau : 2 taps. Le GPS trouve le spot, la durée habituelle est pré-remplie.',
  },
  {
    n: '2',
    title: 'Je signale',
    text: 'Déchets, mousse, eau trouble, odeur… et les produits utilisés. 30 secondes, facultatif.',
  },
  {
    n: '3',
    title: 'Surfrider agit',
    text: 'Les données arrivent, pseudonymisées, dans l’Espace Surfrider : carte, pluie et pollution, export CSV.',
  },
]

const FEATURES = [
  { icon: '🌊', title: 'Conditions de surf', text: 'Houle, vent, marée et une note sur 5 pour chaque spot.' },
  { icon: '📒', title: 'Mes sessions', text: 'Heures à l’eau, série de semaines, meilleure session, historique.' },
  { icon: '🛡️', title: 'Badges', text: 'Première vague, Surfeur d’hiver, Sentinelle, Fidèle, Explorateur.' },
  { icon: '📶', title: 'Sans réseau', text: 'Tout fonctionne hors ligne. L’envoi se fait dès le retour du réseau.' },
]

const GAME_POINTS = [
  'Chaque brique est un vrai signalement de pollution envoyé par les surfeurs',
  'L’eau passe de trouble à turquoise à mesure que tu nettoies',
  'Libère les tortues prises dans les filets, surfe les courants',
  'Une vague gagnée marque le spot « assaini » dans l’appli',
]

const TRUST = [
  'Gratuit, sans publicité, sans compte : un simple pseudo',
  'Données pseudonymisées : Surfrider ne voit jamais ton pseudo',
  'Logiciel libre (licence MIT), données ouvertes',
  'Installable sur le téléphone comme une vraie application',
]

export default function Landing() {
  return (
    <div className={l.page}>
      <header className={l.hero}>
        <ContourPattern opacity={0.1} />
        <div className={l.heroInner}>
          <Logo size="md" tone="dark" />
          <h1 className={l.headline}>
            Ton surf protège <span>l’océan.</span>
          </h1>
          <p className={l.lead}>
            Écume transforme chaque session en mesure de la qualité de l’eau pour <b>Surfrider Foundation</b>. 10
            secondes en sortant de l’eau, même sans réseau.
          </p>
          <div className={l.ctas}>
            <Go to={PATHS.home} className={l.primary}>
              <IconWave size={28} /> Commencer
            </Go>
            <a href={PATHS.dashboard} className={l.secondary}>
              Espace Surfrider
            </a>
          </div>
        </div>
        <WaveDivider from="transparent" />
      </header>

      <main>
        <section className={l.section} aria-labelledby="why">
          <p className={l.kicker}>Le problème</p>
          <h2 id="why" className={l.h2}>
            L’eau est surveillée 3 mois par an. Les surfeurs sont à l’eau 12 mois sur 12.
          </h2>
          <div className={l.stats}>
            <div className={l.stat}>
              <b>3 mois</b>
              <span>de contrôles officiels de l’eau de baignade ({seasonLabel()})</span>
            </div>
            <div className={l.stat}>
              <b>9 mois</b>
              <span>sans surveillance, alors que les pluies d’hiver lessivent les sols vers la mer</span>
            </div>
            <div className={`${l.stat} ${l.statCoral}`}>
              <b>365 jours</b>
              <span>par an, des surfeurs sont déjà à l’eau pour observer</span>
            </div>
          </div>
          <p className={l.text}>
            Écume fait de chaque surfeur une sentinelle : ses sessions comblent les trous de la surveillance et
            donnent à Surfrider des preuves datées, localisées, croisées avec la météo.
          </p>
        </section>

        <section className={`${l.section} ${l.sand}`} aria-labelledby="how">
          <p className={l.kicker}>Comment ça marche</p>
          <h2 id="how" className={l.h2}>
            Trois gestes, zéro effort
          </h2>
          <ol className={l.steps}>
            {STEPS.map((s) => (
              <li key={s.n} className={l.step}>
                <span className={l.stepN} aria-hidden="true">
                  {s.n}
                </span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={l.section} aria-labelledby="surfer">
          <p className={l.kicker}>Pour le surfeur</p>
          <h2 id="surfer" className={l.h2}>
            Une appli qu’on a envie d’ouvrir
          </h2>
          <ul className={l.features}>
            {FEATURES.map((f) => (
              <li key={f.title} className={l.feature}>
                <span className={l.featureIcon} aria-hidden="true">
                  {f.icon}
                </span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={l.section} aria-labelledby="game">
          <div className={l.game}>
            <p className={l.kicker}>Le jeu · Défi Casse-site</p>
            <h2 id="game" className={l.h2}>
              Nettoie le spot : casse la vraie pollution
            </h2>
            <p className={l.gameLead}>
              Un casse-briques où la planche est une planche de surf et la balle une goutte d’écume. Sans compte,
              en 3 minutes. Et en Mode Tempête, c’est ce site qui coule.
            </p>
            <ul className={l.checks}>
              {GAME_POINTS.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <div className={l.ctas}>
              <Go to="/app/nettoie" className={l.primary}>
                🎮 Jouer
              </Go>
              <Go to="/app/nettoie/tempete" className={l.secondaryLight}>
                🌪️ Mode Tempête
              </Go>
            </div>
          </div>
        </section>

        <section className={`${l.section} ${l.ink}`} aria-labelledby="ngo">
          <p className={l.kicker}>Pour Surfrider</p>
          <h2 id="ngo" className={l.h2}>
            Des données prêtes à défendre l’océan
          </h2>
          <ul className={l.checks}>
            <li>Carte des spots : sessions, exposition et taux de pollution</li>
            <li>Pollution après fortes pluies comparée aux jours secs</li>
            <li>Part des sessions hors saison de surveillance</li>
            <li>Sessions douteuses signalées automatiquement, export CSV</li>
          </ul>
          <a href={PATHS.dashboard} className={l.secondaryLight}>
            Voir l’Espace Surfrider →
          </a>
        </section>

        <section className={l.section} aria-labelledby="trust">
          <p className={l.kicker}>Confiance</p>
          <h2 id="trust" className={l.h2}>
            Respectueux, ouvert, libre
          </h2>
          <ul className={l.checks}>
            {TRUST.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>

        <section className={l.final}>
          <h2 className={l.h2}>Ta prochaine session compte.</h2>
          <Go to={PATHS.home} className={l.primary}>
            <IconWave size={28} /> Commencer maintenant
          </Go>
        </section>
      </main>

      <footer className={l.footer}>
        Écume · Nuit de l’Info 2026 · Logiciel libre (MIT)
        <br />
        Prévisions Open-Meteo.com (CC BY 4.0) · Cartes © contributeurs OpenStreetMap
      </footer>
    </div>
  )
}
