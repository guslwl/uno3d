import type { CardTransform } from './layout';

const originMap = new Map<string, CardTransform>();
let shakeImpulse = 0;
let punchImpulse = 0;

export function recordCardOrigin(cardId: string, transform: CardTransform): void {
  originMap.set(cardId, {
    position: [...transform.position],
    rotation: [...transform.rotation],
  });
}

export function consumeCardOrigin(cardId: string): CardTransform | undefined {
  const found = originMap.get(cardId);
  if (found) {
    originMap.delete(cardId);
  }
  return found;
}

export function clearCardOrigins(): void {
  originMap.clear();
}

export function triggerCameraShake(intensity: number): void {
  shakeImpulse = Math.min(0.45, Math.max(shakeImpulse, intensity));
}

export function consumeCameraShake(): number {
  const val = shakeImpulse;
  shakeImpulse = 0;
  return val;
}

export function triggerCameraPunch(degrees: number): void {
  punchImpulse = Math.min(7, Math.max(punchImpulse, degrees));
}

export function consumeCameraPunch(): number {
  const val = punchImpulse;
  punchImpulse = 0;
  return val;
}
