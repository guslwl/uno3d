import { describe, expect, it } from 'vitest';
import {
  DRAW_FLIGHT_DURATION,
  computeSequentialDrawDelay,
  computeStaggerDelay,
  easeOutBack,
  easeOutCubic,
  evaluateCardFlight,
} from './animMath';
import type { CardTransform } from './layout';

describe('animMath', () => {
  it('easeOutCubic satisfies boundary conditions and is monotonic', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(-0.5)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(1.5)).toBe(1);

    let prev = 0;
    for (let t = 0.1; t <= 1; t += 0.1) {
      const val = easeOutCubic(t);
      expect(val).toBeGreaterThan(prev);
      prev = val;
    }
  });

  it('easeOutBack overshoots before settling to 1', () => {
    expect(easeOutBack(0)).toBeCloseTo(0, 6);
    expect(easeOutBack(1)).toBeCloseTo(1, 6);
    expect(easeOutBack(0.6)).toBeGreaterThan(1);
  });

  it('computeStaggerDelay respects baseStepSec and clamps total span to maxTotalSec', () => {
    expect(computeStaggerDelay(0, 1)).toBe(0);
    expect(computeStaggerDelay(0, 5)).toBe(0);
    expect(computeStaggerDelay(2, 3, 0.075, 0.55)).toBeCloseTo(0.15, 6);

    // 15 cards -> max delay at index 14 is clamped to 0.55s
    expect(computeStaggerDelay(14, 15, 0.075, 0.55)).toBeCloseTo(0.55, 6);
    expect(computeStaggerDelay(7, 15, 0.075, 0.55)).toBeCloseTo(0.275, 6);
  });

  it('computeSequentialDrawDelay waits for the previous card flight to finish', () => {
    expect(computeSequentialDrawDelay(0)).toBe(0);
    expect(computeSequentialDrawDelay(-1)).toBe(0);
    expect(computeSequentialDrawDelay(1)).toBeCloseTo(DRAW_FLIGHT_DURATION, 6);
    expect(computeSequentialDrawDelay(2)).toBeCloseTo(DRAW_FLIGHT_DURATION * 2, 6);
    expect(computeSequentialDrawDelay(3, 0.4)).toBeCloseTo(1.2, 6);
  });

  it('evaluateCardFlight interpolates endpoints and lifts Y in a parabolic arc', () => {
    const from: CardTransform = {
      position: [-1, 0, 0],
      rotation: [Math.PI / 2, 0, 0],
    };
    const to: CardTransform = {
      position: [1, 1, 2],
      rotation: [-0.66, 0, 0.2],
    };

    const start = evaluateCardFlight(from, to, 0, { arcHeight: 0.8, landScalePop: 0.1 });
    expect(start.position).toEqual([-1, 0, 0]);
    expect(start.rotation).toEqual([Math.PI / 2, 0, 0]);
    expect(start.scale).toBe(1);

    const mid = evaluateCardFlight(from, to, 0.5, { arcHeight: 0.8, landScalePop: 0.1 });
    const linearMidY = 0 + (1 - 0) * easeOutCubic(0.5);
    expect(mid.position[1]).toBeCloseTo(linearMidY + 0.8, 5);

    const landingPop = evaluateCardFlight(from, to, 0.89, { arcHeight: 0.8, landScalePop: 0.1 });
    expect(landingPop.scale).toBeGreaterThan(1);

    const end = evaluateCardFlight(from, to, 1, { arcHeight: 0.8, landScalePop: 0.1 });
    expect(end.position).toEqual([1, 1, 2]);
    expect(end.rotation).toEqual([-0.66, 0, 0.2]);
    expect(end.scale).toBeCloseTo(1, 6);
  });
});
