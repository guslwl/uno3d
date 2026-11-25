export type DrawMode = 'count' | 'untilPlayable';

export interface GameRules {
  drawMode: DrawMode;
  drawCount: number;
  zeroRotate: boolean;
  sevenSwap: boolean;
  stacking: boolean;
}

export const DEFAULT_RULES: GameRules = {
  drawMode: 'count',
  drawCount: 1,
  zeroRotate: false,
  sevenSwap: false,
  stacking: false,
};

export function sanitizeRules(input: unknown): GameRules {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const drawMode: DrawMode = raw.drawMode === 'untilPlayable' ? 'untilPlayable' : 'count';
  const rawCount = typeof raw.drawCount === 'number' && Number.isFinite(raw.drawCount)
    ? Math.round(raw.drawCount)
    : DEFAULT_RULES.drawCount;
  const drawCount = Math.min(5, Math.max(1, rawCount));

  return {
    drawMode,
    drawCount,
    zeroRotate: Boolean(raw.zeroRotate),
    sevenSwap: Boolean(raw.sevenSwap),
    stacking: Boolean(raw.stacking),
  };
}

export function describeRules(r: GameRules): string[] {
  const labels: string[] = [];
  if (r.drawMode === 'untilPlayable') {
    labels.push('Draw until playable');
  } else {
    labels.push(`Draw ${r.drawCount}`);
  }
  if (r.zeroRotate) labels.push('0: rotate hands');
  if (r.sevenSwap) labels.push('7: swap hands');
  if (r.stacking) labels.push('Stack +2/+4');
  return labels;
}
