import type { DeckId } from './types';

export type DrawMode = 'count' | 'untilPlayable';

export interface GameRules {
  deckId: DeckId;
  drawMode: DrawMode;
  drawCount: number;
  zeroRotate: boolean;
  sevenSwap: boolean;
  nineRace: boolean;
  stacking: boolean;
  strictStacking: boolean;
  mercyLimit: number;
}

export const DEFAULT_RULES: GameRules = {
  deckId: 'classic',
  drawMode: 'count',
  drawCount: 1,
  zeroRotate: false,
  sevenSwap: false,
  nineRace: false,
  stacking: false,
  strictStacking: true,
  mercyLimit: 0,
};

export const DECK_PRESETS: Record<DeckId, GameRules> = {
  classic: { ...DEFAULT_RULES },
  flip: { ...DEFAULT_RULES, deckId: 'flip' },
  noMercy: {
    deckId: 'noMercy',
    drawMode: 'untilPlayable',
    drawCount: 1,
    zeroRotate: true,
    sevenSwap: true,
    nineRace: false,
    stacking: true,
    strictStacking: true,
    mercyLimit: 25,
  },
  allWild: {
    deckId: 'allWild',
    drawMode: 'count',
    drawCount: 1,
    zeroRotate: false,
    sevenSwap: false,
    nineRace: false,
    stacking: true,
    strictStacking: true,
    mercyLimit: 0,
  },
  chaos: {
    deckId: 'chaos',
    drawMode: 'count',
    drawCount: 1,
    zeroRotate: true,
    sevenSwap: true,
    nineRace: false,
    stacking: true,
    strictStacking: true,
    mercyLimit: 0,
  },
};

export function getDeckPresetRules(deckId: DeckId): GameRules {
  return { ...DECK_PRESETS[deckId] };
}

const VALID_DECK_IDS: readonly DeckId[] = ['classic', 'flip', 'noMercy', 'allWild', 'chaos'];

export function sanitizeRules(input: unknown): GameRules {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const deckId: DeckId =
    typeof raw.deckId === 'string' && (VALID_DECK_IDS as readonly string[]).includes(raw.deckId)
      ? (raw.deckId as DeckId)
      : DEFAULT_RULES.deckId;
  const drawMode: DrawMode = raw.drawMode === 'untilPlayable' ? 'untilPlayable' : 'count';
  const rawCount =
    typeof raw.drawCount === 'number' && Number.isFinite(raw.drawCount)
      ? Math.round(raw.drawCount)
      : DEFAULT_RULES.drawCount;
  const drawCount = Math.min(5, Math.max(1, rawCount));

  const rawMercy =
    typeof raw.mercyLimit === 'number' && Number.isFinite(raw.mercyLimit)
      ? Math.round(raw.mercyLimit)
      : DEFAULT_RULES.mercyLimit;
  const mercyLimit = rawMercy <= 0 ? 0 : Math.min(40, Math.max(10, rawMercy));

  return {
    deckId,
    drawMode,
    drawCount,
    zeroRotate: Boolean(raw.zeroRotate),
    sevenSwap: Boolean(raw.sevenSwap),
    nineRace: Boolean(raw.nineRace),
    stacking: Boolean(raw.stacking),
    strictStacking:
      raw.strictStacking === undefined
        ? DEFAULT_RULES.strictStacking
        : Boolean(raw.strictStacking),
    mercyLimit,
  };
}

export function describeRules(r: GameRules): string[] {
  const labels: string[] = [];
  if (r.drawMode === 'untilPlayable') {
    labels.push('Draw until playable');
  } else {
    labels.push(`Draw ${r.drawCount}`);
  }
  if (r.zeroRotate) labels.push('0: rotate hands');
  if (r.sevenSwap) labels.push('7: swap hands');
  if (r.nineRace) labels.push('9: last to click draws 2');
  if (r.stacking) labels.push(r.strictStacking ? 'Strict stack (≥)' : 'Stack any draw');
  if (r.mercyLimit > 0) labels.push(`Mercy limit: ${r.mercyLimit}`);
  return labels;
}
