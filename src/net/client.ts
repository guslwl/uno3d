import type { DataConnection, Peer } from 'peerjs';
import { PEER_PREFIX, PROTOCOL_VERSION } from '../config';
import { normalizeCode } from './codes';
import { createPeer, formatPeerError } from './peer';
import type { ClientMsg, HostMsg } from './protocol';
import { clearSession, getToken, saveCharacterId, saveName, saveSession } from './storage';

export interface ClientHandle {
  code: string;
  send: (msg: ClientMsg) => void;
  retry: () => void;
  leave: () => void;
}

export interface JoinLobbyOptions {
  code: string;
  name: string;
  characterId: string;
  onMessage: (msg: HostMsg) => void;
  onStatus: (status: 'connecting' | 'connected' | 'reconnecting' | 'lost') => void;
  onError: (message: string) => void;
}

const RECONNECT_WINDOW_MS = 60_000;
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 5000;

export function joinLobby(opts: JoinLobbyOptions): ClientHandle {
  const code = normalizeCode(opts.code);
  const cleanName = opts.name.trim().slice(0, 16) || 'Player';
  saveName(cleanName);
  saveCharacterId(opts.characterId);
  saveSession({ role: 'client', code, name: cleanName, characterId: opts.characterId });

  let peer: Peer | null = null;
  let conn: DataConnection | null = null;
  let stopped = false;
  let hasConnectedOnce = false;
  let reconnectStart = 0;
  let backoff = INITIAL_BACKOFF_MS;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let abortController = new AbortController();

  const cleanupAttempt = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    abortController.abort();
    abortController = new AbortController();
    try {
      conn?.close();
    } catch {
      // Ignore close error.
    }
    conn = null;
    try {
      peer?.destroy();
    } catch {
      // Ignore destroy error.
    }
    peer = null;
  };

  const scheduleReconnect = (reason?: string) => {
    if (stopped) return;
    if (!hasConnectedOnce) {
      stopped = true;
      clearSession();
      opts.onStatus('lost');
      if (reason) opts.onError(reason);
      return;
    }

    const now = Date.now();
    if (reconnectStart === 0) {
      reconnectStart = now;
      backoff = INITIAL_BACKOFF_MS;
    }

    if (now - reconnectStart >= RECONNECT_WINDOW_MS) {
      opts.onStatus('lost');
      opts.onError('Connection lost. Click Retry to reconnect.');
      return;
    }

    opts.onStatus('reconnecting');
    const delay = backoff;
    backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);

    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (!stopped) {
        void connectOnce();
      }
    }, delay);
  };

  const connectOnce = async () => {
    if (stopped) return;
    cleanupAttempt();
    opts.onStatus(hasConnectedOnce ? 'reconnecting' : 'connecting');

    try {
      const newPeer = await createPeer(undefined, abortController.signal);
      if (stopped) {
        newPeer.destroy();
        return;
      }
      peer = newPeer;

      const dataConn = newPeer.connect(`${PEER_PREFIX}${code}`, {
        reliable: true,
        serialization: 'json',
      });
      conn = dataConn;

      let attemptDone = false;

      const failAttempt = (errMsg?: string) => {
        if (attemptDone || stopped) return;
        attemptDone = true;
        scheduleReconnect(errMsg);
      };

      newPeer.on('error', (err) => {
        const peerErr = err as { type?: string };
        if (!hasConnectedOnce && peerErr?.type === 'peer-unavailable') {
          failAttempt('Lobby not found. Check the code or link.');
          return;
        }
        failAttempt(formatPeerError(err));
      });

      dataConn.on('open', () => {
        if (stopped || attemptDone) return;
        hasConnectedOnce = true;
        reconnectStart = 0;
        backoff = INITIAL_BACKOFF_MS;
        opts.onStatus('connected');
        dataConn.send({
          type: 'hello',
          version: PROTOCOL_VERSION,
          token: getToken(),
          name: cleanName,
          characterId: opts.characterId,
        } satisfies ClientMsg);
      });

      dataConn.on('data', (data) => {
        if (stopped) return;
        if (!data || typeof data !== 'object' || !('type' in data)) return;
        const msg = data as HostMsg;
        if (msg.type === 'rejected' || msg.type === 'kicked') {
          stopped = true;
          clearSession();
          cleanupAttempt();
        }
        opts.onMessage(msg);
      });

      dataConn.on('close', () => failAttempt());
      dataConn.on('error', (err) => failAttempt(formatPeerError(err)));
    } catch (err) {
      scheduleReconnect(err instanceof Error ? err.message : 'Failed to connect');
    }
  };

  void connectOnce();

  return {
    code,
    send(msg: ClientMsg) {
      if (!stopped && conn?.open) {
        conn.send(msg);
      }
    },
    retry() {
      stopped = false;
      reconnectStart = Date.now();
      backoff = INITIAL_BACKOFF_MS;
      void connectOnce();
    },
    leave() {
      if (conn?.open) {
        try {
          conn.send({ type: 'leave' } satisfies ClientMsg);
        } catch {
          // Ignore send error on leave.
        }
      }
      stopped = true;
      clearSession();
      cleanupAttempt();
    },
  };
}
