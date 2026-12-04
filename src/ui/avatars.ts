const AVATAR_PALETTE: Array<{ bg: string; ring: string }> = [
  { bg: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)', ring: '#fca5a5' },
  { bg: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', ring: '#93c5fd' },
  { bg: 'linear-gradient(135deg, #10b981 0%, #047857 100%)', ring: '#6ee7b7' },
  { bg: 'linear-gradient(135deg, #f59e0b 0%, #b45309 100%)', ring: '#fde68a' },
  { bg: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)', ring: '#c4b5fd' },
  { bg: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)', ring: '#f9a8d4' },
  { bg: 'linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)', ring: '#67e8f9' },
  { bg: 'linear-gradient(135deg, #f97316 0%, #c2410c 100%)', ring: '#fdba74' },
];

export interface AvatarStyle {
  initials: string;
  bg: string;
  ring: string;
}

function hashText(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getAvatarStyle(name: string, id?: string): AvatarStyle {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  let initials = 'P';
  if (parts.length >= 2) {
    initials = `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  } else if (parts.length === 1 && parts[0]!.length > 0) {
    initials = parts[0]![0]!.toUpperCase();
  }

  const key = id || name || 'player';
  const swatch = AVATAR_PALETTE[hashText(key) % AVATAR_PALETTE.length]!;
  return {
    initials,
    bg: swatch.bg,
    ring: swatch.ring,
  };
}
