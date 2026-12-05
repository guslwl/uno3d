import type { GameRules } from './gameRules';

export type LightColor = 'red' | 'yellow' | 'green' | 'blue';
export type DarkColor = 'pink' | 'teal' | 'orange' | 'purple';
export type Color = LightColor | DarkColor;
export type Side = 'light' | 'dark';
export type DeckId = 'classic' | 'flip' | 'noMercy' | 'allWild' | 'chaos';

export type NumberValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type ActionValue =
  | 'skip'
  | 'reverse'
  | 'draw1'
  | 'draw2'
  | 'draw4'
  | 'draw5'
  | 'flip'
  | 'skipAll'
  | 'discardAll';
export type WildValue =
  | 'wild'
  | 'wild2'
  | 'wild4'
  | 'wildReverse4'
  | 'wild6'
  | 'wild10'
  | 'wildDrawColor'
  | 'wildColorRoulette'
  | 'wildSkip'
  | 'wildDoubleSkip'
  | 'wildReverse'
  | 'wildTargetDraw2'
  | 'wildSwap';
export type Value = NumberValue | ActionValue | WildValue;

export interface CardFace {
  color: Color | null;
  value: Value;
}

export interface Card {
  id: string;
  color: Color | null;
  value: Value;
  light?: CardFace;
  dark?: CardFace;
}

export interface PendingRoulette {
  targetPlayerId: string;
  playedBy: string;
}

export interface PendingNineRace {
  id: string;
  remainingPlayerIds: string[];
}

export interface PlayerInfo {
  id: string;
  name: string;
  characterId?: string;
}

export interface GameState {
  players: PlayerInfo[];
  hands: Record<string, Card[]>;
  drawPile: Card[];
  nextDeckSerial?: number;
  discardPile: Card[];
  currentColor: Color;
  activeSide: Side;
  turn: number;
  direction: 1 | -1;
  phase: 'playing' | 'finished';
  rules: GameRules;
  drawPenalty: number;
  drawPenaltyMin: number;
  pendingDraw: { playerId: string; cardIds: string[] } | null;
  pendingRoulette: PendingRoulette | null;
  pendingSwapColor: { playerId: string } | null;
  pendingNineRace: PendingNineRace | null;
  eliminated: string[];
  unoCalled: Record<string, boolean>;
  unoVulnerable: string | null;
  winner: string | null;
  lastActionAt: number;
  turnDeadlineAt?: number | null;
}

export type Action =
  | {
      type: 'play';
      cardId: string;
      chosenColor?: Color;
      swapTargetId?: string;
      targetPlayerId?: string;
    }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'callUno' }
  | { type: 'catchUno'; targetId: string }
  | { type: 'chooseRouletteColor'; color: Color }
  | { type: 'chooseSwapColor'; color: Color }
  | { type: 'clickNine'; raceId: string };

export type GameEvent =
  | { type: 'play'; playerId: string; card: Card; chosenColor?: Color }
  | { type: 'draw'; playerId: string; count: number }
  | { type: 'skip'; playerId: string }
  | { type: 'skipAll'; playerId: string }
  | { type: 'reverse' }
  | { type: 'rotate'; direction: 1 | -1 }
  | { type: 'swap'; playerId: string; targetId: string }
  | { type: 'stack'; playerId: string; total: number }
  | { type: 'flip'; playerId: string; side: Side }
  | { type: 'discardAll'; playerId: string; color: Color; count: number; cardIds: string[] }
  | { type: 'eliminated'; playerId: string; handSize: number }
  | { type: 'rouletteStart'; playerId: string; by: string }
  | { type: 'rouletteResult'; playerId: string; color: Color; count: number }
  | { type: 'targetDraw'; playerId: string; targetId: string; count: number }
  | { type: 'ninePenalty'; playerId: string; count: number }
  | { type: 'turnTimeout'; playerId: string }
  | { type: 'uno'; playerId: string }
  | { type: 'caught'; playerId: string; by: string }
  | { type: 'reshuffle' }
  | { type: 'turn'; playerId: string }
  | { type: 'win'; playerId: string };

export interface PlayerViewEntry {
  id: string;
  name: string;
  characterId: string;
  cardCount: number;
  connected?: boolean;
  unoCalled: boolean;
  eliminated: boolean;
}

export interface PlayerView {
  me: {
    id: string;
    hand: Card[];
  };
  players: PlayerViewEntry[];
  topCard: Card;
  discardTop: Card[];
  drawCount: number;
  currentColor: Color;
  activeSide: Side;
  turnPlayerId: string;
  turnDeadlineAt: number | null;
  turnRemainingMs: number | null;
  direction: 1 | -1;
  phase: 'playing' | 'finished';
  rules: GameRules;
  drawPenalty: number;
  drawPenaltyMin: number;
  pendingDrawCardIds: string[];
  pendingRoulette: PendingRoulette | null;
  pendingSwapColor: GameState['pendingSwapColor'];
  pendingNineRace: PendingNineRace | null;
  unoVulnerable: string | null;
  winner: string | null;
}
