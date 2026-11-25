import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Card } from '../game/types';
import type { Theme } from '../themes/types';
import { getCardBackTexture, getCardFrontTexture } from './cardTextures';
import type { CardTransform } from './layout';

export const CARD_WIDTH = 0.63;
export const CARD_HEIGHT = 0.88;

interface Card3DProps {
  card: Card | null;
  target: CardTransform;
  spawnFrom?: CardTransform;
  theme: Theme;
  onClick?: () => void;
  hoverable?: boolean;
  highlight?: boolean;
  dimmed?: boolean;
}

const sharedPlaneGeo = new THREE.PlaneGeometry(CARD_WIDTH, CARD_HEIGHT);

export function Card3D({
  card,
  target,
  spawnFrom,
  theme,
  onClick,
  hoverable = false,
  highlight = false,
  dimmed = false,
}: Card3DProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const frontTex = useMemo(
    () => (card ? getCardFrontTexture(card) : getCardBackTexture(theme)),
    [card, theme]
  );
  const backTex = useMemo(() => getCardBackTexture(theme), [theme]);

  const initialTransform = useRef<CardTransform>(spawnFrom ?? target);

  useEffect(() => {
    const g = groupRef.current;
    if (!g) return;
    g.position.set(...initialTransform.current.position);
    g.rotation.set(...initialTransform.current.rotation);
  }, []);

  useEffect(() => {
    if (!hoverable && hovered) {
      setHovered(false);
    }
  }, [hoverable, hovered]);

  useEffect(() => {
    if (hovered && hoverable) {
      document.body.style.cursor = 'pointer';
      return () => {
        document.body.style.cursor = 'auto';
      };
    }
    return undefined;
  }, [hovered, hoverable]);

  useFrame((_, rawDelta) => {
    const g = groupRef.current;
    if (!g) return;
    const dt = Math.min(rawDelta, 0.05);
    const lambda = 12;

    const liftY = hoverable && hovered ? 0.2 : 0;
    const tx = target.position[0];
    const ty = target.position[1] + liftY;
    const tz = target.position[2];

    g.position.x = THREE.MathUtils.damp(g.position.x, tx, lambda, dt);
    g.position.y = THREE.MathUtils.damp(g.position.y, ty, lambda, dt);
    g.position.z = THREE.MathUtils.damp(g.position.z, tz, lambda, dt);

    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, target.rotation[0], lambda, dt);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, target.rotation[1], lambda, dt);
    g.rotation.z = THREE.MathUtils.damp(g.rotation.z, target.rotation[2], lambda, dt);
  });

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!onClick) return;
    e.stopPropagation();
    onClick();
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (!hoverable) return;
    e.stopPropagation();
    setHovered(true);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    if (!hoverable) return;
    e.stopPropagation();
    setHovered(false);
  };

  const tintColor = dimmed ? '#9ca3af' : '#ffffff';
  const emissiveColor = highlight ? '#ffd166' : '#000000';
  const emissiveIntensity = highlight ? (hovered ? 0.38 : 0.22) : 0;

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
          map={frontTex}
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
          map={backTex}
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
