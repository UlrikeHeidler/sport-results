import { CARD_KINDS, CARD_LABEL } from '../../utils/soccerCards';
import './CardIcon.css';

/**
 * A card in the soccer views. Yellow and red stay the emoji the app has always used. A red card that
 * is the player's second yellow is drawn as one square split down the middle, yellow on the left and
 * red on the right, so it cannot be mistaken for a straight red.
 */
export function CardIcon({ kind }) {
  if (kind === CARD_KINDS.SECOND_YELLOW) {
    return (
      <span
        className="card-icon card-icon--second-yellow"
        role="img"
        aria-label={CARD_LABEL[kind]}
        title={CARD_LABEL[kind]}
      />
    );
  }
  if (kind === CARD_KINDS.RED) return '🟥';
  if (kind === CARD_KINDS.YELLOW) return '🟨';
  return null;
}
