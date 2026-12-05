import { ALL_COLORS } from '../game/colors';
import type { Card } from '../game/types';

export interface CardTransform {
  position: [number, number, number];
  rotation: [number, number, number];
}

export const DRAW_PILE_POS: [number, number, number] = [-0.72, 0.04, -0.18];
export const DISCARD_PILE_POS: [number, number, number] = [0.68, 0.02, -0.18];
export const LOCAL_HAND_CENTER: [number, number, number] = [0, 0.96, 2.48];

export const DRAW_PILE_TRANSFORM: CardTransform = {
  position: DRAW_PILE_POS,
  rotation: [-Math.PI / 2, 0, 0.06],
};

/**
 * Face-down transform on top of the draw pile (back face pointing +Y up)
 * so cards drawn into the player's hand physically flip over mid-air.
 */
export const DRAW_PILE_FACE_DOWN_TRANSFORM: CardTransform = {
  position: [DRAW_PILE_POS[0], DRAW_PILE_POS[1] + 0.08, DRAW_PILE_POS[2]],
  rotation: [Math.PI / 2, 0, 0.06],
};

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seatAngle(relIndex: number, totalPlayers: number): number {
  return Math.PI / 2 + (relIndex / Math.max(1, totalPlayers)) * Math.PI * 2;
}

export function seatPosition(
  relIndex: number,
  totalPlayers: number,
  rx = 2.55,
  rz = 2.1
): [number, number, number] {
  const a = seatAngle(relIndex, totalPlayers);
  return [Math.cos(a) * rx, 0, Math.sin(a) * rz];
}

export function seatCardSpawn(relIndex: number, totalPlayers: number): CardTransform {
  const [x, , z] = seatPosition(relIndex, totalPlayers, 2.35, 1.95);
  const a = seatAngle(relIndex, totalPlayers);
  return {
    position: [x, 0.58, z],
    rotation: [-Math.PI / 2, 0, -a + Math.PI / 2],
  };
}

export function sortHand(hand: readonly Card[]): Card[] {
  const colorOrder = [...ALL_COLORS, null];
  const valueOrder = (card: Card) => Number.isNaN(Number(card.value)) ? 10 : Number(card.value);
  return [...hand].sort(
    (a, b) => colorOrder.indexOf(a.color) - colorOrder.indexOf(b.color) ||
      valueOrder(a) - valueOrder(b)
  );
}

export function handLayout(hand: readonly Card[], hoveredIndex: number | null = null): CardTransform[] {
  const count = hand.length;
  if (count <= 0) return [];
  const groupGap = 0.16 * Math.min(1, Math.max(0, (20 - count) / 8));
  const positions = [0];
  let groupsCrossed = 0;
  for (let i = 1; i < count; i++) {
    if (hand[i]!.color !== hand[i - 1]!.color) groupsCrossed++;
    positions.push(groupsCrossed * groupGap);
  }
  const gapWidth = groupsCrossed * groupGap;
  const step = Math.min(0.46, (3.6 - gapWidth) / count);
  const halfWidth = ((count - 1) * step + gapWidth) / 2;
  const partAmount = Math.min(0.24, step * 0.55);
  const transforms: CardTransform[] = [];

  for (let i = 0; i < count; i++) {
    const offset = i * step + positions[i]! - halfWidth;
    const norm = halfWidth > 0 ? offset / halfWidth : 0;
    let partShift = 0;
    if (hoveredIndex !== null && i !== hoveredIndex) {
      const dist = Math.abs(i - hoveredIndex);
      const dir = i < hoveredIndex ? -1 : 1;
      partShift = dir * partAmount * (1 / (1 + (dist - 1) * 0.65));
    }

    const x = offset + partShift;
    const y = LOCAL_HAND_CENTER[1] - Math.abs(norm) * 0.14;
    const z = LOCAL_HAND_CENTER[2] + i * 0.008 + Math.abs(norm) * 0.04;
    const rotX = -0.66;
    const rotZ = -norm * 0.16;
    transforms.push({
      position: [x, y, z],
      rotation: [rotX, 0, rotZ],
    });
  }

  return transforms;
}

export function opponentHandCenter(relIndex: number, totalPlayers: number): [number, number, number] {
  const [x, , z] = seatPosition(relIndex, totalPlayers, 2.42, 2.02);
  return [x, 0.58, z];
}

export function opponentHandLayout(
  relIndex: number,
  totalPlayers: number,
  count: number
): CardTransform[] {
  if (count <= 0) return [];
  const [cx, cy, cz] = opponentHandCenter(relIndex, totalPlayers);
  const angle = seatAngle(relIndex, totalPlayers);
  // Tangent vector along table perimeter
  const tx = -Math.sin(angle);
  const tz = Math.cos(angle);

  const step = Math.min(0.14, 1.25 / Math.max(1, count));
  const mid = (count - 1) / 2;
  const transforms: CardTransform[] = [];

  for (let i = 0; i < count; i++) {
    const offset = i - mid;
    const x = cx + tx * offset * step;
    const z = cz + tz * offset * step;
    const y = cy + i * 0.003;
    const yaw = -angle + Math.PI / 2;
    transforms.push({
      position: [x, y, z],
      rotation: [-0.45, yaw, 0],
    });
  }

  return transforms;
}

export function discardCardTransform(cardId: string, stackIndex: number): CardTransform {
  const h = hashString(cardId);
  const rx = ((h & 0xff) / 255 - 0.5) * 0.12;
  const rz = (((h >> 8) & 0xff) / 255 - 0.5) * 0.12;
  const rotZ = (((h >> 16) & 0xff) / 255 - 0.5) * 0.52;

  return {
    position: [DISCARD_PILE_POS[0] + rx, 0.015 + stackIndex * 0.007, DISCARD_PILE_POS[2] + rz],
    rotation: [-Math.PI / 2, 0, rotZ],
  };
}
