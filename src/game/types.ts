import type { GameRules } from './gameRules';

export type Color = 'red' | 'yellow' | 'green' | 'blue';

export type NumberValue = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type ActionValue = 'skip' | 'reverse' | 'draw2';
export type WildValue = 'wild' | 'wild4';
export type Value = NumberValue | ActionValue | WildValue;

export interface Card {
  id: string;
  color: Color | null;
  value: Value;
}

export interface PlayerInfo {
  id: string;
  name: string;
}

export interface GameState {
  players: PlayerInfo[];
  hands: Record<string, Card[]>;
  drawPile: Card[];
  discardPile: Card[];
  currentColor: Color;
  turn: number;
  direction: 1 | -1;
  phase: 'playing' | 'finished';
  rules: GameRules;
  drawPenalty: number;
  pendingDraw: { playerId: string; cardIds: string[] } | null;
  unoCalled: Record<string, boolean>;
  unoVulnerable: string | null;
  winner: string | null;
  lastActionAt: number;
}

export type Action =
  | { type: 'play'; cardId: string; chosenColor?: Color; swapTargetId?: string }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'callUno' }
  | { type: 'catchUno'; targetId: string };

export type GameEvent =
  | { type: 'play'; playerId: string; card: Card; chosenColor?: Color }
  | { type: 'draw'; playerId: string; count: number }
  | { type: 'skip'; playerId: string }
  | { type: 'reverse' }
  | { type: 'rotate'; direction: 1 | -1 }
  | { type: 'swap'; playerId: string; targetId: string }
  | { type: 'stack'; playerId: string; total: number }
  | { type: 'uno'; playerId: string }
  | { type: 'caught'; playerId: string; by: string }
  | { type: 'reshuffle' }
  | { type: 'turn'; playerId: string }
  | { type: 'win'; playerId: string };

export interface PlayerViewEntry {
  id: string;
  name: string;
  cardCount: number;
  connected?: boolean;
  unoCalled: boolean;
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
  turnPlayerId: string;
  direction: 1 | -1;
  phase: 'playing' | 'finished';
  rules: GameRules;
  drawPenalty: number;
  pendingDrawCardIds: string[];
  unoVulnerable: string | null;
  winner: string | null;
}
