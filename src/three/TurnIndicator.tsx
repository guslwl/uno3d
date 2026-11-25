import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import type { Color } from '../game/types';
import { useGameStore } from '../state/store';
import { seatPosition } from './layout';

const COLOR_HEX: Record<Color, string> = {
  red: '#e63946',
  yellow: '#f4b400',
  green: '#2a9d8f',
  blue: '#277da1',
};

export function TurnIndicator() {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);

  const seatRingRef = useRef<THREE.Mesh>(null);
  const dirRingRef = useRef<THREE.Group>(null);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();

    if (dirRingRef.current && view) {
      dirRingRef.current.rotation.y -= view.direction * dt * 0.65;
    }

    if (seatRingRef.current && view && myId) {
      const isMyTurn = view.phase === 'playing' && view.turnPlayerId === myId;
      const pulse = isMyTurn ? 1 + Math.sin(t * 5.2) * 0.12 : 1 + Math.sin(t * 2.5) * 0.04;
      seatRingRef.current.scale.set(pulse, pulse, 1);
    }
  });

  if (!view || !myId) return null;

  const myIdx = view.players.findIndex((p) => p.id === myId);
  const turnIdx = view.players.findIndex((p) => p.id === view.turnPlayerId);
  const total = view.players.length;
  const relTurn =
    myIdx === -1 || turnIdx === -1 ? 0 : (turnIdx - myIdx + total) % total;

  const [sx, , sz] = seatPosition(relTurn, total, 2.45, 2.05);
  const ringColor = COLOR_HEX[view.currentColor];
  const arrowAngle = view.direction === 1 ? 0 : Math.PI;

  return (
    <group>
      {/* Active seat glow ring */}
      {view.phase === 'playing' && (
        <mesh
          ref={seatRingRef}
          position={[sx, 0.012, sz]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[0.38, 0.52, 24]} />
          <meshBasicMaterial color="#ffd166" transparent opacity={0.85} />
        </mesh>
      )}

      {/* Center direction & color ring */}
      <group ref={dirRingRef} position={[0, 0.008, -0.18]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.42, 1.5, 32]} />
          <meshBasicMaterial color={ringColor} transparent opacity={0.65} />
        </mesh>
        {[0, Math.PI].map((a, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(a) * 1.46, 0.01, Math.sin(a) * 1.46]}
            rotation={[Math.PI / 2, 0, a + arrowAngle]}
          >
            <coneGeometry args={[0.09, 0.22, 4]} />
            <meshBasicMaterial color={ringColor} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
