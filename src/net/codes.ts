const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;

export function generateCode(): string {
  const chars: string[] = [];
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(CODE_LENGTH);
    globalThis.crypto.getRandomValues(buf);
    for (let i = 0; i < CODE_LENGTH; i++) {
      chars.push(CODE_ALPHABET[buf[i]! % CODE_ALPHABET.length]!);
    }
  } else {
    for (let i = 0; i < CODE_LENGTH; i++) {
      chars.push(CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]!);
    }
  }
  return chars.join('');
}

/** Normalize a raw lobby code or a pasted invite URL (#join=CODE or ?join=CODE). */
export function normalizeCode(input: string): string {
  const trimmed = input.trim();
  const hashMatch = trimmed.match(/#join=([A-Za-z0-9]+)/i);
  if (hashMatch?.[1]) {
    return hashMatch[1].toUpperCase();
  }
  const queryMatch = trimmed.match(/[?&]join=([A-Za-z0-9]+)/i);
  if (queryMatch?.[1]) {
    return queryMatch[1].toUpperCase();
  }
  return trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function joinLink(code: string): string {
  const normalized = normalizeCode(code);
  return `${window.location.origin}${window.location.pathname}#join=${normalized}`;
}

export function extractHashJoinCode(): string | null {
  const match = window.location.hash.match(/join=([A-Za-z0-9]+)/i);
  return match?.[1] ? match[1].toUpperCase() : null;
}
