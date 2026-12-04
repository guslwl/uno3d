import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Card, DeckId, Side } from '../game/types';
import type { Theme } from '../themes/types';
import { evaluateCardFlight, evaluateFlipSpin } from './animMath';
import { recordCardOrigin } from './cardOriginRegistry';
import { getCardBackTexture, getCardFrontTexture } from './cardTextures';
import type { CardTransform } from './layout';

export const CARD_WIDTH = 0.63;
export const CARD_HEIGHT = 0.88;

export type HoverStyle = 'none' | 'subtle' | 'playable';

interface Card3DProps {
  card: Card | null;
  target: CardTransform;
  spawnFrom?: CardTransform;
  spawnDelay?: number;
  flightDuration?: number;
  flightArc?: number;
  landPop?: number;
  flightSpinZ?: number;
  flightSlam?: boolean;
  theme: Theme;
  side?: Side;
  deckId?: DeckId;
  flipTrigger?: number;
  flipDelay?: number;
  flipArc?: number;
  onClick?: () => void;
  hoverable?: boolean;
  hoverStyle?: HoverStyle;
  highlight?: boolean;
  dimmed?: boolean;
  onHoverChange?: (hovered: boolean) => void;
}

const sharedPlaneGeo = new THREE.PlaneGeometry(CARD_WIDTH, CARD_HEIGHT);

