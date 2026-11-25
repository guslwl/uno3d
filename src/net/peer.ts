import Peer from 'peerjs';
import { getPeerOptions } from '../config';

const ID_RETRY_INTERVAL_MS = 2000;
const ID_RETRY_MAX_MS = 60_000;

export function formatPeerError(err: unknown): string {
  const peerErr = err as { type?: string; message?: string };
  switch (peerErr?.type) {
    case 'peer-unavailable':
      return 'Lobby not found. Check the code or ask the host if the lobby is open.';
    case 'unavailable-id':
      return 'Lobby code is currently in use. Please try again.';
    case 'network':
    case 'socket-error':
    case 'server-error':
      return 'Could not reach signaling server. Check your internet connection.';
    case 'browser-incompatible':
      return 'Your browser does not support WebRTC peer connections.';
    default:
      return peerErr?.message || 'Connection failed.';
  }
}

function tryOpenPeer(id?: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const options = getPeerOptions();
    const peer = id ? new Peer(id, options) : new Peer(options);

    let settled = false;

    const cleanup = () => {
      peer.off('open', onOpen);
      peer.off('error', onError);
    };

    const onOpen = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(peer);
    };

    const onError = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        peer.destroy();
      } catch {
        // Ignore cleanup errors.
      }
      reject(err);
    };

    peer.on('open', onOpen);
    peer.on('error', onError);
  });
}

/** Create and open a PeerJS instance, retrying unavailable-id for up to 60s on host refresh. */
export async function createPeer(id?: string, signal?: AbortSignal): Promise<Peer> {
  const deadline = Date.now() + ID_RETRY_MAX_MS;

  while (true) {
    if (signal?.aborted) {
      throw new Error('Connection cancelled');
    }

    try {
      return await tryOpenPeer(id);
    } catch (err) {
      const peerErr = err as { type?: string };
      if (id && peerErr?.type === 'unavailable-id' && Date.now() < deadline) {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            signal?.removeEventListener('abort', onAbort);
            resolve();
          }, ID_RETRY_INTERVAL_MS);
          const onAbort = () => {
            clearTimeout(timer);
            reject(new Error('Connection cancelled'));
          };
          signal?.addEventListener('abort', onAbort, { once: true });
        });
        continue;
      }
      throw new Error(formatPeerError(err));
    }
  }
}
