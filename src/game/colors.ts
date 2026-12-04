import type { Color, DarkColor, LightColor, Side } from './types';

export const LIGHT_COLORS: readonly LightColor[] = ['red', 'yellow', 'green', 'blue'];
export const DARK_COLORS: readonly DarkColor[] = ['pink', 'teal', 'orange', 'purple'];
export const ALL_COLORS: readonly Color[] = [...LIGHT_COLORS, ...DARK_COLORS];

export const COLOR_META: Record<Color, { label: string; hex: string; side: Side }> = {
  red: { label: 'Red', hex: '#e63946', side: 'light' },
  yellow: { label: 'Yellow', hex: '#f4b400', side: 'light' },
  green: { label: 'Green', hex: '#2a9d8f', side: 'light' },
  blue: { label: 'Blue', hex: '#277da1', side: 'light' },
  pink: { label: 'Pink', hex: '#ec4899', side: 'dark' },
  teal: { label: 'Teal', hex: '#06b6d4', side: 'dark' },
  orange: { label: 'Orange', hex: '#f97316', side: 'dark' },
  purple: { label: 'Purple', hex: '#7c3aed', side: 'dark' },
};

export function colorsForSide(side: Side): readonly Color[] {
  return side === 'dark' ? DARK_COLORS : LIGHT_COLORS;
}

export function isValidColorForSide(color: unknown, side: Side): color is Color {
  return typeof color === 'string' && (colorsForSide(side) as readonly string[]).includes(color);
}
