import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Color } from '../game/types';
import { useGameStore } from '../state/store';
import { triggerCameraShake } from './cardOriginRegistry';
import { DISCARD_PILE_POS } from './layout';

const COLOR_HEX: Record<Color, string> = {
  red: '#e63946',
  yellow: '#f4b400',
  green: '#2a9d8f',
  blue: '#277da1',
};

const MAX_RIPPLES = 6;

interface RippleSlot {
  active: boolean;
  age: number;
  duration: number;
  maxScale: number;
  color: THREE.Color;
}

const CONFETTI_COUNT = 90;
const CONFETTI_COLORS = ['#e63946', '#f4b400', '#2a9d8f', '#277da1', '#ffd166', '#ffffff'];

interface ConfettiParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
}

function WinnerConfetti() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const particles = useMemo<ConfettiParticle[]>(() => {
    const arr: ConfettiParticle[] = [];
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      arr.push({
        x: (Math.random() - 0.5) * 5.2,
        y: 2.2 + Math.random() * 3.4,
        z: (Math.random() - 0.5) * 4.4,
        vx: (Math.random() - 0.5) * 0.45,
        vy: -(0.9 + Math.random() * 1.1),
        vz: (Math.random() - 0.5) * 0.45,
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        rz: Math.random() * Math.PI * 2,
        vrx: (Math.random() - 0.5) * 6,
        vry: (Math.random() - 0.5) * 6,
      });
    }
    return arr;
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const c = new THREE.Color();
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      c.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]!);
      mesh.setColorAt(i, c);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, []);

  useFrame((_, rawDelta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(rawDelta, 0.05);

    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const p = particles[i]!;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;

      if (p.y < 0.05) {
        p.y = 3.6 + Math.random() * 1.8;
        p.x = (Math.random() - 0.5) * 5.2;
        p.z = (Math.random() - 0.5) * 4.4;
      }

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, CONFETTI_COUNT]}>
      <planeGeometry args={[0.11, 0.06]} />
      <meshStandardMaterial side={THREE.DoubleSide} roughness={0.5} />
    </instancedMesh>
  );
}

export function TableEffects() {
  const view = useGameStore((s) => s.view);
  const pendingEvents = useGameStore((s) => s.pendingEvents);

  const lastSeqRef = useRef(0);
  const meshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const matRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const ripplesRef = useRef<RippleSlot[]>(
    Array.from({ length: MAX_RIPPLES }, () => ({
      active: false,
      age: 0,
      duration: 0.5,
      maxScale: 1.2,
      color: new THREE.Color('#ffd166'),
    }))
  );
  const nextSlotRef = useRef(0);

  useEffect(() => {
    for (const item of pendingEvents) {
      if (item.seq <= lastSeqRef.current) continue;
      lastSeqRef.current = item.seq;

      const ev = item.event;
      if (ev.type === 'play') {
        const isBig =
          ev.card.value === 'wild4' ||
          ev.card.value === 'wild' ||
          ev.card.value === 'draw2' ||
          ev.card.value === 'skip' ||
          ev.card.value === 'reverse';

        const slot = ripplesRef.current[nextSlotRef.current]!;
        nextSlotRef.current = (nextSlotRef.current + 1) % MAX_RIPPLES;
        slot.active = true;
        slot.age = -0.28; // sync with card landing on discard pile
        slot.duration = isBig ? 0.58 : 0.45;
        slot.maxScale = isBig ? 2.1 : 1.5;

        const colorKey = ev.chosenColor ?? ev.card.color ?? view?.currentColor ?? 'yellow';
        slot.color.set(COLOR_HEX[colorKey]);

        if (ev.card.value === 'wild4') {
          triggerCameraShake(0.16);
        } else if (ev.card.value === 'draw2') {
          triggerCameraShake(0.1);
        }
      } else if (ev.type === 'stack') {
        triggerCameraShake(0.12);
      } else if (ev.type === 'caught' || ev.type === 'win') {
        triggerCameraShake(0.18);
      } else if (ev.type === 'uno') {
        triggerCameraShake(0.08);
      }
    }
  }, [pendingEvents, view?.currentColor]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const slot = ripplesRef.current[i]!;
      const mesh = meshRefs.current[i];
      const mat = matRefs.current[i];
      if (!mesh || !mat) continue;

      if (!slot.active) {
        mesh.visible = false;
        continue;
      }

      slot.age += dt;
      if (slot.age < 0) {
        mesh.visible = false;
        continue;
      }

      const t = slot.age / slot.duration;
      if (t >= 1) {
        slot.active = false;
        mesh.visible = false;
        continue;
      }

      mesh.visible = true;
      const eased = 1 - Math.pow(1 - t, 3);
      const scale = 0.65 + eased * slot.maxScale;
      mesh.scale.set(scale, scale, 1);
      mat.color.copy(slot.color);
      mat.opacity = (1 - t) * 0.72;
    }
  });

  return (
    <group>
      {ripplesRef.current.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            meshRefs.current[i] = el;
          }}
          position={[DISCARD_PILE_POS[0], 0.014 + i * 0.0005, DISCARD_PILE_POS[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[0.32, 0.4, 28]} />
          <meshBasicMaterial
            ref={(el) => {
              matRefs.current[i] = el;
            }}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      ))}

      {view?.phase === 'finished' && <WinnerConfetti />}
    </group>
  );
}
