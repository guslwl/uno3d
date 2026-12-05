import { PROTOCOL_VERSION } from '../config';
import { getCharacter } from '../game/characters';
import { DEFAULT_RULES, sanitizeRules, type GameRules } from '../game/gameRules';
import { cryptoRng, type Rng } from '../game/rng';
import { applyAction, createGame, expireTurn } from '../game/rules';
import type { GameEvent, GameState } from '../game/types';
import { toPlayerView } from '../game/view';
import type { ClientMsg, HostMsg, LobbyPlayer } from './protocol';

const MAX_PLAYERS = 8;
const DISCONNECT_GRACE_MS = 15_000;
export const LOCAL_CONN_ID = 'local';

interface HostPlayer {
  id: string;
  token: string;
  name: string;
  characterId: string;
  connected: boolean;
  connId: string | null;
  disconnectedAt: number | null;
}

export interface HostSnapshot {
  code: string;
  hostId: string | null;
  phase: 'lobby' | 'game';
  rules?: GameRules;
  players: Array<{
    id: string;
    token: string;
    name: string;
    characterId?: string;
  }>;
  gameState: GameState | null;
  nextPlayerNum: number;
  savedAt: number;
}

export interface HostCoreOptions {
  code: string;
  send: (connId: string, msg: HostMsg) => void;
  persist?: (snapshot: HostSnapshot) => void;
  rng?: Rng;
  now?: () => number;
}

function sanitizeName(name: string, fallback = 'Player'): string {
  const cleaned = name.trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : fallback;
}

export class HostCore {
  readonly code: string;
  private readonly send: (connId: string, msg: HostMsg) => void;
  private readonly persist?: (snapshot: HostSnapshot) => void;
  private readonly rng: Rng;
  private readonly now: () => number;

  private hostId: string | null = null;
  private phase: 'lobby' | 'game' = 'lobby';
  private rules: GameRules = { ...DEFAULT_RULES };
  private players: HostPlayer[] = [];
  private gameState: GameState | null = null;
  private connToPlayer = new Map<string, string>();
  private nextPlayerNum = 1;

  constructor(opts: HostCoreOptions) {
    this.code = opts.code;
    this.send = opts.send;
    this.persist = opts.persist;
    this.rng = opts.rng ?? cryptoRng();
    this.now = opts.now ?? (() => Date.now());
  }

  localHostJoin(token: string, name: string, characterId?: string): void {
    const cleanName = sanitizeName(name, 'Host');
    let player = this.players.find((p) => p.token === token);
    if (!player) {
      player = {
        id: this.allocatePlayerId(),
        token,
        name: cleanName,
        characterId: getCharacter(characterId).id,
        connected: true,
        connId: LOCAL_CONN_ID,
        disconnectedAt: null,
      };
      this.players.push(player);
    } else {
      if (this.phase === 'lobby') {
        player.name = cleanName;
        player.characterId = getCharacter(characterId).id;
      }
      player.connected = true;
      player.connId = LOCAL_CONN_ID;
      player.disconnectedAt = null;
    }

    this.hostId = player.id;
    this.connToPlayer.set(LOCAL_CONN_ID, player.id);

    this.send(LOCAL_CONN_ID, { type: 'welcome', playerId: player.id, code: this.code });
    this.broadcastLobby();
    if (this.phase === 'game' && this.gameState) {
      this.broadcastState([]);
    }
    this.save();
  }

  onConnect(_connId: string): void {
    // Wait for hello handshake before registering a player.
  }

  onMessage(connId: string, msg: ClientMsg): void {
    if (msg.type === 'hello') {
      this.handleHello(connId, msg);
      return;
    }

    const playerId = this.connToPlayer.get(connId);
    if (!playerId) {
      this.send(connId, { type: 'error', message: 'Not registered in lobby' });
      return;
    }

    switch (msg.type) {
      case 'setRules':
        this.handleSetRules(connId, playerId, msg.rules);
        break;
      case 'startGame':
        this.handleStartGame(connId, playerId);
        break;
      case 'action':
        this.handleAction(connId, playerId, msg.action);
        break;
      case 'rematch':
        this.handleRematch(connId, playerId);
        break;
      case 'kick':
        this.handleKick(connId, playerId, msg.playerId);
        break;
      case 'leave':
        this.handleLeave(connId, playerId);
        break;
    }
  }

