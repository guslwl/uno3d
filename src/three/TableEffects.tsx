import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { COLOR_META, colorsForSide } from '../game/colors';
import type { Color, Side } from '../game/types';
import { useGameStore } from '../state/store';
import { triggerCameraPunch, triggerCameraShake } from './cardOriginRegistry';
import { DISCARD_PILE_POS, seatPosition } from './layout';

const MAX_SEAT_RINGS = 12;
const MAX_SPARKS = 140;
const MAX_PROJECTILES = 4;
const CONFETTI_COUNT = 90;
const CONFETTI_COLORS = ['#e63946', '#f4b400', '#2a9d8f', '#277da1', '#ffd166', '#ffffff'];

interface SeatRingSlot {
  active: boolean;
  age: number;
  duration: number;
  x: number;
  y: number;
  z: number;
  minScale: number;
  maxScale: number;
  mode: 'expand' | 'lockon';
  color: THREE.Color;
}

interface SparkParticle {
  active: boolean;
  age: number;
  duration: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  baseScale: number;
  color: THREE.Color;
}

interface ProjectileSlot {
  active: boolean;
  age: number;
  duration: number;
  from: [number, number, number];
  to: [number, number, number];
  arc: number;
  color: THREE.Color;
  impactHex: string;
  impactSparks: number;
  impactLockon: boolean;
}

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

interface RouletteWheelProps {
  active: boolean;
  side: Side;
  lockTimerRef: React.MutableRefObject<number>;
  lockColorRef: React.MutableRefObject<Color>;
}

function RouletteWheel({ active, side, lockTimerRef, lockColorRef }: RouletteWheelProps) {
  const groupRef = useRef<THREE.Group>(null);
  const wheelSpinRef = useRef<THREE.Group>(null);
  const scaleRef = useRef(0);
  const speedRef = useRef(3.2);
  const segMatRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  const colors = colorsForSide(side);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const g = groupRef.current;
    const spin = wheelSpinRef.current;
    if (!g || !spin) return;

    const locking = lockTimerRef.current > 0;
    if (locking) {
      lockTimerRef.current = Math.max(0, lockTimerRef.current - dt);
    }

    const visibleTarget = active || locking ? 1 : 0;
    scaleRef.current = THREE.MathUtils.damp(scaleRef.current, visibleTarget, 12, dt);

    if (scaleRef.current < 0.01) {
      g.visible = false;
      return;
    }

    g.visible = true;
    g.scale.setScalar(scaleRef.current);

    const targetSpeed = locking ? 14.0 : 3.4;
    speedRef.current = THREE.MathUtils.damp(speedRef.current, targetSpeed, 6, dt);
    spin.rotation.z -= speedRef.current * dt;

    for (let i = 0; i < 4; i++) {
      const mat = segMatRefs.current[i];
      const col = colors[i]!;
      if (!mat) continue;
      if (locking && lockColorRef.current === col) {
        mat.opacity = 1;
        mat.color.set('#ffffff').lerp(new THREE.Color(COLOR_META[col].hex), 0.35);
      } else {
        mat.opacity = locking ? 0.35 : 0.92;
        mat.color.set(COLOR_META[col].hex);
      }
    }
  });

  return (
    <group
      ref={groupRef}
      position={[DISCARD_PILE_POS[0], 0.34, DISCARD_PILE_POS[2]]}
      visible={false}
    >
      <group ref={wheelSpinRef} rotation={[-Math.PI / 2, 0, 0]}>
        {colors.map((c, idx) => {
          const thetaStart = (idx * Math.PI) / 2;
          return (
            <mesh key={c} rotation={[0, 0, thetaStart]}>
              <ringGeometry args={[0.36, 0.62, 16, 1, 0, Math.PI / 2 - 0.06]} />
              <meshBasicMaterial
                ref={(el) => {
                  segMatRefs.current[idx] = el;
                }}
                color={COLOR_META[c].hex}
                side={THREE.DoubleSide}
                transparent
                opacity={0.92}
              />
            </mesh>
          );
        })}
      </group>

      {/* Golden pointer cone above wheel */}
      <mesh position={[0, 0.14, 0.62]} rotation={[Math.PI * 0.72, 0, 0]}>
        <coneGeometry args={[0.09, 0.22, 6]} />
        <meshStandardMaterial
          color="#ffd166"
          emissive="#f59e0b"
          emissiveIntensity={0.5}
          roughness={0.3}
        />
      </mesh>
    </group>
  );
}

