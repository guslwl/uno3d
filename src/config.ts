import type { PeerJSOption } from 'peerjs';

export const PEER_PREFIX = 'uno3d-';
export const PROTOCOL_VERSION = 2;

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export function getIceServers(): RTCIceServer[] {
  const servers = [...DEFAULT_ICE_SERVERS];
  const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
  if (turnUrl) {
    const turnUser = import.meta.env.VITE_TURN_USER as string | undefined;
    const turnPass = import.meta.env.VITE_TURN_PASS as string | undefined;
    servers.push({
      urls: turnUrl,
      ...(turnUser ? { username: turnUser } : {}),
      ...(turnPass ? { credential: turnPass } : {}),
    });
  }
  return servers;
}

export function getPeerOptions(): PeerJSOption {
  const options: PeerJSOption = {
    config: {
      iceServers: getIceServers(),
    },
  };

  const host = import.meta.env.VITE_PEER_HOST as string | undefined;
  const port = import.meta.env.VITE_PEER_PORT as string | undefined;
  const path = import.meta.env.VITE_PEER_PATH as string | undefined;
  const secure = import.meta.env.VITE_PEER_SECURE as string | undefined;

  if (host) options.host = host;
  if (port) options.port = Number(port);
  if (path) options.path = path;
  if (secure !== undefined && secure !== '') {
    options.secure = secure === 'true' || secure === '1';
  }

  return options;
}