  onDisconnect(connId: string): void {
    const playerId = this.connToPlayer.get(connId);
    if (!playerId) return;
    this.connToPlayer.delete(connId);

    const player = this.players.find((p) => p.id === playerId);
    if (!player || player.connId !== connId) return;

    player.connected = false;
    player.connId = null;
    player.disconnectedAt = this.now();

    this.broadcastLobby();
    if (this.phase === 'game' && this.gameState) {
      this.broadcastState([]);
    }
    this.save();
  }

  tick(now = this.now()): void {
    const state = this.gameState;
    if (this.phase !== 'game' || !state || state.phase !== 'playing') {
      return;
    }
    if (this.expireTurnIfNeeded(now)) return;

    const race = state.pendingNineRace;
    if (race) {
      // Give every remaining player a chance to reconnect before resolving missed clicks.
      const allRemainingDisconnected = race.remainingPlayerIds.every((id) => {
        const player = this.players.find((p) => p.id === id);
        return player && !player.connected && player.disconnectedAt !== null &&
          now - player.disconnectedAt >= DISCONNECT_GRACE_MS;
      });
      if (allRemainingDisconnected) {
        let next = state;
        const events: GameEvent[] = [];
        for (const id of race.remainingPlayerIds) {
          const result = applyAction(next, id, { type: 'clickNine', raceId: race.id }, this.rng, now);
          if (!result.ok) return;
          next = result.state;
          events.push(...result.events);
        }
        this.gameState = next;
        this.broadcastState(events);
        this.save();
      }
      return;
    }

    // In timed games, the turn deadline also covers disconnected players.
    if (state.rules.turnSeconds > 0) return;

    const colorChooserId =
      state.pendingSwapColor?.playerId ?? state.pendingRoulette?.targetPlayerId;
    if (colorChooserId) {
      const chooser = this.players.find((p) => p.id === colorChooserId);
      if (chooser && !chooser.connected && chooser.disconnectedAt !== null) {
        const graceStart = Math.max(chooser.disconnectedAt, state.lastActionAt);
        if (now - graceStart >= DISCONNECT_GRACE_MS) {
          const fallbackColor = state.activeSide === 'dark' ? 'pink' : 'red';
          const res = applyAction(
            state,
            chooser.id,
            {
              type: state.pendingSwapColor ? 'chooseSwapColor' : 'chooseRouletteColor',
              color: fallbackColor,
            },
            this.rng,
            now
          );
          if (res.ok) {
            this.gameState = res.state;
            this.broadcastState(res.events);
            this.save();
          }
        }
      }
      return;
    }

    const turnPlayerId = state.players[state.turn]?.id;
    if (!turnPlayerId) return;

    const player = this.players.find((p) => p.id === turnPlayerId);
    if (!player || player.connected || player.disconnectedAt === null) {
      return;
    }

    const graceStart = Math.max(player.disconnectedAt, state.lastActionAt);
    if (now - graceStart < DISCONNECT_GRACE_MS) {
      return;
    }

    const combinedEvents: GameEvent[] = [];

    if (state.pendingDraw?.playerId === player.id) {
      const passRes = applyAction(state, player.id, { type: 'pass' }, this.rng, now);
      if (!passRes.ok) return;
      this.gameState = passRes.state;
      combinedEvents.push(...passRes.events);
    } else {
      const drawRes = applyAction(state, player.id, { type: 'draw' }, this.rng, now);
      if (!drawRes.ok) return;
      this.gameState = drawRes.state;
      combinedEvents.push(...drawRes.events);

      if (this.gameState.pendingDraw?.playerId === player.id) {
        const passRes = applyAction(this.gameState, player.id, { type: 'pass' }, this.rng, now);
        if (passRes.ok) {
          this.gameState = passRes.state;
          combinedEvents.push(...passRes.events);
        }
      }
    }

    this.broadcastState(combinedEvents);
    this.save();
  }

  snapshot(): HostSnapshot {
    return {
      code: this.code,
      hostId: this.hostId,
      phase: this.phase,
      rules: { ...this.rules },
      players: this.players.map((p) => ({
        id: p.id,
        token: p.token,
        name: p.name,
        characterId: p.characterId,
      })),
      gameState: this.gameState ? structuredClone(this.gameState) : null,
      nextPlayerNum: this.nextPlayerNum,
      savedAt: this.now(),
    };
  }

