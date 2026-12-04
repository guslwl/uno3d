import type { CardTransform } from './layout';

export const DRAW_FLIGHT_DURATION = 0.56;

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const c = Math.max(0, Math.min(1, t));
  const u = c - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
}

export function computeStaggerDelay(
  index: number,
  count: number,
  baseStepSec = 0.075,
  maxTotalSec = 0.55
): number {
  if (count <= 1 || index <= 0) return 0;
  const step = Math.min(baseStepSec, maxTotalSec / (count - 1));
  return index * step;
}

export function computeSequentialDrawDelay(
  index: number,
  durationSec = DRAW_FLIGHT_DURATION
): number {
  return index <= 0 ? 0 : index * durationSec;
}

export interface CardFlightResult {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}

export interface CardFlightOptions {
  arcHeight?: number;
  landScalePop?: number;
}

function lerp(a: number, b: number, t: number): number {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return a + (b - a) * t;
}

export function evaluateCardFlight(
  from: CardTransform,
  to: CardTransform,
  rawT: number,
  opts: CardFlightOptions = {}
): CardFlightResult {
  const t = Math.max(0, Math.min(1, rawT));
  const p = easeOutCubic(t);
  const arcHeight = opts.arcHeight ?? 0.72;
  const landScalePop = opts.landScalePop ?? 0;

  const arcLift = Math.sin(t * Math.PI) * arcHeight;

  const position: [number, number, number] = [
    lerp(from.position[0], to.position[0], p),
    lerp(from.position[1], to.position[1], p) + arcLift,
    lerp(from.position[2], to.position[2], p),
  ];

  const rotation: [number, number, number] = [
    lerp(from.rotation[0], to.rotation[0], p),
    lerp(from.rotation[1], to.rotation[1], p),
    lerp(from.rotation[2], to.rotation[2], p),
  ];

  let scale = 1;
  if (landScalePop > 0 && t > 0.78) {
    const popT = (t - 0.78) / 0.22;
    scale = 1 + Math.sin(popT * Math.PI) * landScalePop;
  }

  return { position, rotation, scale };
}