export function TableEffects() {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const pendingEvents = useGameStore((s) => s.pendingEvents);

  const lastSeqRef = useRef(0);
  const ringMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ringMatRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);
  const ringSlotsRef = useRef<SeatRingSlot[]>(
    Array.from({ length: MAX_SEAT_RINGS }, () => ({
      active: false,
      age: 0,
      duration: 0.5,
      x: DISCARD_PILE_POS[0],
      y: 0.02,
      z: DISCARD_PILE_POS[2],
      minScale: 0.65,
      maxScale: 2.0,
      mode: 'expand',
      color: new THREE.Color('#ffd166'),
    }))
  );
  const nextRingRef = useRef(0);

  const sparkMeshRef = useRef<THREE.InstancedMesh>(null);
  const sparkDummy = useMemo(() => new THREE.Object3D(), []);
  const sparkPoolRef = useRef<SparkParticle[]>(
    Array.from({ length: MAX_SPARKS }, () => ({
      active: false,
      age: 0,
      duration: 0.6,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 5.5,
      rx: 0,
      ry: 0,
      vrx: 0,
      vry: 0,
      baseScale: 1,
      color: new THREE.Color('#ffd166'),
    }))
  );
  const nextSparkRef = useRef(0);

  const projMeshRefs = useRef<(THREE.Mesh | null)[]>([]);
  const projMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const projPoolRef = useRef<ProjectileSlot[]>(
    Array.from({ length: MAX_PROJECTILES }, () => ({
      active: false,
      age: 0,
      duration: 0.38,
      from: [0, 0.2, 0],
      to: [0, 0.2, 0],
      arc: 0.9,
      color: new THREE.Color('#ffd166'),
      impactHex: '#ffd166',
      impactSparks: 16,
      impactLockon: false,
    }))
  );
  const nextProjRef = useRef(0);

  const rouletteLockTimerRef = useRef(0);
  const rouletteLockColorRef = useRef<Color>('red');

  useEffect(() => {
    const mesh = sparkMeshRef.current;
    if (!mesh) return;
    const c = new THREE.Color('#ffffff');
    for (let i = 0; i < MAX_SPARKS; i++) {
      mesh.setColorAt(i, c);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  }, []);

  const getSeatWorld = (playerId: string): [number, number, number] => {
    if (!view || !myId) return [0, 0.35, 0];
    const myIdx = view.players.findIndex((p) => p.id === myId);
    const targetIdx = view.players.findIndex((p) => p.id === playerId);
    const total = view.players.length;
    const rel = myIdx === -1 || targetIdx === -1 ? 0 : (targetIdx - myIdx + total) % total;
    const [sx, , sz] = seatPosition(rel, total, 2.35, 1.95);
    return [sx, 0.32, sz];
  };

  const spawnSeatRing = (opts: {
    x: number;
    y?: number;
    z: number;
    hex: string;
    duration?: number;
    minScale?: number;
    maxScale?: number;
    delaySec?: number;
    mode?: 'expand' | 'lockon';
  }) => {
    const slot = ringSlotsRef.current[nextRingRef.current]!;
    nextRingRef.current = (nextRingRef.current + 1) % MAX_SEAT_RINGS;
    slot.active = true;
    slot.age = -(opts.delaySec ?? 0);
    slot.duration = opts.duration ?? 0.5;
    slot.x = opts.x;
    slot.y = opts.y ?? 0.025;
    slot.z = opts.z;
    slot.minScale = opts.minScale ?? 0.65;
    slot.maxScale = opts.maxScale ?? 2.0;
    slot.mode = opts.mode ?? 'expand';
    slot.color.set(opts.hex);
  };

  const burstSparks = (
    origin: [number, number, number],
    count: number,
    hexColors: string[],
    speed: number,
    lift: number,
    delaySec = 0
  ) => {
    const mesh = sparkMeshRef.current;
    for (let i = 0; i < count; i++) {
      const idx = nextSparkRef.current;
      nextSparkRef.current = (idx + 1) % MAX_SPARKS;
      const p = sparkPoolRef.current[idx]!;
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const spd = speed * (0.55 + Math.random() * 0.75);
      p.active = true;
      p.age = -delaySec;
      p.duration = 0.48 + Math.random() * 0.34;
      p.x = origin[0] + (Math.random() - 0.5) * 0.14;
      p.y = origin[1] + Math.random() * 0.1;
      p.z = origin[2] + (Math.random() - 0.5) * 0.14;
      p.vx = Math.cos(angle) * spd;
      p.vy = lift * (0.65 + Math.random() * 0.7);
      p.vz = Math.sin(angle) * spd;
      p.gravity = 5.4;
      p.rx = Math.random() * Math.PI * 2;
      p.ry = Math.random() * Math.PI * 2;
      p.vrx = (Math.random() - 0.5) * 14;
      p.vry = (Math.random() - 0.5) * 14;
      p.baseScale = 0.7 + Math.random() * 0.75;
      p.color.set(hexColors[i % hexColors.length]!);
      if (mesh) {
        mesh.setColorAt(idx, p.color);
      }
    }
    if (mesh && mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  };

  const launchProjectile = (opts: {
    from: [number, number, number];
    to: [number, number, number];
    hex: string;
    duration?: number;
    arc?: number;
    impactSparks?: number;
    impactLockon?: boolean;
  }) => {
    const slot = projPoolRef.current[nextProjRef.current]!;
    nextProjRef.current = (nextProjRef.current + 1) % MAX_PROJECTILES;
    slot.active = true;
    slot.age = 0;
    slot.duration = opts.duration ?? 0.38;
    slot.from = [...opts.from];
    slot.to = [...opts.to];
    slot.arc = opts.arc ?? 0.95;
    slot.color.set(opts.hex);
    slot.impactHex = opts.hex;
    slot.impactSparks = opts.impactSparks ?? 18;
    slot.impactLockon = opts.impactLockon ?? false;
  };

  useEffect(() => {
    const discardOrigin: [number, number, number] = [
      DISCARD_PILE_POS[0],
      0.14,
      DISCARD_PILE_POS[2],
    ];

    for (const item of pendingEvents) {
      if (item.seq <= lastSeqRef.current) continue;
      lastSeqRef.current = item.seq;

      const ev = item.event;
      if (ev.type === 'play') {
        const val = ev.card.value;
        const colorKey = ev.chosenColor ?? ev.card.color ?? view?.currentColor ?? 'yellow';
        const hex = COLOR_META[colorKey].hex;

        if (val === 'wild10') {
          spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex: '#dc2626', duration: 0.65, maxScale: 3.4, delaySec: 0.42 });
          spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex: '#ffd166', duration: 0.58, maxScale: 2.5, delaySec: 0.46 });
          spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex: '#ffffff', duration: 0.5, maxScale: 1.8, delaySec: 0.5 });
          burstSparks(discardOrigin, 48, ['#dc2626', '#ffd166', '#f97316', '#ffffff'], 3.8, 3.6, 0.42);
          triggerCameraShake(0.34);
          triggerCameraPunch(5.5);
        } else if (val === 'wild6') {
          spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex: '#f43f5e', duration: 0.6, maxScale: 2.9, delaySec: 0.38 });
          spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex: '#ffd166', duration: 0.52, maxScale: 2.1, delaySec: 0.43 });
          burstSparks(discardOrigin, 34, ['#f43f5e', '#f59e0b', '#ffffff'], 3.2, 3.1, 0.38);
          triggerCameraShake(0.26);
          triggerCameraPunch(3.8);
        } else if (
          val === 'wildReverse4' ||
          val === 'draw5' ||
          val === 'draw4' ||
          val === 'wild4'
        ) {
          spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex, duration: 0.58, maxScale: 2.4, delaySec: 0.34 });
          burstSparks(discardOrigin, 22, [hex, '#ffd166', '#ffffff'], 2.7, 2.7, 0.34);
          triggerCameraShake(0.2);
          triggerCameraPunch(2.5);
        } else if (val === 'wildDrawColor') {
          spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex, duration: 0.55, maxScale: 2.2, delaySec: 0.25 });
          const nextDraw = pendingEvents.find(
            (n) => n.seq > item.seq && n.event.type === 'draw'
          );
          if (nextDraw && nextDraw.event.type === 'draw') {
            const tPos = getSeatWorld(nextDraw.event.playerId);
            launchProjectile({
              from: discardOrigin,
              to: tPos,
              hex,
              duration: 0.4,
              arc: 1.0,
              impactSparks: 26,
              impactLockon: true,
            });
          }
          triggerCameraShake(0.14);
          triggerCameraPunch(2.0);
        } else {
          const isAction =
            val !== '0' &&
            val !== '1' &&
            val !== '2' &&
            val !== '3' &&
            val !== '4' &&
            val !== '5' &&
            val !== '6' &&
            val !== '7' &&
            val !== '8' &&
            val !== '9';
          spawnSeatRing({
            x: DISCARD_PILE_POS[0],
            z: DISCARD_PILE_POS[2],
            hex,
            duration: isAction ? 0.55 : 0.42,
            maxScale: isAction ? 2.0 : 1.45,
            delaySec: 0.28,
          });
          if (val === 'draw2' || val === 'wild2') {
            triggerCameraShake(0.1);
          }
        }
      } else if (ev.type === 'flip') {
        const colors = ev.side === 'dark' ? ['#ec4899', '#06b6d4', '#7c3aed'] : ['#ffd166', '#38bdf8', '#ffffff'];
        spawnSeatRing({ x: 0, z: -0.18, hex: colors[0]!, duration: 0.72, maxScale: 4.2, delaySec: 0.08 });
        spawnSeatRing({ x: 0, z: -0.18, hex: colors[1]!, duration: 0.65, maxScale: 3.1, delaySec: 0.14 });
        burstSparks([0, 0.28, -0.18], 38, colors, 3.6, 3.4, 0.1);
        triggerCameraShake(0.18);
        triggerCameraPunch(3.0);
      } else if (ev.type === 'discardAll') {
        const hex = COLOR_META[ev.color].hex;
        const lastDelay = Math.max(0, ev.cardIds.length - 1) * 0.065 + 0.32;
        spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex, duration: 0.56, maxScale: 2.4, delaySec: lastDelay });
        burstSparks(discardOrigin, 28, [hex, '#ffffff', '#ffd166'], 2.9, 2.8, lastDelay);
        triggerCameraShake(0.16);
        triggerCameraPunch(2.2);
      } else if (ev.type === 'skip') {
        const [sx, , sz] = getSeatWorld(ev.playerId);
        spawnSeatRing({ x: sx, y: 0.04, z: sz, hex: '#f59e0b', duration: 0.5, minScale: 0.45, maxScale: 1.55, delaySec: 0.16 });
      } else if (ev.type === 'skipAll') {
        if (view) {
          view.players.forEach((p, idx) => {
            if (p.id !== ev.playerId && !p.eliminated) {
              const [sx, , sz] = getSeatWorld(p.id);
              spawnSeatRing({
                x: sx,
                y: 0.04,
                z: sz,
                hex: '#f59e0b',
                duration: 0.52,
                minScale: 0.45,
                maxScale: 1.7,
                delaySec: 0.12 + idx * 0.08,
              });
            }
          });
        }
        spawnSeatRing({ x: 0, z: -0.18, hex: '#fbbf24', duration: 0.62, maxScale: 3.2, delaySec: 0.1 });
        triggerCameraShake(0.12);
      } else if (ev.type === 'targetDraw') {
        const targetPos = getSeatWorld(ev.targetId);
        launchProjectile({
          from: discardOrigin,
          to: targetPos,
          hex: '#ef4444',
          duration: 0.38,
          arc: 1.05,
          impactSparks: 22,
          impactLockon: true,
        });
        triggerCameraShake(0.14);
      } else if (ev.type === 'swap') {
        const posA = getSeatWorld(ev.playerId);
        const posB = getSeatWorld(ev.targetId);
        launchProjectile({
          from: posA,
          to: posB,
          hex: '#06b6d4',
          duration: 0.42,
          arc: 1.0,
          impactSparks: 16,
        });
        launchProjectile({
          from: posB,
          to: posA,
          hex: '#ffd166',
          duration: 0.42,
          arc: 1.0,
          impactSparks: 16,
        });
        spawnSeatRing({ x: posA[0], y: 0.04, z: posA[2], hex: '#06b6d4', duration: 0.55, minScale: 0.5, maxScale: 1.65 });
        spawnSeatRing({ x: posB[0], y: 0.04, z: posB[2], hex: '#ffd166', duration: 0.55, minScale: 0.5, maxScale: 1.65 });
      } else if (ev.type === 'rotate') {
        spawnSeatRing({ x: 0, z: 0, hex: '#ffd166', duration: 0.68, minScale: 1.2, maxScale: 4.5 });
      } else if (ev.type === 'rouletteStart') {
        spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex: '#a855f7', duration: 0.6, maxScale: 2.3 });
        triggerCameraShake(0.12);
      } else if (ev.type === 'rouletteResult') {
        rouletteLockColorRef.current = ev.color;
        rouletteLockTimerRef.current = 0.95;
        const hex = COLOR_META[ev.color].hex;
        spawnSeatRing({ x: DISCARD_PILE_POS[0], z: DISCARD_PILE_POS[2], hex, duration: 0.6, maxScale: 2.7 });
        burstSparks([DISCARD_PILE_POS[0], 0.34, DISCARD_PILE_POS[2]], 30, [hex, '#ffd166', '#ffffff'], 3.1, 2.8);
        triggerCameraPunch(2.4);
      } else if (ev.type === 'eliminated') {
        const seatPos = getSeatWorld(ev.playerId);
        spawnSeatRing({ x: seatPos[0], y: 0.05, z: seatPos[2], hex: '#dc2626', duration: 0.72, minScale: 0.5, maxScale: 2.8 });
        spawnSeatRing({ x: seatPos[0], y: 0.05, z: seatPos[2], hex: '#111827', duration: 0.65, minScale: 0.4, maxScale: 2.2, delaySec: 0.06 });
        burstSparks(seatPos, 44, ['#dc2626', '#f97316', '#111827', '#ffd166'], 3.6, 3.8);
        triggerCameraShake(0.32);
        triggerCameraPunch(4.5);
      } else if (ev.type === 'stack') {
        triggerCameraShake(0.12);
      } else if (ev.type === 'caught' || ev.type === 'win') {
        triggerCameraShake(0.18);
      } else if (ev.type === 'uno') {
        triggerCameraShake(0.08);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingEvents, view?.currentColor]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // 1. Update seat & table shockwaves / lock-ons
    for (let i = 0; i < MAX_SEAT_RINGS; i++) {
      const slot = ringSlotsRef.current[i]!;
      const mesh = ringMeshRefs.current[i];
      const mat = ringMatRefs.current[i];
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
      mesh.position.set(slot.x, slot.y + i * 0.0005, slot.z);
      const eased = 1 - Math.pow(1 - t, 3);
      const scale =
        slot.mode === 'lockon'
          ? THREE.MathUtils.lerp(slot.maxScale, slot.minScale, eased)
          : THREE.MathUtils.lerp(slot.minScale, slot.maxScale, eased);
      mesh.scale.set(scale, scale, 1);
      mat.color.copy(slot.color);
      mat.opacity = slot.mode === 'lockon' ? Math.sin(t * Math.PI) * 0.9 : (1 - t) * 0.78;
    }

    // 2. Update seat-to-seat projectiles
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const slot = projPoolRef.current[i]!;
      const mesh = projMeshRefs.current[i];
      const mat = projMatRefs.current[i];
      if (!mesh || !mat) continue;

      if (!slot.active) {
        mesh.visible = false;
        continue;
      }

      slot.age += dt;
      const t = Math.min(1, slot.age / slot.duration);
      const x = THREE.MathUtils.lerp(slot.from[0], slot.to[0], t);
      const y =
        THREE.MathUtils.lerp(slot.from[1], slot.to[1], t) + Math.sin(t * Math.PI) * slot.arc;
      const z = THREE.MathUtils.lerp(slot.from[2], slot.to[2], t);

      mesh.visible = true;
      mesh.position.set(x, y, z);
      mesh.rotation.x += dt * 10;
      mesh.rotation.y += dt * 12;
      mat.color.copy(slot.color);
      mat.emissive.copy(slot.color);

      if (t >= 1) {
        slot.active = false;
        mesh.visible = false;
        burstSparks(slot.to, slot.impactSparks, [slot.impactHex, '#ffd166', '#ffffff'], 2.8, 2.5);
        if (slot.impactLockon) {
          spawnSeatRing({
            x: slot.to[0],
            y: 0.05,
            z: slot.to[2],
            hex: slot.impactHex,
            duration: 0.45,
            minScale: 0.4,
            maxScale: 2.1,
            mode: 'lockon',
          });
        }
      }
    }

    // 3. Update instanced 3D spark bursts
    const sparkMesh = sparkMeshRef.current;
    if (sparkMesh) {
      let anyUpdated = false;
      for (let i = 0; i < MAX_SPARKS; i++) {
        const p = sparkPoolRef.current[i]!;
        if (!p.active) {
          sparkDummy.scale.setScalar(0);
          sparkDummy.updateMatrix();
          sparkMesh.setMatrixAt(i, sparkDummy.matrix);
          continue;
        }
        anyUpdated = true;
        p.age += dt;
        if (p.age < 0) {
          sparkDummy.scale.setScalar(0);
          sparkDummy.updateMatrix();
          sparkMesh.setMatrixAt(i, sparkDummy.matrix);
          continue;
        }
        const t = p.age / p.duration;
        if (t >= 1) {
          p.active = false;
          sparkDummy.scale.setScalar(0);
          sparkDummy.updateMatrix();
          sparkMesh.setMatrixAt(i, sparkDummy.matrix);
          continue;
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= p.gravity * dt;
        if (p.y < 0.04) {
          p.y = 0.04;
          p.vy = Math.abs(p.vy) * 0.42;
          p.vx *= 0.78;
          p.vz *= 0.78;
        }
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;

        const shrink = (1 - t) * p.baseScale;
        sparkDummy.position.set(p.x, p.y, p.z);
        sparkDummy.rotation.set(p.rx, p.ry, 0);
        sparkDummy.scale.setScalar(shrink);
        sparkDummy.updateMatrix();
        sparkMesh.setMatrixAt(i, sparkDummy.matrix);
      }
      if (anyUpdated) {
        sparkMesh.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group>
      {/* Pooled expanding & lock-on rings */}
      {ringSlotsRef.current.map((_, i) => (
        <mesh
          key={`ring-${i}`}
          ref={(el) => {
            ringMeshRefs.current[i] = el;
          }}
          position={[DISCARD_PILE_POS[0], 0.02, DISCARD_PILE_POS[2]]}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[0.32, 0.41, 28]} />
          <meshBasicMaterial
            ref={(el) => {
              ringMatRefs.current[i] = el;
            }}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      ))}

      {/* Pooled seat-to-seat projectiles */}
      {projPoolRef.current.map((_, i) => (
        <mesh
          key={`proj-${i}`}
          ref={(el) => {
            projMeshRefs.current[i] = el;
          }}
          visible={false}
        >
          <icosahedronGeometry args={[0.11, 0]} />
          <meshStandardMaterial
            ref={(el) => {
              projMatRefs.current[i] = el;
            }}
            emissiveIntensity={1.4}
            roughness={0.2}
          />
        </mesh>
      ))}

      {/* Instanced 3D spark burst pool */}
      <instancedMesh
        ref={sparkMeshRef}
        args={[undefined, undefined, MAX_SPARKS]}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.055, 0]} />
        <meshBasicMaterial />
      </instancedMesh>

      {/* Spinning 3D Color Roulette wheel */}
      <RouletteWheel
        active={Boolean(view?.pendingRoulette)}
        side={view?.activeSide ?? 'light'}
        lockTimerRef={rouletteLockTimerRef}
        lockColorRef={rouletteLockColorRef}
      />

      {view?.phase === 'finished' && <WinnerConfetti />}
    </group>
  );
}