  static restore(snapshot: HostSnapshot, opts: Omit<HostCoreOptions, 'code'>): HostCore {
    const core = new HostCore({ ...opts, code: snapshot.code });
    core.hostId = snapshot.hostId;
    core.phase = snapshot.phase;
    core.rules = sanitizeRules(snapshot.rules);
    core.nextPlayerNum = snapshot.nextPlayerNum;
    core.gameState = snapshot.gameState ? structuredClone(snapshot.gameState) : null;
    if (core.gameState) {
      core.gameState.activeSide ??= 'light';
      core.gameState.drawPenaltyMin ??= 0;
      core.gameState.eliminated ??= [];
      core.gameState.pendingRoulette ??= null;
      core.gameState.pendingSwapColor ??= null;
      core.gameState.pendingNineRace ??= null;
      core.gameState.rules = sanitizeRules(core.gameState.rules);
      if (core.gameState.turnDeadlineAt === undefined) {
        const seconds = core.gameState.rules.turnSeconds;
        core.gameState.turnDeadlineAt =
          core.gameState.phase === 'playing' && !core.gameState.pendingNineRace && seconds > 0
            ? core.now() + seconds * 1000
            : null;
      }
    }
    const restoredAt = core.now();
    core.players = snapshot.players.map((p) => ({
      id: p.id,
      token: p.token,
      name: p.name,
      characterId: getCharacter(p.characterId).id,
      connected: false,
      connId: null,
      disconnectedAt: restoredAt,
    }));
    return core;
  }

  private handleHello(
    connId: string,
    msg: Extract<ClientMsg, { type: 'hello' }>
  ): void {
    if (msg.version !== PROTOCOL_VERSION) {
      this.send(connId, {
        type: 'rejected',
        reason: `Version mismatch (expected v${PROTOCOL_VERSION})`,
      });
      return;
    }

    if (!msg.token) {
      this.send(connId, { type: 'rejected', reason: 'Missing player token' });
      return;
    }

    const cleanName = sanitizeName(msg.name);
    let player = this.players.find((p) => p.token === msg.token);

    if (!player) {
      if (this.phase === 'game') {
        this.send(connId, { type: 'rejected', reason: 'game in progress' });
        return;
      }
      if (this.players.length >= MAX_PLAYERS) {
        this.send(connId, { type: 'rejected', reason: 'lobby is full' });
        return;
      }
      player = {
        id: this.allocatePlayerId(),
        token: msg.token,
        name: cleanName,
        characterId: getCharacter(msg.characterId).id,
        connected: true,
        connId,
        disconnectedAt: null,
      };
      this.players.push(player);
    } else {
      if (player.connId && player.connId !== connId) {
        this.connToPlayer.delete(player.connId);
      }
      if (this.phase === 'lobby') {
        player.name = cleanName;
        player.characterId = getCharacter(msg.characterId).id;
      }
      player.connected = true;
      player.connId = connId;
      player.disconnectedAt = null;
    }

    this.connToPlayer.set(connId, player.id);
    this.send(connId, { type: 'welcome', playerId: player.id, code: this.code });
    this.broadcastLobby();

    if (this.phase === 'game' && this.gameState) {
      this.broadcastState([]);
    }
    this.save();
  }

  private handleSetRules(connId: string, playerId: string, rules: GameRules): void {
    if (playerId !== this.hostId) {
      this.send(connId, { type: 'error', message: 'Only the host can change rules' });
      return;
    }
    if (this.phase !== 'lobby') {
      this.send(connId, { type: 'error', message: 'Cannot change rules during a game' });
      return;
    }
    this.rules = sanitizeRules(rules);
    this.broadcastLobby();
    this.save();
  }

  private handleStartGame(connId: string, playerId: string): void {
    if (playerId !== this.hostId) {
      this.send(connId, { type: 'error', message: 'Only the host can start the game' });
      return;
    }
    if (this.phase !== 'lobby') {
      this.send(connId, { type: 'error', message: 'Game already started' });
      return;
    }
    if (this.players.length < 2) {
      this.send(connId, { type: 'error', message: 'Need at least 2 players to start' });
      return;
    }

    this.gameState = createGame(
      this.players,
      this.rng,
      this.now(),
      this.rules
    );
    this.phase = 'game';
    this.broadcastLobby();
    this.broadcastState([]);
    this.save();
  }

