import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type FC } from 'react';
import * as THREE from 'three';
import type { Theme, ThemeSceneProps } from '../types';

const SKY_LIGHT_TOP = new THREE.Color('#7ec8ff');
const SKY_LIGHT_MID = new THREE.Color('#bfe6ff');
const SKY_LIGHT_BOT = new THREE.Color('#ffe8c6');

const SKY_STUDIO_TOP = new THREE.Color('#090d1a');
const SKY_STUDIO_MID = new THREE.Color('#131b33');
const SKY_STUDIO_BOT = new THREE.Color('#1e2a4a');

const SKY_FLIP_TOP = new THREE.Color('#0c061c');
const SKY_FLIP_MID = new THREE.Color('#1b1042');
const SKY_FLIP_BOT = new THREE.Color('#351754');

function SkyDome({ darkMode = false, flipDarkSide = false }: ThemeSceneProps) {
  const modeRef = useRef({ studio: -1, flip: -1 });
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
    const targetStudio = darkMode && !flipDarkSide ? 1 : 0;
    const targetFlip = flipDarkSide ? 1 : 0;
    const isFirst = modeRef.current.studio < 0;
    const prevS = isFirst ? targetStudio : modeRef.current.studio;
    const prevF = isFirst ? targetFlip : modeRef.current.flip;
    const nextS = isFirst ? targetStudio : THREE.MathUtils.damp(prevS, targetStudio, 6, dt);
    const nextF = isFirst ? targetFlip : THREE.MathUtils.damp(prevF, targetFlip, 6, dt);

    if (
      !isFirst &&
      Math.abs(nextS - prevS) < 0.0002 &&
      Math.abs(nextF - prevF) < 0.0002 &&
      Math.abs(nextS - targetStudio) < 0.0002 &&
      Math.abs(nextF - targetFlip) < 0.0002
    ) {
      return;
    }
    modeRef.current.studio = nextS;
    modeRef.current.flip = nextF;

    topTmp
      .copy(SKY_LIGHT_TOP)
      .lerp(SKY_STUDIO_TOP, nextS)
      .lerp(SKY_FLIP_TOP, nextF);
    midTmp
      .copy(SKY_LIGHT_MID)
      .lerp(SKY_STUDIO_MID, nextS)
      .lerp(SKY_FLIP_MID, nextF);
    botTmp
      .copy(SKY_LIGHT_BOT)
      .lerp(SKY_STUDIO_BOT, nextS)
      .lerp(SKY_FLIP_BOT, nextF);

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

let cachedFeltTex: THREE.CanvasTexture | null = null;

function getFeltTexture(): THREE.CanvasTexture {
  if (cachedFeltTex) return cachedFeltTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // White base tinted by material color, with soft spotlight falloff toward edge
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.06,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.6, '#d9e3f0');
  grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle woven parlor felt grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  for (let i = 0; i < 2400; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.123) % 1;
    ctx.fillRect(Math.abs(x) * size, Math.abs(y) * size, 2, 2);
  }

  // Crisp subtle parlor ring inlays
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.36, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.44, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cachedFeltTex = tex;
  return tex;
}

const BG_LIGHT = new THREE.Color('#b8e4ff');
const BG_STUDIO = new THREE.Color('#0c1222');
const BG_FLIP = new THREE.Color('#140b29');

const FOG_LIGHT = new THREE.Color('#d8f0ff');
const FOG_STUDIO = new THREE.Color('#11182c');
const FOG_FLIP = new THREE.Color('#1d113b');

const HEMI_SKY_LIGHT = new THREE.Color('#ffffff');
const HEMI_SKY_STUDIO = new THREE.Color('#f8fafc');
const HEMI_SKY_FLIP = new THREE.Color('#f5f3ff');

const HEMI_GND_LIGHT = new THREE.Color('#a3d98c');
const HEMI_GND_STUDIO = new THREE.Color('#334155');
const HEMI_GND_FLIP = new THREE.Color('#312e81');

const DIR_LIGHT = new THREE.Color('#fffdf8');
const DIR_DARK = new THREE.Color('#ffffff');

const GROUND_OUTER_LIGHT = new THREE.Color('#7ed957');
const GROUND_OUTER_STUDIO = new THREE.Color('#121a2e');
const GROUND_OUTER_FLIP = new THREE.Color('#140d29');

const GROUND_INNER_LIGHT = new THREE.Color('#67c448');
const GROUND_INNER_STUDIO = new THREE.Color('#1d2b4a');
const GROUND_INNER_FLIP = new THREE.Color('#221545');

