import { create } from 'zustand';
import { setAudioSettings, unlockAudio } from '../audio/audio';
import {
  DEFAULT_RULES,
  getDeckPresetRules,
  sanitizeRules,
  type GameRules,
} from '../game/gameRules';
import type { Action, Color, DeckId, GameEvent, PlayerView, Value } from '../game/types';
import { joinLobby, type ClientHandle } from '../net/client';
import { startHosting, type HostHandle } from '../net/host';
import type { HostSnapshot } from '../net/hostCore';
import type { ClientMsg, HostMsg, LobbyPlayer } from '../net/protocol';
import { clearSession, getSavedSession, loadHostSnapshot } from '../net/storage';
import { DEFAULT_THEME_ID } from '../themes';

export type Screen = 'home' | 'lobby' | 'game';
export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'lost';

export interface Settings {
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  darkMode: boolean;
  themeId: string;
}

export interface PendingPlay {
  cardId: string;
  needsColor: boolean;
  needsTarget: boolean;
  targetKind: 'swap' | 'draw2' | null;
  chosenColor?: Color;
  targetPlayerId?: string;
}

export interface QueuedEvent {
  seq: number;
  event: GameEvent;
}

export interface EventLogEntry {
  id: number;
  text: string;
}

const SETTINGS_KEY = 'uno3d:settings';
const RULES_KEY = 'uno3d:rules';

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Settings>;
      return {
        musicVolume: typeof parsed.musicVolume === 'number' ? parsed.musicVolume : 0,
        sfxVolume: typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : 0.65,
        muted: Boolean(parsed.muted),
        darkMode: parsed.darkMode === undefined ? true : Boolean(parsed.darkMode),
        themeId: typeof parsed.themeId === 'string' ? parsed.themeId : DEFAULT_THEME_ID,
      };
    }
  } catch {
    // Ignore invalid stored settings.
  }
  return {
    musicVolume: 0,
    sfxVolume: 0.65,
    muted: false,
    darkMode: true,
    themeId: DEFAULT_THEME_ID,
  };
}

function applyThemeMode(darkMode: boolean) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
  }
}

function persistSettings(settings: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors.
  }
}

function loadSavedRules(): GameRules {
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (raw) {
      return sanitizeRules(JSON.parse(raw));
    }
  } catch {
    // Ignore invalid stored rules.
  }
  return { ...DEFAULT_RULES };
}

function persistRules(rules: GameRules) {
  try {
    localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage quota errors.
  }
}

function formatCardValue(value: Value): string {
  switch (value) {
    case 'draw1':
      return '+1';
    case 'draw2':
    case 'wild2':
      return value === 'wild2' ? 'WILD +2' : '+2';
    case 'draw4':
      return '+4';
    case 'draw5':
      return '+5';
    case 'wild4':
      return 'WILD +4';
    case 'wildReverse4':
      return 'WILD REVERSE +4';
    case 'wild6':
      return 'WILD +6';
    case 'wild10':
      return 'WILD +10';
    case 'wildDrawColor':
      return 'WILD DRAW COLOR';
    case 'wildColorRoulette':
      return 'COLOR ROULETTE';
    case 'skipAll':
      return 'SKIP EVERYONE';
    case 'discardAll':
      return 'DISCARD ALL';
    case 'wildSkip':
      return 'WILD SKIP';
    case 'wildDoubleSkip':
      return 'WILD DOUBLE SKIP';
    case 'wildReverse':
      return 'WILD REVERSE';
    case 'wildTargetDraw2':
      return 'WILD TARGET +2';
    case 'wildSwap':
      return 'WILD SWAP';
    default:
      return value.toUpperCase();
  }
}

