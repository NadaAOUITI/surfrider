import { RATING_RULES, type SurfRating } from '../../lib/surf'
import styles from './RatingExplanation.module.css'

/** "Comment est calculée cette note ?" – lists the rules and which ones applied now. */
export function RatingExplanation({ rating }: { rating: SurfRating | null }) {
  const applied = new Set(rating?.rules.filter((r) => r.applied).map((r) => r.id))
  return (
    <details className={styles.box}>
      <summary className={styles.summary}>Comment est calculée cette note ?</summary>
      <p>On part de <b>1 point</b>, puis on ajoute ou retire :</p>
      <ul className={styles.list}>
        {RATING_RULES.map((r) => {
          const on = rating ? applied.has(r.id) : null
          return (
            <li key={r.id} className={on ? styles.on : undefined}>
              <span className={styles.points}>{r.points > 0 ? `+${r.points}` : `−${Math.abs(r.points)}`}</span>
              <span className={styles.text}>{r.label}</span>
              {on !== null && <span className={styles.state}>{on ? '✓ appliqué' : 'non'}</span>}
            </li>
          )
        })}
      </ul>
      <p>
        Note entre 1 et 5 : <b>4–5 Bon</b>, <b>3 Moyen</b>, <b>1–2 Faible</b>.
        {rating && (
          <>
            {' '}
            Maintenant : 1 {rating.rules.filter((r) => r.applied).map((r) => (r.points > 0 ? `+ ${r.points}` : `− ${-r.points}`)).join(' ')} ={' '}
            <b>{rating.score}/5</b>.
          </>
        )}
      </p>
      <p className={styles.note}>
        Règle volontairement simple, calculée sur la houle et le vent prévus. Elle ne tient pas compte des bancs de
        sable ni de ton niveau : fie-toi aussi à ce que tu vois sur place.
      </p>
    </details>
  )
}
