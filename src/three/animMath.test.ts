import { describe, expect, it } from 'vitest';
import {
  DRAW_FLIGHT_DURATION,
  computeAdaptiveDrawDelay,
  computeSequentialDrawDelay,
  computeStaggerDelay,
  easeOutBack,
  easeOutCubic,
  evaluateCardFlight,
  evaluateFlipSpin,
  getCardFlightProfile,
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

  it('computeAdaptiveDrawDelay accelerates large multi-card draw storms', () => {
    expect(computeAdaptiveDrawDelay(0, 10)).toBe(0);
    expect(computeAdaptiveDrawDelay(1, 2)).toBeCloseTo(0.38, 6);
    expect(computeAdaptiveDrawDelay(2, 4)).toBeCloseTo(0.36, 6);
    expect(computeAdaptiveDrawDelay(9, 10)).toBeCloseTo(1.215, 6);
    // Very large draws stay snappy with minimum 65ms cadence
    expect(computeAdaptiveDrawDelay(1, 30)).toBeCloseTo(0.065, 6);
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

  it('evaluateCardFlight supports slam curves and spinZ', () => {
    const from: CardTransform = { position: [0, 1, 2], rotation: [-0.66, 0, 0] };
    const to: CardTransform = { position: [0.68, 0.02, -0.18], rotation: [-Math.PI / 2, 0, 0.1] };

    const start = evaluateCardFlight(from, to, 0, {
      arcHeight: 1.6,
      landScalePop: 0.3,
      spinZ: Math.PI * 2,
      slam: true,
    });
    expect(start.position).toEqual(from.position);
    expect(start.rotation[2]).toBeCloseTo(0, 6);

    const end = evaluateCardFlight(from, to, 1, {
      arcHeight: 1.6,
      landScalePop: 0.3,
      spinZ: Math.PI * 2,
      slam: true,
    });
    expect(end.position[0]).toBeCloseTo(to.position[0], 6);
    expect(end.position[1]).toBeCloseTo(to.position[1], 6);
    expect(end.position[2]).toBeCloseTo(to.position[2], 6);
    expect(end.rotation[2]).toBeCloseTo(to.rotation[2] + Math.PI * 2, 6);
    expect(end.scale).toBeCloseTo(1, 6);
  });

  it('getCardFlightProfile assigns escalated arcs & slams to high-impact cards', () => {
    const num = getCardFlightProfile('5');
    const flip = getCardFlightProfile('flip');
    const w10 = getCardFlightProfile('wild10');

    expect(num.slam).toBe(false);
    expect(flip.spinZ).toBeCloseTo(Math.PI * 2, 5);
    expect(w10.slam).toBe(true);
    expect(w10.arc).toBeGreaterThan(num.arc);
    expect(w10.landPop).toBeGreaterThan(num.landPop);
  });

  it('evaluateFlipSpin swaps at midpoint and settles back to upright', () => {
    const start = evaluateFlipSpin(0);
    expect(start.isPastMidpoint).toBe(false);
    expect(start.extraRotY).toBeCloseTo(0, 6);
    expect(start.extraY).toBeCloseTo(0, 6);

    const justBefore = evaluateFlipSpin(0.49);
    expect(justBefore.isPastMidpoint).toBe(false);
    expect(justBefore.extraRotY).toBeGreaterThan(1.4);

    const atMid = evaluateFlipSpin(0.5);
    expect(atMid.isPastMidpoint).toBe(true);
    expect(atMid.extraY).toBeCloseTo(1, 6);

    const late = evaluateFlipSpin(0.75);
    expect(late.scale).toBeGreaterThan(1);

    const end = evaluateFlipSpin(1);
    expect(end.isPastMidpoint).toBe(true);
    expect(end.extraRotY).toBeCloseTo(0, 6);
    expect(end.extraY).toBeCloseTo(0, 6);
    expect(end.scale).toBeCloseTo(1, 6);
  });
});