function formatEventText(ev: GameEvent, players: { id: string; name: string }[]): string {
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? 'Player';
  switch (ev.type) {
    case 'play': {
      const colorLabel = ev.chosenColor
        ? ` (${ev.chosenColor})`
        : ev.card.color
          ? ` ${ev.card.color}`
          : '';
      return `${nameOf(ev.playerId)} played${colorLabel} ${formatCardValue(ev.card.value)}`;
    }
    case 'draw':
      return `${nameOf(ev.playerId)} drew ${ev.count} card${ev.count > 1 ? 's' : ''}`;
    case 'ninePenalty':
      return `${nameOf(ev.playerId)} clicked last (+${ev.count})`;
    case 'turnTimeout':
      return `${nameOf(ev.playerId)} ran out of time (+2)`;
    case 'skip':
      return `${nameOf(ev.playerId)} was skipped`;
    case 'skipAll':
      return `${nameOf(ev.playerId)} skipped everyone!`;
    case 'reverse':
      return 'Direction reversed!';
    case 'rotate':
      return 'Hands rotated!';
    case 'swap':
      return `${nameOf(ev.playerId)} swapped hands with ${nameOf(ev.targetId)}`;
    case 'stack':
      return `Stack! ${nameOf(ev.playerId)} must draw ${ev.total} or stack`;
    case 'flip':
      return `${nameOf(ev.playerId)} flipped to ${ev.side.toUpperCase()} side!`;
    case 'discardAll':
      return `${nameOf(ev.playerId)} discarded ${ev.count} ${ev.color} card${ev.count > 1 ? 's' : ''}!`;
    case 'eliminated':
      return `${nameOf(ev.playerId)} hit ${ev.handSize} cards and was eliminated!`;
    case 'rouletteStart':
      return `${nameOf(ev.playerId)} must spin Color Roulette!`;
    case 'rouletteResult':
      return `${nameOf(ev.playerId)} picked ${ev.color} and drew ${ev.count}!`;
    case 'targetDraw':
      return `${nameOf(ev.playerId)} made ${nameOf(ev.targetId)} draw ${ev.count}!`;
    case 'uno':
      return `${nameOf(ev.playerId)} called UNO!`;
    case 'caught':
      return `${nameOf(ev.by)} caught ${nameOf(ev.playerId)}! (+2)`;
    case 'reshuffle':
      return 'Draw pile refilled';
    case 'turn':
      return `${nameOf(ev.playerId)}'s turn`;
    case 'win':
      return `${nameOf(ev.playerId)} wins the game!`;
  }
}

let hostHandle: HostHandle | null = null;
let clientHandle: ClientHandle | null = null;
let seqCounter = 1;
let logCounter = 1;

function teardownTransport() {
  if (hostHandle) {
    hostHandle.destroy();
    hostHandle = null;
  }
  if (clientHandle) {
    clientHandle.leave();
    clientHandle = null;
  }
}

const initialSettings = loadSettings();
setAudioSettings(initialSettings);
applyThemeMode(initialSettings.darkMode);

interface GameStore {
  screen: Screen;
  role: 'host' | 'client' | null;
  code: string | null;
  myId: string | null;
  lobby: {
    code: string;
    hostId: string;
    players: LobbyPlayer[];
    phase: 'lobby' | 'game';
    rules: GameRules;
  } | null;
  view: PlayerView | null;
  connection: ConnectionStatus;
  error: string | null;
  eventLog: EventLogEntry[];
  pendingEvents: QueuedEvent[];
  pendingPlay: PendingPlay | null;
  settings: Settings;

  createLobby: (name: string, characterId: string) => Promise<void>;
  joinByCode: (code: string, name: string, characterId: string) => void;
  autoResume: () => void;
  startGame: () => void;
  rematch: () => void;
  kickPlayer: (playerId: string) => void;
  selectDeck: (deckId: DeckId) => void;
  updateRules: (partial: Partial<GameRules>) => void;
  leaveLobby: () => void;
  retryConnection: () => void;
  sendAction: (action: Action) => void;
  startPendingPlay: (play: PendingPlay) => void;
  resolvePendingColor: (color: Color) => void;
  resolvePendingTarget: (targetId: string) => void;
  cancelPendingPlay: () => void;
  clearError: () => void;
  updateSettings: (partial: Partial<Settings>) => void;
}

