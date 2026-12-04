import { DARK_COLORS, LIGHT_COLORS } from './colors';
import type { Rng } from './rng';
import type {
  ActionValue,
  Card,
  CardFace,
  Color,
  DeckId,
  NumberValue,
  Side,
  Value,
  WildValue,
} from './types';

export const COLORS: readonly Color[] = LIGHT_COLORS;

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

const CLASSIC_ACTION_VALUES: readonly ActionValue[] = ['skip', 'reverse', 'draw2'];

const WILD_VALUES: ReadonlySet<Value> = new Set<WildValue>([
  'wild',
  'wild2',
  'wild4',
  'wildReverse4',
  'wild6',
  'wild10',
  'wildDrawColor',
  'wildColorRoulette',
  'wildSkip',
  'wildDoubleSkip',
  'wildReverse',
  'wildTargetDraw2',
  'wildSwap',
]);

const COLOR_PREFIX: Record<Color, string> = {
  red: 'r',
  yellow: 'y',
  green: 'g',
  blue: 'b',
  pink: 'p',
  teal: 't',
  orange: 'o',
  purple: 'v',
};

export const DECK_IDS: readonly DeckId[] = ['classic', 'flip', 'noMercy', 'allWild', 'chaos'];

export interface DeckDefinition {
  id: DeckId;
  name: string;
  shortName: string;
  cardCount: number;
  tagline: string;
  badgeColor: string;
  noColorChoice?: boolean;
  doubleSided?: boolean;
}

export const DECKS: Record<DeckId, DeckDefinition> = {
  classic: {
    id: 'classic',
    name: 'Classic UNO',
    shortName: 'Classic',
    cardCount: 108,
    tagline: 'Original 108-card rules',
    badgeColor: '#e63946',
  },
  flip: {
    id: 'flip',
    name: 'UNO Flip!',
    shortName: 'Flip!',
    cardCount: 112,
    tagline: 'Double-sided Light & Dark decks',
    badgeColor: '#7c3aed',
    doubleSided: true,
  },
  noMercy: {
    id: 'noMercy',
    name: "UNO Show 'Em No Mercy",
    shortName: 'No Mercy',
    cardCount: 168,
    tagline: '+6/+10 stacks, Roulette & 25-card elimination',
    badgeColor: '#b91c1c',
  },
  allWild: {
    id: 'allWild',
    name: 'UNO All Wild!',
    shortName: 'All Wild!',
    cardCount: 112,
    tagline: 'Every card is wild with action chaos',
    badgeColor: '#0284c7',
    noColorChoice: true,
  },
  chaos: {
    id: 'chaos',
    name: 'UNO Chaos Remix',
    shortName: 'Chaos',
    cardCount: 132,
    tagline: 'Classic + Discard All, Skip Everyone & Wild Swaps',
    badgeColor: '#d97706',
  },
};

export const DECK_LIST: DeckDefinition[] = DECK_IDS.map((id) => DECKS[id]);

export function getDeckDefinition(deckId: DeckId): DeckDefinition {
  return DECKS[deckId] ?? DECKS.classic;
}

export function isWild(card: Pick<Card, 'value'>): boolean {
  return WILD_VALUES.has(card.value);
}

export function needsColorChoice(card: Pick<Card, 'value'>, deckId: DeckId): boolean {
  return isWild(card) && deckId !== 'allWild' && card.value !== 'wildColorRoulette';
}

export function getStackableDrawAmount(card: Pick<Card, 'value'>): number {
  switch (card.value) {
    case 'draw1':
      return 1;
    case 'draw2':
    case 'wild2':
      return 2;
    case 'draw4':
    case 'wild4':
    case 'wildReverse4':
      return 4;
    case 'draw5':
      return 5;
    case 'wild6':
      return 6;
    case 'wild10':
      return 10;
    default:
      return 0;
  }
}

export function isNumberValue(value: Value): value is NumberValue {
  return (NUMBER_VALUES as readonly string[]).includes(value);
}

export function isNumberCard(card: Pick<Card, 'value'>): boolean {
  return isNumberValue(card.value);
}

export function isValidStartCard(card: Pick<Card, 'value'>, deckId: DeckId): boolean {
  if (deckId === 'allWild') {
    return card.value === 'wild';
  }
  return isNumberCard(card);
}

export function flipCardToSide(card: Card, side: Side): void {
  const face = card[side];
  if (face) {
    card.color = face.color;
    card.value = face.value;
  }
}