const Environment: FC<ThemeSceneProps> = ({
  darkMode = false,
  flipDarkSide = false,
}) => {
  const bgRef = useRef<THREE.Color>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.PointLight>(null);
  const outerGroundMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const innerGroundMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const isStudioDark = darkMode || flipDarkSide;

  useEffect(() => {
    if (bgRef.current) bgRef.current.copy(flipDarkSide ? BG_FLIP : darkMode ? BG_STUDIO : BG_LIGHT);
    if (fogRef.current) fogRef.current.color.copy(flipDarkSide ? FOG_FLIP : darkMode ? FOG_STUDIO : FOG_LIGHT);
    if (hemiRef.current) {
      hemiRef.current.color.copy(flipDarkSide ? HEMI_SKY_FLIP : darkMode ? HEMI_SKY_STUDIO : HEMI_SKY_LIGHT);
      hemiRef.current.groundColor.copy(flipDarkSide ? HEMI_GND_FLIP : darkMode ? HEMI_GND_STUDIO : HEMI_GND_LIGHT);
      hemiRef.current.intensity = flipDarkSide ? 1.0 : darkMode ? 1.05 : 0.95;
    }
    if (dirRef.current) {
      dirRef.current.color.copy(isStudioDark ? DIR_DARK : DIR_LIGHT);
      dirRef.current.intensity = isStudioDark ? 1.45 : 1.35;
    }
    if (fillLightRef.current) fillLightRef.current.intensity = isStudioDark ? 1.35 : 0.35;
    if (outerGroundMatRef.current) {
      outerGroundMatRef.current.color.copy(flipDarkSide ? GROUND_OUTER_FLIP : darkMode ? GROUND_OUTER_STUDIO : GROUND_OUTER_LIGHT);
    }
    if (innerGroundMatRef.current) {
      innerGroundMatRef.current.color.copy(flipDarkSide ? GROUND_INNER_FLIP : darkMode ? GROUND_INNER_STUDIO : GROUND_INNER_LIGHT);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-6 * dt);

    const targetBg = flipDarkSide ? BG_FLIP : darkMode ? BG_STUDIO : BG_LIGHT;
    const targetFog = flipDarkSide ? FOG_FLIP : darkMode ? FOG_STUDIO : FOG_LIGHT;
    const targetHemiSky = flipDarkSide
      ? HEMI_SKY_FLIP
      : darkMode
        ? HEMI_SKY_STUDIO
        : HEMI_SKY_LIGHT;
    const targetHemiGnd = flipDarkSide
      ? HEMI_GND_FLIP
      : darkMode
        ? HEMI_GND_STUDIO
        : HEMI_GND_LIGHT;
    const targetDir = isStudioDark ? DIR_DARK : DIR_LIGHT;
    const targetOuterGnd = flipDarkSide
      ? GROUND_OUTER_FLIP
      : darkMode
        ? GROUND_OUTER_STUDIO
        : GROUND_OUTER_LIGHT;
    const targetInnerGnd = flipDarkSide
      ? GROUND_INNER_FLIP
      : darkMode
        ? GROUND_INNER_STUDIO
        : GROUND_INNER_LIGHT;

    if (bgRef.current) bgRef.current.lerp(targetBg, alpha);
    if (fogRef.current) fogRef.current.color.lerp(targetFog, alpha);
    if (hemiRef.current) {
      hemiRef.current.color.lerp(targetHemiSky, alpha);
      hemiRef.current.groundColor.lerp(targetHemiGnd, alpha);
      hemiRef.current.intensity = THREE.MathUtils.damp(
        hemiRef.current.intensity,
        flipDarkSide ? 1.0 : darkMode ? 1.05 : 0.95,
        6,
        dt
      );
    }
    if (dirRef.current) {
      dirRef.current.color.lerp(targetDir, alpha);
      dirRef.current.intensity = THREE.MathUtils.damp(
        dirRef.current.intensity,
        isStudioDark ? 1.45 : 1.35,
        6,
        dt
      );
    }
    if (fillLightRef.current) {
      fillLightRef.current.intensity = THREE.MathUtils.damp(
        fillLightRef.current.intensity,
        isStudioDark ? 1.35 : 0.35,
        6,
        dt
      );
    }
    if (outerGroundMatRef.current) outerGroundMatRef.current.color.lerp(targetOuterGnd, alpha);
    if (innerGroundMatRef.current) innerGroundMatRef.current.color.lerp(targetInnerGnd, alpha);
  });

  return (
    <>
      <color ref={bgRef} attach="background" args={['#b8e4ff']} />
      <fog ref={fogRef} attach="fog" args={['#d8f0ff', 18, 45]} />
      <SkyDome darkMode={darkMode} flipDarkSide={flipDarkSide} />

      <hemisphereLight ref={hemiRef} args={['#ffffff', '#a3d98c', 0.95]} />
      <directionalLight
        ref={dirRef}
        position={[6, 13, 8]}
        intensity={1.35}
        color="#fffdf8"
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

      {/* Clean neutral front-overhead fill light so tilted hand cards stay true-to-color */}
      <pointLight
        ref={fillLightRef}
        position={[0, 4.8, 3.8]}
        color="#ffffff"
        intensity={0.35}
        distance={16}
        decay={1.5}
      />

      {/* Meadow / Studio Parlor Floor */}
      <mesh position={[0, -1.35, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[34, 18]} />
        <meshStandardMaterial ref={outerGroundMatRef} color="#7ed957" flatShading roughness={0.95} />
      </mesh>
      <mesh position={[0, -1.34, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[6.2, 16]} />
        <meshStandardMaterial ref={innerGroundMatRef} color="#67c448" flatShading roughness={0.95} />
      </mesh>

      {!isStudioDark && (
        <>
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
      )}
    </>
  );
};

const WOOD_LIGHT = new THREE.Color('#c97b3e');
const WOOD_DARK = new THREE.Color('#334155');
const LEG_LIGHT = new THREE.Color('#9e5a28');
const LEG_DARK = new THREE.Color('#1e293b');
const MAT_LIGHT = new THREE.Color('#2e6080');
const MAT_STUDIO = new THREE.Color('#213d63');
const MAT_FLIP = new THREE.Color('#301c60');
const RIM_LIGHT = new THREE.Color('#f2c14e');
const RIM_DARK = new THREE.Color('#ec4899');

const Table: FC<ThemeSceneProps> = ({
  darkMode = false,
  flipDarkSide = false,
  activeColorHex,
}) => {
  const woodMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const legMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const playmatMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rimMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rimTargetColor = useMemo(() => new THREE.Color(), []);
  const feltTex = useMemo(() => getFeltTexture(), []);

  const isStudioDark = darkMode || flipDarkSide;

  useEffect(() => {
    if (woodMatRef.current) woodMatRef.current.color.copy(isStudioDark ? WOOD_DARK : WOOD_LIGHT);
    for (const lm of legMatRefs.current) {
      if (lm) lm.color.copy(isStudioDark ? LEG_DARK : LEG_LIGHT);
    }
    if (playmatMatRef.current) {
      playmatMatRef.current.color.copy(flipDarkSide ? MAT_FLIP : darkMode ? MAT_STUDIO : MAT_LIGHT);
    }
    if (rimMatRef.current) {
      const initRim = activeColorHex
        ? new THREE.Color(activeColorHex)
        : flipDarkSide
          ? RIM_DARK
          : RIM_LIGHT;
      rimMatRef.current.color.copy(initRim);
      rimMatRef.current.emissive.copy(initRim);
      rimMatRef.current.emissiveIntensity = activeColorHex
        ? isStudioDark
          ? 0.42
          : 0.16
        : isStudioDark
          ? 0.12
          : 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const legOffsets: [number, number][] = [
    [-2.0, -2.0],
    [2.0, -2.0],
    [2.0, 2.0],
    [-2.0, 2.0],
  ];

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const alpha = 1 - Math.exp(-6 * dt);

    if (woodMatRef.current) {
      woodMatRef.current.color.lerp(isStudioDark ? WOOD_DARK : WOOD_LIGHT, alpha);
    }
    for (const lm of legMatRefs.current) {
      if (lm) lm.color.lerp(isStudioDark ? LEG_DARK : LEG_LIGHT, alpha);
    }
    if (playmatMatRef.current) {
      const matTarget = flipDarkSide ? MAT_FLIP : darkMode ? MAT_STUDIO : MAT_LIGHT;
      playmatMatRef.current.color.lerp(matTarget, alpha);
    }
    if (rimMatRef.current) {
      if (activeColorHex) {
        rimTargetColor.set(activeColorHex);
      } else {
        rimTargetColor.copy(flipDarkSide ? RIM_DARK : RIM_LIGHT);
      }
      rimMatRef.current.color.lerp(rimTargetColor, alpha);
      rimMatRef.current.emissive.lerp(rimTargetColor, alpha);
      rimMatRef.current.emissiveIntensity = THREE.MathUtils.damp(
        rimMatRef.current.emissiveIntensity,
        activeColorHex ? (isStudioDark ? 0.42 : 0.16) : isStudioDark ? 0.12 : 0,
        6,
        dt
      );
    }
  });

  return (
    <group>
      {/* Table bezel / wooden frame */}
      <mesh position={[0, -0.146, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[3.55, 3.7, 0.28, 12]} />
        <meshStandardMaterial ref={woodMatRef} color="#c97b3e" flatShading roughness={0.62} />
      </mesh>

      {/* Playmat felt inlay flush at y = 0 */}
      <mesh position={[0, -0.008, 0]} receiveShadow>
        <cylinderGeometry args={[2.9, 2.9, 0.016, 12]} />
        <meshStandardMaterial
          ref={playmatMatRef}
          map={feltTex}
          color="#2e6080"
          roughness={0.86}
          metalness={0.04}
        />
      </mesh>

      {/* Table rim accent ring */}
      <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.88, 3.0, 12]} />
        <meshStandardMaterial
          ref={rimMatRef}
          color="#f2c14e"
          emissive="#000000"
          emissiveIntensity={0}
          flatShading
          roughness={0.45}
        />
      </mesh>

      {/* Table legs */}
      {legOffsets.map(([x, z], idx) => (
        <mesh key={idx} position={[x, -0.82, z]} castShadow receiveShadow>
          <cylinderGeometry args={[0.24, 0.16, 1.15, 6]} />
          <meshStandardMaterial
            ref={(el) => {
              legMatRefs.current[idx] = el;
            }}
            color="#9e5a28"
            flatShading
            roughness={0.8}
          />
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
