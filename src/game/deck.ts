import type { Rng } from './rng';
import type { ActionValue, Card, Color, NumberValue, Value } from './types';

export const COLORS: readonly Color[] = ['red', 'yellow', 'green', 'blue'];

export const NUMBER_VALUES: readonly NumberValue[] = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
];

const ACTION_VALUES: readonly ActionValue[] = ['skip', 'reverse', 'draw2'];

const COLOR_PREFIX: Record<Color, string> = {
  red: 'r',
  yellow: 'y',
  green: 'g',
  blue: 'b',
};

export function isWild(card: Pick<Card, 'value'>): boolean {
  return card.value === 'wild' || card.value === 'wild4';
}

export function isNumberValue(value: Value): value is NumberValue {
  return (NUMBER_VALUES as readonly string[]).includes(value);
}

export function isNumberCard(card: Pick<Card, 'value'>): boolean {
  return isNumberValue(card.value);
}

/** Create the standard 108-card UNO deck with stable unique ids. */
export function createDeck(): Card[] {
  const deck: Card[] = [];

  for (const color of COLORS) {
    const prefix = COLOR_PREFIX[color];
    deck.push({ id: `${prefix}-0`, color, value: '0' });

    for (const value of NUMBER_VALUES.slice(1)) {
      deck.push({ id: `${prefix}-${value}-a`, color, value });
      deck.push({ id: `${prefix}-${value}-b`, color, value });
    }

    for (const value of ACTION_VALUES) {
      deck.push({ id: `${prefix}-${value}-a`, color, value });
      deck.push({ id: `${prefix}-${value}-b`, color, value });
    }
  }

  for (let i = 0; i < 4; i++) {
    deck.push({ id: `w-${i}`, color: null, value: 'wild' });
    deck.push({ id: `w4-${i}`, color: null, value: 'wild4' });
  }

  return deck;
}

/** Return a new Fisher-Yates shuffled copy of cards. */
export function shuffle<T>(cards: readonly T[], rng: Rng): T[] {
  const copy = cards.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}
