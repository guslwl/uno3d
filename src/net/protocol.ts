import type { GameRules } from '../game/gameRules';
import type { Action, GameEvent, PlayerView } from '../game/types';

export interface LobbyPlayer {
  id: string;
  name: string;
  characterId: string;
  connected: boolean;
}

export type ClientMsg =
  | { type: 'hello'; version: number; token: string; name: string; characterId?: string }
  | { type: 'action'; action: Action }
  | { type: 'setRules'; rules: GameRules }
  | { type: 'startGame' }
  | { type: 'rematch' }
  | { type: 'kick'; playerId: string }
  | { type: 'leave' };

export type HostMsg =
  | { type: 'welcome'; playerId: string; code: string }
  | {
      type: 'lobby';
      code: string;
      hostId: string;
      players: LobbyPlayer[];
      phase: 'lobby' | 'game';
      rules: GameRules;
    }
  | { type: 'state'; view: PlayerView; events: GameEvent[] }
  | { type: 'error'; message: string }
  | { type: 'rejected'; reason: string }
  | { type: 'kicked' };
