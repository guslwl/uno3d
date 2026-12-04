import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { COLOR_META } from '../game/colors';
import { useGameStore } from '../state/store';
import { seatPosition } from './layout';

export function TurnIndicator() {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const pendingEvents = useGameStore((s) => s.pendingEvents);

  const seatRingRef = useRef<THREE.Mesh>(null);
  const dirRingRef = useRef<THREE.Group>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const arrowMat0Ref = useRef<THREE.MeshBasicMaterial>(null);
  const arrowMat1Ref = useRef<THREE.MeshBasicMaterial>(null);

  const spinSurgeRef = useRef(0);
  const lastSeqRef = useRef(0);
  const seatInitRef = useRef(false);
  const currentColorRef = useRef(new THREE.Color(COLOR_META.red.hex));
  const targetColorObj = useMemo(() => new THREE.Color(COLOR_META.red.hex), []);

  useEffect(() => {
    for (const item of pendingEvents) {
      if (item.seq <= lastSeqRef.current) continue;
      lastSeqRef.current = item.seq;
      if (item.event.type === 'reverse' || item.event.type === 'flip') {
        spinSurgeRef.current = 4.5;
      }
    }
  }, [pendingEvents]);

  const myIdx = view ? view.players.findIndex((p) => p.id === myId) : -1;
  const turnIdx = view ? view.players.findIndex((p) => p.id === view.turnPlayerId) : -1;
  const total = view?.players.length ?? 1;
  const relTurn = myIdx === -1 || turnIdx === -1 ? 0 : (turnIdx - myIdx + total) % total;
  const [sx, , sz] = seatPosition(relTurn, total, 2.45, 2.05);

  useEffect(() => {
    if (view && !seatInitRef.current && seatRingRef.current) {
      seatRingRef.current.position.set(sx, 0.012, sz);
      currentColorRef.current.set(COLOR_META[view.currentColor].hex);
      seatInitRef.current = true;
    }
  }, [view, sx, sz]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();

    if (!view) return;

    if (view.rules.deckId === 'allWild') {
      targetColorObj.setHSL((t * 0.22) % 1, 0.82, 0.56);
    } else {
      targetColorObj.set(COLOR_META[view.currentColor].hex);
    }
    currentColorRef.current.lerp(targetColorObj, 1 - Math.exp(-9 * dt));
    if (ringMatRef.current) ringMatRef.current.color.copy(currentColorRef.current);
    if (arrowMat0Ref.current) arrowMat0Ref.current.color.copy(currentColorRef.current);
    if (arrowMat1Ref.current) arrowMat1Ref.current.color.copy(currentColorRef.current);

    if (dirRingRef.current) {
      spinSurgeRef.current = THREE.MathUtils.damp(spinSurgeRef.current, 0, 5.5, dt);
      const speed = 0.65 + spinSurgeRef.current;
      dirRingRef.current.rotation.y -= view.direction * dt * speed;
    }

    if (seatRingRef.current && myId) {
      seatRingRef.current.position.x = THREE.MathUtils.damp(
        seatRingRef.current.position.x,
        sx,
        10,
        dt
      );
      seatRingRef.current.position.z = THREE.MathUtils.damp(
        seatRingRef.current.position.z,
        sz,
        10,
        dt
      );
      const isMyTurn = view.phase === 'playing' && view.turnPlayerId === myId;
      const pulse = isMyTurn ? 1 + Math.sin(t * 5.2) * 0.12 : 1 + Math.sin(t * 2.5) * 0.04;
      seatRingRef.current.scale.set(pulse, pulse, 1);
    }
  });

  if (!view || !myId) return null;

  const arrowAngle = view.direction === 1 ? 0 : Math.PI;
  const initColor = COLOR_META[view.currentColor].hex;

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
          <meshBasicMaterial ref={ringMatRef} color={initColor} transparent opacity={0.65} />
        </mesh>
        {[0, Math.PI].map((a, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(a) * 1.46, 0.01, Math.sin(a) * 1.46]}
            rotation={[Math.PI / 2, 0, a + arrowAngle]}
          >
            <coneGeometry args={[0.09, 0.22, 4]} />
            <meshBasicMaterial
              ref={idx === 0 ? arrowMat0Ref : arrowMat1Ref}
              color={initColor}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
