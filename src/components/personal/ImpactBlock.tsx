// "Mon impact": what the surfer's sessions bring to water-quality monitoring.

import { Card } from '../Card'
import { useNow } from '../../db/hooks'
import type { Session } from '../../db/types'
import { useSpotRank } from '../../lib/community'
import { impact, monthKey, ordinalFr, plural } from '../../lib/personalStats'
import { seasonLabel } from '../../lib/stats'
import styles from './personal.module.css'

export function ImpactBlock({ userId, sessions, spotName }: { userId: string; sessions: Session[]; spotName: (id: string) => string }) {
  const now = useNow()
  const i = impact(sessions)
  // Community line: the most recent session, if it is from this month.
  const latest = sessions.reduce<Session | null>((a, s) => (!a || s.start_at > a.start_at ? s : a), null)
  const thisMonth = latest && monthKey(latest.start_at) === monthKey(new Date(now).toISOString()) ? latest : null
  const rank = useSpotRank(userId, thisMonth?.spot_id, thisMonth?.start_at)

  return (
    <Card title="Mon impact" tone="lagoon" featured>
      <ul className={styles.impact}>
        <li>
          Tes <b>{plural(i.sessions, 'session')}</b> documentent la qualité de l’eau à <b>{plural(i.spots, 'spot')}</b>.
        </li>
        <li>
          {i.offSeason === 0 ? (
            <>Aucune de tes sessions n’a eu lieu hors de la saison de surveillance</>
          ) : (
            <>
              <b>{i.offSeason}</b> {i.offSeason > 1 ? 'de tes sessions ont' : 'de tes sessions a'} eu lieu hors de la saison
              de surveillance
            </>
          )}{' '}
          <span className={styles.muted}>({seasonLabel()})</span>.
        </li>
        {i.pollutionReports > 0 && (
          <li>
            Tu as signalé <b>{plural(i.pollutionReports, 'pollution')}</b>.
          </li>
        )}
        {rank != null && thisMonth && (
          <li>
            Tu es le <b>{ordinalFr(rank)}</b> surfeur à documenter <b>{spotName(thisMonth.spot_id)}</b> ce mois-ci.
          </li>
        )}
      </ul>
    </Card>
  )
}