function sendClientMsg(msg: ClientMsg) {
  if (hostHandle) {
    hostHandle.sendLocal(msg);
  } else if (clientHandle) {
    clientHandle.send(msg);
  }
}

export const useGameStore = create<GameStore>((set, get) => {
  const handleHostMsg = (msg: HostMsg) => {
    switch (msg.type) {
      case 'welcome':
        set({ myId: msg.playerId, code: msg.code, error: null });
        break;
      case 'lobby':
        set((s) => ({
          lobby: {
            code: msg.code,
            hostId: msg.hostId,
            players: msg.players,
            phase: msg.phase,
            rules: msg.rules,
          },
          screen: msg.phase === 'lobby' ? 'lobby' : s.screen,
          view: msg.phase === 'lobby' ? null : s.view,
          pendingPlay: msg.phase === 'lobby' ? null : s.pendingPlay,
        }));
        break;
      case 'state': {
        const incoming = msg.events.map((event) => ({ seq: seqCounter++, event }));
        const logAdds = msg.events
          .filter((e) => e.type !== 'turn')
          .map((e) => ({
            id: logCounter++,
            text: formatEventText(e, msg.view.players),
          }));

        set((s) => ({
          screen: 'game',
          view: msg.view,
          pendingPlay: msg.events.some(
            (event) => event.type === 'turnTimeout' && event.playerId === msg.view.me.id
          ) ? null : s.pendingPlay,
          pendingEvents: [...s.pendingEvents, ...incoming].slice(-40),
          eventLog: [...s.eventLog, ...logAdds].slice(-5),
        }));
        break;
      }
      case 'error':
        set({ error: msg.message });
        break;
      case 'rejected':
        teardownTransport();
        clearSession();
        set({
          screen: 'home',
          role: null,
          code: null,
          myId: null,
          lobby: null,
          view: null,
          connection: 'idle',
          pendingPlay: null,
          error: `Could not join: ${msg.reason}`,
        });
        break;
      case 'kicked':
        teardownTransport();
        clearSession();
        set({
          screen: 'home',
          role: null,
          code: null,
          myId: null,
          lobby: null,
          view: null,
          connection: 'idle',
          pendingPlay: null,
          error: 'You were removed from the lobby by the host.',
        });
        break;
    }
  };

  const launchHost = async (opts: {
    name: string;
    characterId: string;
    restore?: HostSnapshot | null;
  }): Promise<boolean> => {
    teardownTransport();
    set({
      role: 'host',
      connection: 'connecting',
      error: null,
      eventLog: [],
      pendingEvents: [],
      pendingPlay: null,
    });

    try {
      const handle = await startHosting({
        name: opts.name,
        characterId: opts.characterId,
        restore: opts.restore,
        onMessage: handleHostMsg,
        onStatus: (status) => set({ connection: status }),
        onError: (message) => set({ error: message }),
      });
      hostHandle = handle;
      set({ code: handle.code });
      return true;
    } catch (err) {
      teardownTransport();
      clearSession();
      set({
        screen: 'home',
        role: null,
        code: null,
        myId: null,
        lobby: null,
        view: null,
        connection: 'idle',
        pendingPlay: null,
        error: err instanceof Error ? err.message : 'Failed to create lobby',
      });
      return false;
    }
  };

  const launchClient = (code: string, name: string, characterId: string) => {
    teardownTransport();
    set({
      role: 'client',
      code,
      connection: 'connecting',
      error: null,
      eventLog: [],
      pendingEvents: [],
      pendingPlay: null,
    });

    clientHandle = joinLobby({
      code,
      name,
      characterId,
      onMessage: handleHostMsg,
      onStatus: (status) =>
        set((s) => {
          if (status === 'lost' && s.screen === 'home') {
            return { connection: 'idle', role: null, code: null };
          }
          return { connection: status };
        }),
      onError: (message) => set({ error: message }),
    });
  };

  return {
    screen: 'home',
    role: null,
    code: null,
    myId: null,
    lobby: null,
    view: null,
    connection: 'idle',
    error: null,
    eventLog: [],
    pendingEvents: [],
    pendingPlay: null,
    settings: initialSettings,

    async createLobby(name, characterId) {
      unlockAudio();
      const ok = await launchHost({ name, characterId });
      if (ok && hostHandle) {
        hostHandle.sendLocal({ type: 'setRules', rules: loadSavedRules() });
      }
    },

    joinByCode(code, name, characterId) {
      unlockAudio();
      launchClient(code, name, characterId);
    },

    autoResume() {
      const saved = getSavedSession();
      if (!saved) return;
      if (saved.role === 'host') {
        const snap = loadHostSnapshot(saved.code);
        if (snap) {
          void launchHost({ name: saved.name, characterId: saved.characterId, restore: snap });
        } else {
          clearSession();
        }
      } else if (saved.role === 'client') {
        launchClient(saved.code, saved.name, saved.characterId);
      }
    },

    startGame() {
      unlockAudio();
      sendClientMsg({ type: 'startGame' });
    },

    rematch() {
      unlockAudio();
      sendClientMsg({ type: 'rematch' });
    },

    kickPlayer(playerId) {
      sendClientMsg({ type: 'kick', playerId });
    },

    selectDeck(deckId) {
      get().updateRules(getDeckPresetRules(deckId));
    },

    updateRules(partial) {
      const current = get().lobby?.rules ?? DEFAULT_RULES;
      const merged = sanitizeRules({ ...current, ...partial });
      persistRules(merged);
      sendClientMsg({ type: 'setRules', rules: merged });
    },

    leaveLobby() {
      if (hostHandle) {
        hostHandle.destroy();
        hostHandle = null;
      }
      if (clientHandle) {
        clientHandle.leave();
        clientHandle = null;
      }
      clearSession();
      set({
        screen: 'home',
        role: null,
        code: null,
        myId: null,
        lobby: null,
        view: null,
        connection: 'idle',
        error: null,
        eventLog: [],
        pendingEvents: [],
        pendingPlay: null,
      });
    },

    retryConnection() {
      if (clientHandle) {
        clientHandle.retry();
      } else {
        const saved = getSavedSession();
        if (saved?.role === 'host') {
          const snap = loadHostSnapshot(saved.code);
          void launchHost({ name: saved.name, characterId: saved.characterId, restore: snap });
        }
      }
    },

    sendAction(action) {
      unlockAudio();
      set({ error: null, pendingPlay: null });
      sendClientMsg({ type: 'action', action });
    },

    startPendingPlay(play) {
      set({ pendingPlay: play });
    },

    resolvePendingColor(color) {
      const p = get().pendingPlay;
      if (!p) return;
      if (p.needsTarget && !p.targetPlayerId) {
        set({ pendingPlay: { ...p, chosenColor: color } });
      } else {
        get().sendAction({
          type: 'play',
          cardId: p.cardId,
          chosenColor: color,
          ...(p.targetKind === 'swap' && p.targetPlayerId
            ? { swapTargetId: p.targetPlayerId }
            : {}),
          ...(p.targetPlayerId ? { targetPlayerId: p.targetPlayerId } : {}),
        });
      }
    },

    resolvePendingTarget(targetId) {
      const p = get().pendingPlay;
      if (!p) return;
      get().sendAction({
        type: 'play',
        cardId: p.cardId,
        ...(p.chosenColor ? { chosenColor: p.chosenColor } : {}),
        ...(p.targetKind === 'swap' ? { swapTargetId: targetId } : {}),
        targetPlayerId: targetId,
      });
    },

    cancelPendingPlay() {
      set({ pendingPlay: null });
    },

    clearError() {
      set({ error: null });
    },

    updateSettings(partial) {
      const next = { ...get().settings, ...partial };
      persistSettings(next);
      if (partial.musicVolume && partial.musicVolume > 0) {
        unlockAudio();
      }
      setAudioSettings(next);
      applyThemeMode(next.darkMode);
      set({ settings: next });
    },
  };
});
