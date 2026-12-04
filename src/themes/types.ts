import type { FC } from 'react';

export interface ThemeSceneProps {
  darkMode?: boolean;
  flipDarkSide?: boolean;
  activeColorHex?: string;
}

export interface Theme {
  id: string;
  name: string;
  /** Sky/background, fog, lights, floor, and surrounding props. */
  Environment: FC<ThemeSceneProps>;
  /** Table mesh whose top surface sits at y = 0. */
  Table: FC<ThemeSceneProps>;
  /** Draw the card back onto a 256x358 (or w x h) canvas. */
  drawCardBack(ctx: CanvasRenderingContext2D, w: number, h: number): void;
  uiAccent: string;
}
