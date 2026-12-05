import type { DeckId } from './types';

export type DrawMode = 'count' | 'untilPlayable';
export const DEFAULT_TURN_SECONDS = 30;
export const MAX_TURN_SECONDS = 300;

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
  turnSeconds: number;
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
  turnSeconds: 0,
};

export const DECK_PRESETS: Record<DeckId, GameRules> = {
  classic: { ...DEFAULT_RULES },
  flip: { ...DEFAULT_RULES, deckId: 'flip' },
  noMercy: {
    ...DEFAULT_RULES,
    deckId: 'noMercy',
    drawMode: 'untilPlayable',
    zeroRotate: true,
    sevenSwap: true,
    stacking: true,
    mercyLimit: 25,
  },
  allWild: {
    ...DEFAULT_RULES,
    deckId: 'allWild',
    stacking: true,
  },
  chaos: {
    ...DEFAULT_RULES,
    deckId: 'chaos',
    zeroRotate: true,
    sevenSwap: true,
    stacking: true,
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
  const turnSeconds = typeof raw.turnSeconds === 'number' && Number.isFinite(raw.turnSeconds)
    ? Math.min(MAX_TURN_SECONDS, Math.max(0, Math.round(raw.turnSeconds)))
    : DEFAULT_RULES.turnSeconds;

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
    turnSeconds,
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
  if (r.turnSeconds > 0) labels.push(`${r.turnSeconds}s turn timer`);
  return labels;
}
