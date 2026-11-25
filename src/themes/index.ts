import { lowPolyTheme } from './lowpoly/LowPolyTheme';
import type { Theme } from './types';

export const DEFAULT_THEME_ID = lowPolyTheme.id;

export const THEMES: Theme[] = [lowPolyTheme];

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? lowPolyTheme;
}

export type { Theme } from './types';
