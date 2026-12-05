import type { DataConnection, Peer } from 'peerjs';
import { PEER_PREFIX } from '../config';
import { generateCode, normalizeCode } from './codes';
import { HostCore, LOCAL_CONN_ID, type HostSnapshot } from './hostCore';
import { createPeer, formatPeerError } from './peer';
import type { ClientMsg, HostMsg } from './protocol';
import { getToken, saveCharacterId, saveHostSnapshot, saveName, saveSession } from './storage';

export interface HostHandle {
  code: string;
  sendLocal: (msg: ClientMsg) => void;
  destroy: () => void;
}

export interface StartHostingOptions {
  code?: string;
  name: string;
  characterId: string;
  restore?: HostSnapshot | null;
  onMessage: (msg: HostMsg) => void;
  onStatus: (status: 'connecting' | 'connected' | 'reconnecting' | 'lost') => void;
  onError: (message: string) => void;
}

export async function startHosting(opts: StartHostingOptions): Promise<HostHandle> {
  const code = normalizeCode(opts.restore?.code ?? opts.code ?? generateCode());
  const cleanName = opts.name.trim().slice(0, 16) || 'Host';
  saveName(cleanName);
  saveCharacterId(opts.characterId);
  saveSession({ role: 'host', code, name: cleanName, characterId: opts.characterId });

  const conns = new Map<string, DataConnection>();
  const pendingSend = new Map<string, HostMsg[]>();
  let destroyed = false;
  let nextConnNum = 1;
  const abortController = new AbortController();

  const send = (connId: string, msg: HostMsg) => {
    if (destroyed) return;
    if (connId === LOCAL_CONN_ID) {
      opts.onMessage(msg);
      return;
    }
    const conn = conns.get(connId);
    if (!conn) return;
    if (conn.open) {
      conn.send(msg);
    } else {
      const queue = pendingSend.get(connId) ?? [];
      queue.push(msg);
      pendingSend.set(connId, queue);
    }
  };

  const core = opts.restore
    ? HostCore.restore(opts.restore, { send, persist: saveHostSnapshot })
    : new HostCore({ code, send, persist: saveHostSnapshot });

  opts.onStatus('connecting');
  core.localHostJoin(getToken(), cleanName, opts.characterId);

  let peer: Peer | null = null;
  let tickTimer: ReturnType<typeof setInterval> | null = null;

  const wireConnection = (conn: DataConnection) => {
    const connId = `c${nextConnNum++}`;
    conns.set(connId, conn);
    core.onConnect(connId);

    const flushPending = () => {
      const queued = pendingSend.get(connId);
      if (queued) {
        pendingSend.delete(connId);
        for (const msg of queued) {
          if (conn.open) conn.send(msg);
        }
      }
    };

    if (conn.open) {
      flushPending();
    } else {
      conn.on('open', flushPending);
    }

    conn.on('data', (data) => {
      if (destroyed) return;
      if (data && typeof data === 'object' && 'type' in data) {
        core.onMessage(connId, data as ClientMsg);
      }
    });

    const handleClose = () => {
      conns.delete(connId);
      pendingSend.delete(connId);
      core.onDisconnect(connId);
    };

    conn.on('close', handleClose);
    conn.on('error', handleClose);
  };

  try {
    peer = await createPeer(`${PEER_PREFIX}${code}`, abortController.signal);
    if (destroyed) {
      peer.destroy();
      throw new Error('Hosting cancelled');
    }

    opts.onStatus('connected');
    peer.on('connection', wireConnection);
    peer.on('disconnected', () => {
      if (destroyed) return;
      opts.onStatus('reconnecting');
      try {
        peer?.reconnect();
      } catch {
        // Ignore reconnect error.
      }
    });
    peer.on('open', () => {
      if (!destroyed) opts.onStatus('connected');
    });
    peer.on('error', (err) => {
      if (!destroyed) {
        opts.onError(formatPeerError(err));
      }
    });

    tickTimer = setInterval(() => {
      if (!destroyed) {
        core.tick(Date.now());
      }
    }, 1000);
  } catch (err) {
    if (!destroyed) {
      opts.onStatus('lost');
      opts.onError(err instanceof Error ? err.message : 'Failed to create lobby');
    }
    throw err;
  }

  return {
    code,
    sendLocal(msg: ClientMsg) {
      if (!destroyed) {
        core.onMessage(LOCAL_CONN_ID, msg);
      }
    },
    destroy() {
      destroyed = true;
      abortController.abort();
      if (tickTimer !== null) {
        clearInterval(tickTimer);
        tickTimer = null;
      }
      for (const conn of conns.values()) {
        try {
          conn.close();
        } catch {
          // Ignore close error.
        }
      }
      conns.clear();
      pendingSend.clear();
      try {
        peer?.destroy();
      } catch {
        // Ignore destroy error.
      }
    },
  };
}
