import type { Value } from '../game/types';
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

export function computeAdaptiveDrawDelay(index: number, totalCount: number): number {
  if (index <= 0) return 0;
  if (totalCount <= 2) return index * 0.38;
  if (totalCount <= 5) return index * 0.18;
  return index * Math.max(0.065, 1.35 / totalCount);
}

export interface CardFlightResult {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
}

export interface CardFlightOptions {
  arcHeight?: number;
  landScalePop?: number;
  spinZ?: number;
  slam?: boolean;
}

export interface CardFlightProfile {
  duration: number;
  arc: number;
  landPop: number;
  spinZ: number;
  slam: boolean;
}

export function getCardFlightProfile(value: Value): CardFlightProfile {
  switch (value) {
    case 'wild10':
      return { duration: 0.54, arc: 1.65, landPop: 0.3, spinZ: Math.PI * 2, slam: true };
    case 'wild6':
      return { duration: 0.5, arc: 1.48, landPop: 0.26, spinZ: 0, slam: true };
    case 'wildReverse4':
      return { duration: 0.48, arc: 1.38, landPop: 0.24, spinZ: Math.PI * 2, slam: true };
    case 'draw5':
    case 'draw4':
    case 'wild4':
      return { duration: 0.46, arc: 1.32, landPop: 0.22, spinZ: 0, slam: true };
    case 'flip':
      return { duration: 0.44, arc: 1.18, landPop: 0.18, spinZ: Math.PI * 2, slam: false };
    case 'discardAll':
    case 'skipAll':
    case 'wildDoubleSkip':
    case 'wildColorRoulette':
    case 'wildDrawColor':
    case 'wildTargetDraw2':
    case 'wildSwap':
      return { duration: 0.42, arc: 1.12, landPop: 0.18, spinZ: 0, slam: false };
    case 'reverse':
    case 'wildReverse':
      return { duration: 0.4, arc: 0.96, landPop: 0.15, spinZ: Math.PI * 2, slam: false };
    case 'skip':
    case 'wildSkip':
    case 'draw2':
    case 'wild2':
    case 'draw1':
    case 'wild':
      return { duration: 0.38, arc: 0.9, landPop: 0.14, spinZ: 0, slam: false };
    default:
      return { duration: 0.36, arc: 0.78, landPop: 0.1, spinZ: 0, slam: false };
  }
}

function lerp(a: number, b: number, t: number): number {
  if (t <= 0) return a;
  if (t >= 1) return b;
  return a + (b - a) * t;
}

function slamProgress(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  if (t < 0.35) {
    // Rise quickly toward the apex
    const u = t / 0.35;
    return 0.68 * easeOutCubic(u);
  }
  if (t < 0.55) {
    // Brief hang at the apex before slamming
    const u = (t - 0.35) / 0.2;
    return 0.68 + 0.06 * u;
  }
  // Accelerated slam down to 1.0
  const u = (t - 0.55) / 0.45;
  return 0.74 + 0.26 * (u * u);
}

export function evaluateCardFlight(
  from: CardTransform,
  to: CardTransform,
  rawT: number,
  opts: CardFlightOptions = {}
): CardFlightResult {
  const t = Math.max(0, Math.min(1, rawT));
  const p = opts.slam ? slamProgress(t) : easeOutCubic(t);
  const arcHeight = opts.arcHeight ?? 0.72;
  const landScalePop = opts.landScalePop ?? 0;
  const spinZ = opts.spinZ ?? 0;

  const arcLift = opts.slam
    ? Math.sin(Math.pow(t, 0.85) * Math.PI) * arcHeight
    : Math.sin(t * Math.PI) * arcHeight;

  const position: [number, number, number] = [
    lerp(from.position[0], to.position[0], p),
    lerp(from.position[1], to.position[1], p) + arcLift,
    lerp(from.position[2], to.position[2], p),
  ];

  const rotation: [number, number, number] = [
    lerp(from.rotation[0], to.rotation[0], p),
    lerp(from.rotation[1], to.rotation[1], p),
    lerp(from.rotation[2], to.rotation[2], p) + spinZ * p,
  ];

  let scale = 1;
  if (landScalePop > 0 && t > 0.78) {
    const popT = (t - 0.78) / 0.22;
    scale = 1 + Math.sin(popT * Math.PI) * landScalePop;
  }

  return { position, rotation, scale };
}

export interface FlipSpinResult {
  extraRotY: number;
  extraY: number;
  extraRotZ: number;
  scale: number;
  isPastMidpoint: boolean;
}

export function evaluateFlipSpin(rawT: number): FlipSpinResult {
  const t = Math.max(0, Math.min(1, rawT));
  const isPastMidpoint = t >= 0.5;
  const extraRotY = isPastMidpoint
    ? lerp(-Math.PI / 2, 0, (t - 0.5) * 2)
    : lerp(0, Math.PI / 2, t * 2);
  const extraY = Math.sin(t * Math.PI);
  const extraRotZ = Math.sin(t * Math.PI * 2) * 0.14;
  const scale = isPastMidpoint ? 1 + Math.sin(((t - 0.5) / 0.5) * Math.PI) * 0.14 : 1;
  return { extraRotY, extraY, extraRotZ, scale, isPastMidpoint };
}
