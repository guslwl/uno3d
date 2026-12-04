import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type FC } from 'react';
import * as THREE from 'three';
import type { Theme, ThemeSceneProps } from '../types';

const SKY_LIGHT_TOP = new THREE.Color('#7ec8ff');
const SKY_LIGHT_MID = new THREE.Color('#bfe6ff');
const SKY_LIGHT_BOT = new THREE.Color('#ffe8c6');

const SKY_DARK_TOP = new THREE.Color('#090517');
const SKY_DARK_MID = new THREE.Color('#1d1145');
const SKY_DARK_BOT = new THREE.Color('#4c1d57');

function SkyDome({ darkSide = false }: ThemeSceneProps) {
  const darkFactorRef = useRef(0);
  const { geometry, colorAttr, topTmp, midTmp, botTmp, vertTmp } = useMemo(() => {
    const geo = new THREE.SphereGeometry(42, 16, 12);
    const pos = geo.attributes.position!;
    const colors = new Float32Array(pos.count * 3);
    const attr = new THREE.BufferAttribute(colors, 3);
    geo.setAttribute('color', attr);
    return {
      geometry: geo,
      colorAttr: attr,
      topTmp: new THREE.Color(),
      midTmp: new THREE.Color(),
      botTmp: new THREE.Color(),
      vertTmp: new THREE.Color(),
    };
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const target = darkSide ? 1 : 0;
    const prev = darkFactorRef.current;
    const next = THREE.MathUtils.damp(prev, target, 5.5, dt);
    if (Math.abs(next - prev) < 0.0005 && prev !== 0 && next === target) {
      // still update one final time if snapping
    }
    if (Math.abs(next - prev) < 0.0002 && Math.abs(next - target) < 0.0002 && prev === target) {
      return;
    }
    darkFactorRef.current = next;

    topTmp.lerpColors(SKY_LIGHT_TOP, SKY_DARK_TOP, next);
    midTmp.lerpColors(SKY_LIGHT_MID, SKY_DARK_MID, next);
    botTmp.lerpColors(SKY_LIGHT_BOT, SKY_DARK_BOT, next);

    const pos = geometry.attributes.position!;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp((y + 10) / 45, 0, 1);
      if (t < 0.45) {
        vertTmp.lerpColors(botTmp, midTmp, t / 0.45);
      } else {
        vertTmp.lerpColors(midTmp, topTmp, (t - 0.45) / 0.55);
      }
      colorAttr.setXYZ(i, vertTmp.r, vertTmp.g, vertTmp.b);
    }
    colorAttr.needsUpdate = true;
  });

  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} />
    </mesh>
  );
}

interface TreeSpec {
  x: number;
  z: number;
  scale: number;
  kind: 'pine' | 'round';
  color: string;
}

const TREES: TreeSpec[] = [
  { x: -10.5, z: -8.5, scale: 1.2, kind: 'pine', color: '#45a049' },
  { x: -6.5, z: -11.5, scale: 1.0, kind: 'round', color: '#5cb85c' },
  { x: 0.5, z: -12.8, scale: 1.35, kind: 'pine', color: '#388e3c' },
  { x: 7.2, z: -11.2, scale: 1.1, kind: 'round', color: '#66bb6a' },
  { x: 11.4, z: -7.6, scale: 1.25, kind: 'pine', color: '#4caf50' },
  { x: 12.2, z: -1.2, scale: 0.95, kind: 'round', color: '#43a047' },
  { x: 10.8, z: 6.4, scale: 1.15, kind: 'pine', color: '#388e3c' },
  { x: -11.8, z: -2.0, scale: 1.05, kind: 'round', color: '#66bb6a' },
  { x: -10.4, z: 5.8, scale: 1.2, kind: 'pine', color: '#45a049' },
];

const ROCKS = [
  { x: -7.5, z: -7.2, s: 0.65, r: 0.4 },
  { x: 8.1, z: -6.8, s: 0.55, r: 1.2 },
  { x: 7.4, z: 7.6, s: 0.7, r: 2.1 },
  { x: -8.4, z: 7.1, s: 0.5, r: 0.9 },
];