  private handleAction(
    connId: string,
    playerId: string,
    action: Extract<ClientMsg, { type: 'action' }>['action']
  ): void {
    if (this.phase !== 'game' || !this.gameState) {
      this.send(connId, { type: 'error', message: 'No active game' });
      return;
    }

    const now = this.now();
    if (this.expireTurnIfNeeded(now)) return;
    const res = applyAction(this.gameState, playerId, action, this.rng, now);
    if (!res.ok) {
      this.send(connId, { type: 'error', message: res.error });
      return;
    }

    this.gameState = res.state;
    this.broadcastState(res.events);
    this.save();
  }

  private expireTurnIfNeeded(now: number): boolean {
    if (!this.gameState) return false;
    const result = expireTurn(this.gameState, this.rng, now);
    if (!result) return false;
    this.gameState = result.state;
    this.broadcastState(result.events);
    this.save();
    return true;
  }

  private handleRematch(connId: string, playerId: string): void {
    if (playerId !== this.hostId) {
      this.send(connId, { type: 'error', message: 'Only the host can start a rematch' });
      return;
    }
    this.phase = 'lobby';
    this.gameState = null;
    this.broadcastLobby();
    this.save();
  }

  private handleKick(connId: string, playerId: string, targetId: string): void {
    if (playerId !== this.hostId) {
      this.send(connId, { type: 'error', message: 'Only the host can kick players' });
      return;
    }
    if (this.phase !== 'lobby') {
      this.send(connId, { type: 'error', message: 'Cannot kick during a game' });
      return;
    }
    if (targetId === this.hostId) {
      this.send(connId, { type: 'error', message: 'Cannot kick the host' });
      return;
    }

    const idx = this.players.findIndex((p) => p.id === targetId);
    if (idx === -1) return;

    const target = this.players[idx]!;
    if (target.connId) {
      this.send(target.connId, { type: 'kicked' });
      this.connToPlayer.delete(target.connId);
    }
    this.players.splice(idx, 1);
    this.broadcastLobby();
    this.save();
  }

  private handleLeave(connId: string, playerId: string): void {
    this.connToPlayer.delete(connId);
    const idx = this.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;

    if (this.phase === 'lobby') {
      this.players.splice(idx, 1);
      this.broadcastLobby();
    } else {
      const player = this.players[idx]!;
      player.connected = false;
      player.connId = null;
      player.disconnectedAt = this.now();
      this.broadcastLobby();
      if (this.gameState) {
        this.broadcastState([]);
      }
    }
    this.save();
  }

  private allocatePlayerId(): string {
    const id = `p${this.nextPlayerNum}`;
    this.nextPlayerNum++;
    return id;
  }

  private connectedMap(): Record<string, boolean> {
    const map: Record<string, boolean> = {};
    for (const p of this.players) {
      map[p.id] = p.connected;
    }
    return map;
  }

  private lobbyRoster(): LobbyPlayer[] {
    return this.players.map((p) => ({
      id: p.id,
      name: p.name,
      characterId: p.characterId,
      connected: p.connected,
    }));
  }

  private broadcastLobby(): void {
    if (!this.hostId) return;
    const msg: HostMsg = {
      type: 'lobby',
      code: this.code,
      hostId: this.hostId,
      players: this.lobbyRoster(),
      phase: this.phase,
      rules: { ...this.rules },
    };
    for (const p of this.players) {
      if (p.connected && p.connId) {
        this.send(p.connId, msg);
      }
    }
  }

  private broadcastState(events: GameEvent[]): void {
    if (!this.gameState) return;
    const connected = this.connectedMap();
    const now = this.now();
    for (const p of this.players) {
      if (p.connected && p.connId) {
        this.send(p.connId, {
          type: 'state',
          view: toPlayerView(this.gameState, p.id, connected, now),
          events,
        });
      }
    }
  }

  private save(): void {
    if (this.persist) {
      this.persist(this.snapshot());
    }
  }
}
