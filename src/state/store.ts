import { create } from 'zustand';
import { setAudioSettings, unlockAudio } from '../audio/audio';
import { DEFAULT_RULES, sanitizeRules, type GameRules } from '../game/gameRules';
import type { Action, GameEvent, PlayerView } from '../game/types';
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
  themeId: string;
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
        musicVolume: typeof parsed.musicVolume === 'number' ? parsed.musicVolume : 0.35,
        sfxVolume: typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : 0.65,
        muted: Boolean(parsed.muted),
        themeId: typeof parsed.themeId === 'string' ? parsed.themeId : DEFAULT_THEME_ID,
      };
    }
  } catch {
    // Ignore invalid stored settings.
  }
  return {
    musicVolume: 0.35,
    sfxVolume: 0.65,
    muted: false,
    themeId: DEFAULT_THEME_ID,
  };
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

function formatEventText(ev: GameEvent, players: { id: string; name: string }[]): string {
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? 'Player';
  switch (ev.type) {
    case 'play': {
      const colorLabel = ev.chosenColor
        ? ` (${ev.chosenColor})`
        : ev.card.color
          ? ` ${ev.card.color}`
          : '';
      return `${nameOf(ev.playerId)} played${colorLabel} ${ev.card.value.toUpperCase()}`;
    }
    case 'draw':
      return `${nameOf(ev.playerId)} drew ${ev.count} card${ev.count > 1 ? 's' : ''}`;
    case 'skip':
      return `${nameOf(ev.playerId)} was skipped`;
    case 'reverse':
      return 'Direction reversed!';
    case 'rotate':
      return 'Hands rotated!';
    case 'swap':
      return `${nameOf(ev.playerId)} swapped hands with ${nameOf(ev.targetId)}`;
    case 'stack':
      return `Stack! ${nameOf(ev.playerId)} must draw ${ev.total} or stack`;
    case 'uno':
      return `${nameOf(ev.playerId)} called UNO!`;
    case 'caught':
      return `${nameOf(ev.by)} caught ${nameOf(ev.playerId)}! (+2)`;
    case 'reshuffle':
      return 'Discard pile reshuffled into deck';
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
  pendingWildCardId: string | null;
  pendingSwapCardId: string | null;
  settings: Settings;

  createLobby: (name: string) => Promise<void>;
  joinByCode: (code: string, name: string) => void;
  autoResume: () => void;
  startGame: () => void;
  rematch: () => void;
  kickPlayer: (playerId: string) => void;
  updateRules: (partial: Partial<GameRules>) => void;
  leaveLobby: () => void;
  retryConnection: () => void;
  sendAction: (action: Action) => void;
  openWildPicker: (cardId: string | null) => void;
  openSwapPicker: (cardId: string | null) => void;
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
          pendingWildCardId: msg.phase === 'lobby' ? null : s.pendingWildCardId,
          pendingSwapCardId: msg.phase === 'lobby' ? null : s.pendingSwapCardId,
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
          pendingWildCardId: null,
          pendingSwapCardId: null,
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
          pendingWildCardId: null,
          pendingSwapCardId: null,
          error: 'You were removed from the lobby by the host.',
        });
        break;
    }
  };

  const launchHost = async (opts: {
    name: string;
    restore?: HostSnapshot | null;
  }): Promise<boolean> => {
    teardownTransport();
    set({
      role: 'host',
      connection: 'connecting',
      error: null,
      eventLog: [],
      pendingEvents: [],
      pendingWildCardId: null,
      pendingSwapCardId: null,
    });

    try {
      const handle = await startHosting({
        name: opts.name,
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
        pendingWildCardId: null,
        pendingSwapCardId: null,
        error: err instanceof Error ? err.message : 'Failed to create lobby',
      });
      return false;
    }
  };

  const launchClient = (code: string, name: string) => {
    teardownTransport();
    set({
      role: 'client',
      code,
      connection: 'connecting',
      error: null,
      eventLog: [],
      pendingEvents: [],
      pendingWildCardId: null,
      pendingSwapCardId: null,
    });

    clientHandle = joinLobby({
      code,
      name,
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
    pendingWildCardId: null,
    pendingSwapCardId: null,
    settings: initialSettings,

    async createLobby(name) {
      unlockAudio();
      const ok = await launchHost({ name });
      if (ok && hostHandle) {
        hostHandle.sendLocal({ type: 'setRules', rules: loadSavedRules() });
      }
    },

    joinByCode(code, name) {
      unlockAudio();
      launchClient(code, name);
    },

    autoResume() {
      const saved = getSavedSession();
      if (!saved) return;
      if (saved.role === 'host') {
        const snap = loadHostSnapshot(saved.code);
        if (snap) {
          void launchHost({ name: saved.name, restore: snap });
        } else {
          clearSession();
        }
      } else if (saved.role === 'client') {
        launchClient(saved.code, saved.name);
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
        pendingWildCardId: null,
        pendingSwapCardId: null,
      });
    },

    retryConnection() {
      if (clientHandle) {
        clientHandle.retry();
      } else {
        const saved = getSavedSession();
        if (saved?.role === 'host') {
          const snap = loadHostSnapshot(saved.code);
          void launchHost({ name: saved.name, restore: snap });
        }
      }
    },

    sendAction(action) {
      unlockAudio();
      set({ error: null, pendingWildCardId: null, pendingSwapCardId: null });
      sendClientMsg({ type: 'action', action });
    },

    openWildPicker(cardId) {
      set({ pendingWildCardId: cardId });
    },

    openSwapPicker(cardId) {
      set({ pendingSwapCardId: cardId });
    },

    clearError() {
      set({ error: null });
    },

    updateSettings(partial) {
      const next = { ...get().settings, ...partial };
      persistSettings(next);
      setAudioSettings(next);
      set({ settings: next });
    },
  };
});