function LowPolyTree({ x, z, scale, kind, color }: TreeSpec) {
  return (
    <group position={[x, -1.35, z]} scale={scale}>
      <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.18, 0.28, 1.4, 6]} />
        <meshStandardMaterial color="#8d5524" flatShading roughness={0.9} />
      </mesh>
      {kind === 'pine' ? (
        <>
          <mesh position={[0, 1.75, 0]} castShadow>
            <coneGeometry args={[1.05, 1.6, 6]} />
            <meshStandardMaterial color={color} flatShading roughness={0.85} />
          </mesh>
          <mesh position={[0, 2.55, 0]} castShadow>
            <coneGeometry args={[0.78, 1.35, 6]} />
            <meshStandardMaterial color={color} flatShading roughness={0.85} />
          </mesh>
        </>
      ) : (
        <mesh position={[0, 2.0, 0]} castShadow>
          <icosahedronGeometry args={[1.0, 0]} />
          <meshStandardMaterial color={color} flatShading roughness={0.85} />
        </mesh>
      )}
    </group>
  );
}

function Clouds() {
  const groupRef = useRef<THREE.Group>(null);
  const clouds = useMemo(
    () => [
      { pos: [-9, 8.2, -14] as [number, number, number], s: 1.15, phase: 0 },
      { pos: [2, 9.5, -16] as [number, number, number], s: 1.35, phase: 1.8 },
      { pos: [11, 8.0, -12] as [number, number, number], s: 1.0, phase: 3.1 },
      { pos: [-13, 7.6, -5] as [number, number, number], s: 0.9, phase: 4.5 },
    ],
    []
  );

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    g.children.forEach((child, idx) => {
      const spec = clouds[idx];
      if (!spec) return;
      child.position.y = spec.pos[1] + Math.sin(t * 0.45 + spec.phase) * 0.28;
    });
  });

  return (
    <group ref={groupRef}>
      {clouds.map((c, idx) => (
        <group key={idx} position={c.pos} scale={c.s}>
          <mesh position={[0, 0, 0]}>
            <icosahedronGeometry args={[0.95, 0]} />
            <meshStandardMaterial color="#ffffff" flatShading roughness={0.95} />
          </mesh>
          <mesh position={[-0.85, -0.18, 0.1]}>
            <icosahedronGeometry args={[0.7, 0]} />
            <meshStandardMaterial color="#f5fbff" flatShading roughness={0.95} />
          </mesh>
          <mesh position={[0.9, -0.2, -0.1]}>
            <icosahedronGeometry args={[0.72, 0]} />
            <meshStandardMaterial color="#f5fbff" flatShading roughness={0.95} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const BG_LIGHT = new THREE.Color('#b8e4ff');
const BG_DARK = new THREE.Color('#140d29');
const FOG_LIGHT = new THREE.Color('#d8f0ff');
const FOG_DARK = new THREE.Color('#1d123b');
const HEMI_SKY_LIGHT = new THREE.Color('#fffaf0');
const HEMI_SKY_DARK = new THREE.Color('#c084fc');
const HEMI_GND_LIGHT = new THREE.Color('#69b856');
const HEMI_GND_DARK = new THREE.Color('#1e1b4b');
const DIR_LIGHT = new THREE.Color('#fff3d8');
const DIR_DARK = new THREE.Color('#f472b6');

const Environment: FC<ThemeSceneProps> = ({ darkSide = false }) => {
  const bgRef = useRef<THREE.Color>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-5.5 * dt);

    if (bgRef.current) {
      bgRef.current.lerp(darkSide ? BG_DARK : BG_LIGHT, alpha);
    }
    if (fogRef.current) {
      fogRef.current.color.lerp(darkSide ? FOG_DARK : FOG_LIGHT, alpha);
    }
    if (hemiRef.current) {
      hemiRef.current.color.lerp(darkSide ? HEMI_SKY_DARK : HEMI_SKY_LIGHT, alpha);
      hemiRef.current.groundColor.lerp(darkSide ? HEMI_GND_DARK : HEMI_GND_LIGHT, alpha);
      hemiRef.current.intensity = THREE.MathUtils.damp(
        hemiRef.current.intensity,
        darkSide ? 0.72 : 0.95,
        5.5,
        dt
      );
    }
    if (dirRef.current) {
      dirRef.current.color.lerp(darkSide ? DIR_DARK : DIR_LIGHT, alpha);
      dirRef.current.intensity = THREE.MathUtils.damp(
        dirRef.current.intensity,
        darkSide ? 0.88 : 1.35,
        5.5,
        dt
      );
    }
  });

  return (
    <>
      <color ref={bgRef} attach="background" args={['#b8e4ff']} />
      <fog ref={fogRef} attach="fog" args={['#d8f0ff', 18, 45]} />
      <SkyDome darkSide={darkSide} />

      <hemisphereLight ref={hemiRef} args={['#fffaf0', '#69b856', 0.95]} />
      <directionalLight
        ref={dirRef}
        position={[7, 13, 7]}
        intensity={1.35}
        color="#fff3d8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={35}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-bias={-0.0005}
      />

      {/* Low-poly meadow ground */}
      <mesh position={[0, -1.35, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[34, 18]} />
        <meshStandardMaterial color="#7ed957" flatShading roughness={0.95} />
      </mesh>
      <mesh position={[0, -1.34, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[6.2, 12]} />
        <meshStandardMaterial color="#67c448" flatShading roughness={0.95} />
      </mesh>

      {TREES.map((tree, idx) => (
        <LowPolyTree key={idx} {...tree} />
      ))}

      {ROCKS.map((rock, idx) => (
        <mesh
          key={idx}
          position={[rock.x, -1.15, rock.z]}
          rotation={[0, rock.r, 0]}
          scale={rock.s}
          castShadow
          receiveShadow
        >
          <dodecahedronGeometry args={[0.8, 0]} />
          <meshStandardMaterial color="#9aa5b1" flatShading roughness={0.9} />
        </mesh>
      ))}

      <Clouds />
    </>
  );
};

const MAT_LIGHT = new THREE.Color('#315872');
const MAT_DARK = new THREE.Color('#191130');
const RIM_LIGHT = new THREE.Color('#f2c14e');
const RIM_DARK = new THREE.Color('#ec4899');

const Table: FC<ThemeSceneProps> = ({ darkSide = false }) => {
  const playmatMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rimMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const legOffsets: [number, number][] = [
    [-2.0, -2.0],
    [2.0, -2.0],
    [2.0, 2.0],
    [-2.0, 2.0],
  ];

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-6 * dt);
    if (playmatMatRef.current) {
      playmatMatRef.current.color.lerp(darkSide ? MAT_DARK : MAT_LIGHT, alpha);
    }
    if (rimMatRef.current) {
      rimMatRef.current.color.lerp(darkSide ? RIM_DARK : RIM_LIGHT, alpha);
    }
  });

  return (
    <group>
      {/* Wooden table top */}
      <mesh position={[0, -0.146, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[3.55, 3.7, 0.28, 12]} />
        <meshStandardMaterial color="#c97b3e" flatShading roughness={0.78} />
      </mesh>

      {/* Playmat inlay flush at y = 0 */}
      <mesh position={[0, -0.008, 0]} receiveShadow>
        <cylinderGeometry args={[2.9, 2.9, 0.016, 12]} />
        <meshStandardMaterial ref={playmatMatRef} color="#315872" flatShading roughness={0.88} />
      </mesh>

      {/* Table rim accent ring */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.88, 3.0, 12]} />
        <meshStandardMaterial ref={rimMatRef} color="#f2c14e" flatShading roughness={0.7} />
      </mesh>

      {/* Chunky low-poly legs */}
      {legOffsets.map(([x, z], idx) => (
        <mesh key={idx} position={[x, -0.82, z]} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.16, 1.15, 6]} />
          <meshStandardMaterial color="#9e5a28" flatShading roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
};

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCardBack(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);

  // Rounded outer card mask + crisp white border
  roundRectPath(ctx, 2, 2, w - 4, h - 4, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  const pad = 12;
  ctx.save();
  roundRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, 16);
  ctx.clip();

  // Deep cartoon navy body
  ctx.fillStyle = '#1f2b4d';
  ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

  // Low-poly geometric facets
  ctx.fillStyle = '#293a66';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w * 0.5, h * 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#17203b';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w, h);
  ctx.lineTo(w * 0.5, h * 0.55);
  ctx.closePath();
  ctx.fill();

  // Tilted coral-red oval
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.42);
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.36, h * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ffd166';
  ctx.stroke();

  // Bold cartoon UNO emblem
  ctx.rotate(0.18);
  ctx.font = '900 54px "Trebuchet MS", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#111827';
  ctx.fillText('UNO', 4, 5);
  ctx.fillStyle = '#ffd166';
  ctx.fillText('UNO', 0, 0);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText('UNO', 0, 0);

  ctx.restore();
}

export const lowPolyTheme: Theme = {
  id: 'lowpoly',
  name: 'Sunny Meadow',
  Environment,
  Table,
  drawCardBack,
  uiAccent: '#ff7b3b',
};