function createClassicDeck(): Card[] {
  const deck: Card[] = [];

  for (const color of LIGHT_COLORS) {
    const prefix = COLOR_PREFIX[color];
    deck.push({ id: `${prefix}-0`, color, value: '0' });

    for (const value of NUMBER_VALUES.slice(1)) {
      deck.push({ id: `${prefix}-${value}-a`, color, value });
      deck.push({ id: `${prefix}-${value}-b`, color, value });
    }

    for (const value of CLASSIC_ACTION_VALUES) {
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

function pushColoredCopies(
  list: CardFace[],
  colors: readonly Color[],
  value: Value,
  copiesPerColor: number
) {
  for (let c = 0; c < copiesPerColor; c++) {
    for (const color of colors) {
      list.push({ color, value });
    }
  }
}

function createFlipDeck(): Card[] {
  const lightNumbers: CardFace[] = [];
  const lightOtherActions: CardFace[] = [];
  const lightFlips: CardFace[] = [];
  const lightWilds: CardFace[] = [];

  for (const value of NUMBER_VALUES.slice(1)) {
    pushColoredCopies(lightNumbers, LIGHT_COLORS, value, 2);
  }
  for (const value of ['draw1', 'skip', 'reverse'] as const) {
    pushColoredCopies(lightOtherActions, LIGHT_COLORS, value, 2);
  }
  pushColoredCopies(lightFlips, LIGHT_COLORS, 'flip', 2);
  for (let i = 0; i < 4; i++) {
    lightWilds.push({ color: null, value: 'wild' });
  }
  for (let i = 0; i < 4; i++) {
    lightWilds.push({ color: null, value: 'wild2' });
  }

  const darkNumbers: CardFace[] = [];
  const darkOtherActions: CardFace[] = [];
  const darkFlips: CardFace[] = [];
  const darkWilds: CardFace[] = [];

  for (const value of NUMBER_VALUES.slice(1)) {
    pushColoredCopies(darkNumbers, DARK_COLORS, value, 2);
  }
  for (const value of ['draw5', 'skipAll', 'reverse'] as const) {
    pushColoredCopies(darkOtherActions, DARK_COLORS, value, 2);
  }
  pushColoredCopies(darkFlips, DARK_COLORS, 'flip', 2);
  for (let i = 0; i < 4; i++) {
    darkWilds.push({ color: null, value: 'wild' });
  }
  for (let i = 0; i < 4; i++) {
    darkWilds.push({ color: null, value: 'wildDrawColor' });
  }

  const pairs: Array<[CardFace, CardFace]> = [];

  // Pair every Light flip with a Dark number (1-9) and vice versa
  for (let i = 0; i < 8; i++) {
    pairs.push([lightFlips[i]!, darkNumbers[(i * 9 + 1) % 8]!]);
    pairs.push([lightNumbers[(i * 9 + 2) % 8]!, darkFlips[i]!]);
  }

  // Pair Wilds with non-Wild numbers so Wilds never pair with Wilds
  for (let i = 0; i < 8; i++) {
    pairs.push([lightWilds[i]!, darkNumbers[8 + i]!]);
    pairs.push([lightNumbers[8 + i]!, darkWilds[i]!]);
  }

  // Interleave remaining 80 Light and 80 Dark faces using a coprime stride
  const lightRest = [...lightNumbers.slice(16), ...lightOtherActions];
  const darkRest = [...darkNumbers.slice(16), ...darkOtherActions];
  for (let i = 0; i < lightRest.length; i++) {
    const j = (i * 19 + 5) % darkRest.length;
    pairs.push([lightRest[i]!, darkRest[j]!]);
  }

  return pairs.map(([light, dark], i) => ({
    id: `flip-${i}`,
    color: light.color,
    value: light.value,
    light,
    dark,
  }));
}

function createNoMercyDeck(): Card[] {
  const deck: Card[] = [];
  const specs: Array<[Value, number]> = [
    ['0', 2],
    ...NUMBER_VALUES.slice(1).map((v): [Value, number] => [v, 2]),
    ['skip', 3],
    ['reverse', 3],
    ['draw2', 3],
    ['draw4', 2],
    ['skipAll', 2],
    ['discardAll', 3],
  ];

  for (const color of LIGHT_COLORS) {
    const prefix = COLOR_PREFIX[color];
    for (const [value, count] of specs) {
      for (let i = 0; i < count; i++) {
        deck.push({ id: `nm-${prefix}-${value}-${i}`, color, value });
      }
    }
  }

  const wildSpecs: Array<[WildValue, number]> = [
    ['wildReverse4', 8],
    ['wild6', 4],
    ['wild10', 4],
    ['wildColorRoulette', 8],
  ];
  for (const [value, count] of wildSpecs) {
    for (let i = 0; i < count; i++) {
      deck.push({ id: `nm-${value}-${i}`, color: null, value });
    }
  }

  return deck;
}

function createAllWildDeck(): Card[] {
  const deck: Card[] = [];
  const specs: Array<[WildValue, number]> = [
    ['wild', 56],
    ['wildReverse', 8],
    ['wildSkip', 8],
    ['wildDoubleSkip', 6],
    ['wild2', 10],
    ['wild4', 6],
    ['wildTargetDraw2', 8],
    ['wildSwap', 10],
  ];

  for (const [value, count] of specs) {
    for (let i = 0; i < count; i++) {
      deck.push({ id: `aw-${value}-${i}`, color: null, value });
    }
  }

  return deck;
}

function createChaosDeck(): Card[] {
  const deck = createClassicDeck();

  for (const color of LIGHT_COLORS) {
    const prefix = COLOR_PREFIX[color];
    deck.push({ id: `ch-${prefix}-skipAll-0`, color, value: 'skipAll' });
    deck.push({ id: `ch-${prefix}-discardAll-0`, color, value: 'discardAll' });
    deck.push({ id: `ch-${prefix}-discardAll-1`, color, value: 'discardAll' });
  }

  const extraWilds: Array<[WildValue, number]> = [
    ['wild2', 4],
    ['wildSwap', 4],
    ['wild6', 2],
    ['wildTargetDraw2', 2],
  ];
  for (const [value, count] of extraWilds) {
    for (let i = 0; i < count; i++) {
      deck.push({ id: `ch-${value}-${i}`, color: null, value });
    }
  }

  return deck;
}

/** Create the requested UNO deck with stable unique ids. */
export function createDeck(deckId: DeckId = 'classic'): Card[] {
  switch (deckId) {
    case 'flip':
      return createFlipDeck();
    case 'noMercy':
      return createNoMercyDeck();
    case 'allWild':
      return createAllWildDeck();
    case 'chaos':
      return createChaosDeck();
    case 'classic':
    default:
      return createClassicDeck();
  }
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
