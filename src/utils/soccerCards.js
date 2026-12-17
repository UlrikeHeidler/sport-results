/**
 * Which kind of card a soccer event is. ESPN reports a sending-off after a second yellow as a plain
 * "Red Card" whose text says "Second yellow card to ...", so the kind is decided from both the
 * event type and its text.
 */

export const CARD_KINDS = Object.freeze({
  YELLOW: 'yellow',
  RED: 'red',
  SECOND_YELLOW: 'second-yellow',
});

// Only the start of the text is looked at; a card description is one short sentence.
const MAX_TEXT_LENGTH = 300;
const SECOND_YELLOW_TEXT = /\b(?:second|2nd|two)\s+yellow\b|\byellow[\s-]+red\b/i;

/**
 * @param {{ text?: string, type?: string } | null | undefined} type ESPN event type
 * @param {...unknown} texts descriptions of the event (text, short text)
 * @returns {'yellow' | 'red' | 'second-yellow' | null} null when the event is not a card
 */
export const getCardKind = (type, ...texts) => {
  const label = String(type?.text ?? '').toLowerCase();
  const key = String(type?.type ?? '').toLowerCase();

  if (key === 'yellow-red-card' || /yellow[\s-]*red/.test(label)) return CARD_KINDS.SECOND_YELLOW;

  // A whole word, because "scored", "referred" and "covered" all contain "red".
  const isRed = key === 'red-card' || (/\bred\b/.test(label) && !label.includes('yellow'));
  if (isRed) {
    const description = texts.filter(value => typeof value === 'string').join(' ').slice(0, MAX_TEXT_LENGTH);
    return SECOND_YELLOW_TEXT.test(description) ? CARD_KINDS.SECOND_YELLOW : CARD_KINDS.RED;
  }
  if (key === 'yellow-card' || label.includes('yellow')) return CARD_KINDS.YELLOW;
  return null;
};

/** Plain-text stand-in for a card, for places that build a string (a popup, a tooltip). */
export const CARD_TEXT = Object.freeze({
  [CARD_KINDS.YELLOW]: '🟨',
  [CARD_KINDS.RED]: '🟥',
  [CARD_KINDS.SECOND_YELLOW]: '🟨🟥',
});

export const CARD_LABEL = Object.freeze({
  [CARD_KINDS.YELLOW]: 'Yellow card',
  [CARD_KINDS.RED]: 'Red card',
  [CARD_KINDS.SECOND_YELLOW]: 'Second yellow card, sent off',
});
