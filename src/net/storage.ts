import { getCharacter } from '../game/characters';
import type { HostSnapshot } from './hostCore';

const TOKEN_KEY = 'uno3d:token';
const SESSION_KEY = 'uno3d:session';
const HOST_SNAPSHOT_KEY = 'uno3d:host';
const NAME_KEY = 'uno3d:name';
const CHARACTER_KEY = 'uno3d:character';

export interface SavedSession {
  role: 'host' | 'client';
  code: string;
  name: string;
  characterId: string;
}

export function getToken(): string {
  let token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) {
    token =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

export function getSavedSession(): SavedSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (
      (parsed.role === 'host' || parsed.role === 'client') &&
      typeof parsed.code === 'string' &&
      typeof parsed.name === 'string'
    ) {
      return {
        role: parsed.role,
        code: parsed.code,
        name: parsed.name,
        characterId: getCharacter(parsed.characterId).id,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: SavedSession): void {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(HOST_SNAPSHOT_KEY);
}

export function saveHostSnapshot(snapshot: HostSnapshot): void {
  try {
    sessionStorage.setItem(HOST_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors.
  }
}

const MAX_HOST_SNAPSHOT_AGE_MS = 2 * 60 * 60 * 1000;

export function loadHostSnapshot(code: string): HostSnapshot | null {
  try {
    const raw = sessionStorage.getItem(HOST_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HostSnapshot;
    if (parsed.code !== code) return null;
    if (Date.now() - parsed.savedAt > MAX_HOST_SNAPSHOT_AGE_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSavedName(): string {
  return localStorage.getItem(NAME_KEY) ?? '';
}

export function saveName(name: string): void {
  localStorage.setItem(NAME_KEY, name.trim().slice(0, 16));
}

export function getSavedCharacterId(): string {
  return getCharacter(localStorage.getItem(CHARACTER_KEY)).id;
}

export function saveCharacterId(id: string): void {
  localStorage.setItem(CHARACTER_KEY, getCharacter(id).id);
}