export function Card3D({
  card,
  target,
  spawnFrom,
  spawnDelay = 0,
  flightDuration = 0.42,
  flightArc = 0.72,
  landPop = 0,
  flightSpinZ = 0,
  flightSlam = false,
  theme,
  side = 'light',
  deckId = 'classic',
  flipTrigger = 0,
  flipDelay = 0,
  flipArc = 0.38,
  onClick,
  hoverable = false,
  hoverStyle,
  highlight = false,
  dimmed = false,
  onHoverChange,
}: Card3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const frontMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const backMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const [hovered, setHovered] = useState(false);

  const effectiveHoverStyle: HoverStyle = hoverStyle ?? (hoverable ? 'playable' : 'none');

  const frontTex = useMemo(
    () => (card ? getCardFrontTexture(card, side) : getCardBackTexture(theme, deckId, side)),
    [card, theme, deckId, side]
  );
  const backTex = useMemo(() => getCardBackTexture(theme, deckId, side), [theme, deckId, side]);

  const flipAnimRef = useRef({
    active: false,
    elapsed: 0,
    delay: flipDelay,
    duration: 0.52,
    arc: flipArc,
    swapped: false,
    pendingFrontTex: frontTex,
    pendingBackTex: backTex,
  });
  const lastFlipTriggerRef = useRef(flipTrigger);

  const flightRef = useRef({
    active: Boolean(spawnFrom),
    elapsed: 0,
    from: spawnFrom ?? target,
    delay: spawnDelay,
    duration: flightDuration,
    arc: flightArc,
    landPop,
    spinZ: flightSpinZ,
    slam: flightSlam,
  });

  useEffect(() => {
    const g = groupRef.current;
    if (!g) return;
    const f = flightRef.current;
    g.position.set(...f.from.position);
    g.rotation.set(...f.from.rotation);
    g.scale.setScalar(1);
    g.visible = !f.active || f.delay <= 0;

    if (frontMatRef.current) {
      frontMatRef.current.map = frontTex;
      frontMatRef.current.needsUpdate = true;
    }
    if (backMatRef.current) {
      backMatRef.current.map = backTex;
      backMatRef.current.needsUpdate = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (flipTrigger !== lastFlipTriggerRef.current) {
      lastFlipTriggerRef.current = flipTrigger;
      const fa = flipAnimRef.current;
      fa.active = true;
      fa.elapsed = 0;
      fa.delay = flipDelay;
      fa.arc = flipArc;
      fa.swapped = false;
      fa.pendingFrontTex = frontTex;
      fa.pendingBackTex = backTex;
    } else if (!flipAnimRef.current.active) {
      if (frontMatRef.current && frontMatRef.current.map !== frontTex) {
        frontMatRef.current.map = frontTex;
        frontMatRef.current.needsUpdate = true;
      }
      if (backMatRef.current && backMatRef.current.map !== backTex) {
        backMatRef.current.map = backTex;
        backMatRef.current.needsUpdate = true;
      }
    } else {
      flipAnimRef.current.pendingFrontTex = frontTex;
      flipAnimRef.current.pendingBackTex = backTex;
    }
  }, [flipTrigger, flipDelay, flipArc, frontTex, backTex]);

  useEffect(() => {
    if (effectiveHoverStyle === 'none' && hovered) {
      setHovered(false);
    }
  }, [effectiveHoverStyle, hovered]);

  useEffect(() => {
    if (hovered && hoverable) {
      document.body.style.cursor = 'pointer';
      return () => {
        document.body.style.cursor = 'auto';
      };
    }
    return undefined;
  }, [hovered, hoverable]);

  const onHoverChangeRef = useRef(onHoverChange);
  onHoverChangeRef.current = onHoverChange;

  useEffect(() => {
    return () => {
      onHoverChangeRef.current?.(false);
    };
  }, []);

  useFrame((_, rawDelta) => {
    const g = groupRef.current;
    if (!g) return;
    const dt = Math.min(rawDelta, 0.05);
    const flight = flightRef.current;

    if (flight.active) {
      flight.elapsed += dt;
      if (flight.elapsed < flight.delay) {
        g.visible = false;
        return;
      }
      g.visible = true;
      const t = Math.min(
        1,
        (flight.elapsed - flight.delay) / Math.max(0.05, flight.duration)
      );
      const res = evaluateCardFlight(flight.from, target, t, {
        arcHeight: flight.arc,
        landScalePop: flight.landPop,
        spinZ: flight.spinZ,
        slam: flight.slam,
      });
      g.position.set(...res.position);
      g.rotation.set(...res.rotation);
      g.scale.setScalar(res.scale);
      if (t >= 1) {
        flight.active = false;
      }
      return;
    }

    let extraY = 0;
    let extraRotY = 0;
    let extraRotZ = 0;
    let flipScale = 1;
    let flippingNow = false;
    const fa = flipAnimRef.current;
    if (fa.active) {
      fa.elapsed += dt;
      if (fa.elapsed >= fa.delay) {
        flippingNow = true;
        const t = Math.min(1, (fa.elapsed - fa.delay) / fa.duration);
        const flipRes = evaluateFlipSpin(t);
        if (flipRes.isPastMidpoint && !fa.swapped) {
          fa.swapped = true;
          if (frontMatRef.current) {
            frontMatRef.current.map = fa.pendingFrontTex;
            frontMatRef.current.needsUpdate = true;
          }
          if (backMatRef.current) {
            backMatRef.current.map = fa.pendingBackTex;
            backMatRef.current.needsUpdate = true;
          }
        }
        extraRotY = flipRes.extraRotY;
        extraY = flipRes.extraY * fa.arc;
        extraRotZ = flipRes.extraRotZ;
        flipScale = flipRes.scale;
        if (t >= 1) {
          fa.active = false;
        }
      }
    }

    g.visible = true;
    const lambda = 14;
    const isPlayableHover = hovered && effectiveHoverStyle === 'playable';
    const isSubtleHover = hovered && effectiveHoverStyle === 'subtle';

    const liftY = isPlayableHover ? 0.26 : isSubtleHover ? 0.1 : 0;
    const liftZ = isPlayableHover ? 0.16 : isSubtleHover ? 0.05 : 0;
    const targetScale = (isPlayableHover ? 1.12 : isSubtleHover ? 1.04 : 1) * flipScale;

    const tx = target.position[0];
    const ty = target.position[1] + liftY + extraY;
    const tz = target.position[2] + liftZ;

    const rx = isPlayableHover ? -0.46 : target.rotation[0];
    const ry = target.rotation[1] + extraRotY;
    const rz = (isPlayableHover ? 0 : target.rotation[2]) + extraRotZ;

    g.position.x = THREE.MathUtils.damp(g.position.x, tx, lambda, dt);
    g.position.y = flippingNow ? ty : THREE.MathUtils.damp(g.position.y, ty, lambda, dt);
    g.position.z = THREE.MathUtils.damp(g.position.z, tz, lambda, dt);

    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, rx, lambda, dt);
    g.rotation.y = flippingNow ? ry : THREE.MathUtils.damp(g.rotation.y, ry, lambda, dt);
    g.rotation.z = flippingNow ? rz : THREE.MathUtils.damp(g.rotation.z, rz, lambda, dt);

    const nextScale = flippingNow
      ? targetScale
      : THREE.MathUtils.damp(g.scale.x, targetScale, 16, dt);
    g.scale.setScalar(nextScale);
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!onClick || flightRef.current.active) return;
    e.stopPropagation();
    const g = groupRef.current;
    if (g && card) {
      recordCardOrigin(card.id, {
        position: [g.position.x, g.position.y, g.position.z],
        rotation: [g.rotation.x, g.rotation.y, g.rotation.z],
      });
    }
    onClick();
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (effectiveHoverStyle === 'none' || flightRef.current.active) return;
    e.stopPropagation();
    setHovered(true);
    onHoverChangeRef.current?.(true);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    if (effectiveHoverStyle === 'none' || flightRef.current.active) return;
    e.stopPropagation();
    setHovered(false);
    onHoverChangeRef.current?.(false);
  };

  const tintColor = dimmed ? '#9ca3af' : '#ffffff';
  const emissiveColor = highlight ? '#ffd166' : '#000000';
  const emissiveIntensity = highlight ? (hovered ? 0.42 : 0.22) : 0;

  return (
    <group
      ref={groupRef}
      onClick={handleClick}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      {/* Front face */}
      <mesh geometry={sharedPlaneGeo} position={[0, 0, 0.002]} castShadow>
        <meshStandardMaterial
          ref={frontMatRef}
          transparent
          alphaTest={0.5}
          roughness={0.45}
          metalness={0.04}
          color={tintColor}
          emissive={emissiveColor}
          emissiveIntensity={emissiveIntensity}
        />
      </mesh>
      {/* Back face */}
      <mesh
        geometry={sharedPlaneGeo}
        position={[0, 0, -0.002]}
        rotation={[0, Math.PI, 0]}
        castShadow
      >
        <meshStandardMaterial
          ref={backMatRef}
          transparent
          alphaTest={0.5}
          roughness={0.5}
          metalness={0.04}
          color={tintColor}
        />
      </mesh>
    </group>
  );
}
