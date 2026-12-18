import { describe, expect, it } from 'vitest';
import { CARD_KINDS, CARD_LABEL, CARD_TEXT, getCardKind } from './soccerCards';

const type = (text, key) => ({ text, type: key });

describe('getCardKind', () => {
  it('knows a yellow card', () => {
    expect(getCardKind(type('Yellow Card', 'yellow-card'), 'X is shown the yellow card for a bad foul.')).toBe('yellow');
    expect(getCardKind(type('Yellow Card'))).toBe('yellow');
  });

  it('knows a straight red card', () => {
    expect(getCardKind(type('Red Card', 'red-card'), 'X is shown the red card for violent conduct.')).toBe('red');
    expect(getCardKind(type('Red Card'), 'Serious foul play')).toBe('red');
  });

  it('knows a red card that is a second yellow, from the way ESPN words it', () => {
    expect(getCardKind(type('Red Card', 'red-card'), 'Second yellow card to Julián Malatini (FC Cincinnati) for a bad foul.'))
      .toBe('second-yellow');
  });

  it.each([
    'Second yellow card to X for a foul.',
    'SECOND YELLOW CARD TO X',
    'X is shown a 2nd yellow and is sent off.',
    'X receives two yellow cards and is sent off.',
    'Yellow-red card for X',
    'x   second   yellow   card',
  ])('recognises the second-yellow wording %j', description => {
    expect(getCardKind(type('Red Card', 'red-card'), description)).toBe('second-yellow');
  });

  it('knows ESPN\'s own yellow/red type, with no help from the text', () => {
    expect(getCardKind(type('Yellow/Red Card', 'yellow-red-card'))).toBe('second-yellow');
    expect(getCardKind(type('Yellow-Red Card'))).toBe('second-yellow');
  });

  it('looks at every description it is given', () => {
    expect(getCardKind(type('Red Card', 'red-card'), undefined, 'Second yellow for X')).toBe('second-yellow');
  });

  it('leaves a yellow card yellow even when its text mentions a second yellow', () => {
    expect(getCardKind(type('Yellow Card', 'yellow-card'), 'Second yellow card to X')).toBe('yellow');
  });

  it.each([
    [type('Goal', 'goal'), 'Goal!'],
    [type('Penalty - Scored', 'penalty---scored'), 'Penalty scored'],
    [type('Own Goal'), 'scored'],
    [type('Substitution', 'substitution'), 'X replaces Y'],
    [type('Referred', undefined), 'referred to the VAR'],
    [type('Covered', undefined), 'covered'],
    [type('Shot Off Target'), 'second yellow'],
    [type(''), ''],
    [{}, ''],
    [null, 'second yellow'],
    [undefined, undefined],
    ['red card', 'second yellow'],
    [42, 'second yellow'],
  ])('is not a card: %j', (eventType, description) => {
    expect(getCardKind(eventType, description)).toBeNull();
  });
});

describe('getCardKind with hostile input', () => {
  const red = type('Red Card', 'red-card');

  it('treats markup as plain text and still answers', () => {
    expect(getCardKind(red, '<img src=x onerror=alert(1)> Second yellow <script>alert(1)</script>')).toBe('second-yellow');
    expect(getCardKind(red, '"><script>alert(1)</script>')).toBe('red');
  });

  it.each([null, undefined, 7, {}, [], () => 'second yellow', Symbol.iterator.description, true])(
    'ignores a description that is not a string (%s)',
    description => {
      expect(getCardKind(red, description)).toBe('red');
    },
  );

  it('only reads the start of an enormous description, and stays fast', () => {
    const filler = 'x'.repeat(2_000_000);
    const started = performance.now();
    expect(getCardKind(red, `${filler} second yellow`)).toBe('red');
    expect(getCardKind(red, `second yellow ${filler}`)).toBe('second-yellow');
    expect(performance.now() - started).toBeLessThan(250);
  });

  it('survives unicode edge cases and a pathological type', () => {
    expect(getCardKind(red, 'Sécond yéllow \u0000 \u202E second \uD800 yellow')).toBe('red');
    // Spaces between the words are fine within the window that is read, and cannot stall the match.
    expect(getCardKind(red, `second${' '.repeat(100)}yellow`)).toBe('second-yellow');
    expect(getCardKind(red, `second${' '.repeat(100_000)}yellow`)).toBe('red');
    expect(getCardKind({ text: 'r'.repeat(100_000), type: 'red-card' }, '')).toBe('red');
  });

  it('cannot be fooled by object prototype tricks', () => {
    expect(getCardKind({ text: { toString: () => 'Red Card' }, type: '__proto__' }, '')).toBe('red');
    expect(getCardKind(JSON.parse('{"__proto__":{"text":"Red Card"}}'), 'second yellow')).toBeNull();
  });
});

describe('card text and labels', () => {
  it('has a text stand-in and a label for every kind, so no popup or tooltip is ever empty', () => {
    for (const kind of Object.values(CARD_KINDS)) {
      expect(CARD_TEXT[kind]).toEqual(expect.any(String));
      expect(CARD_TEXT[kind].length).toBeGreaterThan(0);
      expect(CARD_LABEL[kind]).toEqual(expect.any(String));
    }
    expect(CARD_TEXT[CARD_KINDS.SECOND_YELLOW]).not.toBe(CARD_TEXT[CARD_KINDS.RED]);
  });
});
