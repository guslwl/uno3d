import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BoxGeometry, Color, CylinderGeometry, SphereGeometry, type BufferGeometry, type Group, type MeshStandardMaterial } from 'three';
import type { Character } from '../game/characters';
import { getCharacterFace } from './characterFace';
import { capGeometry, emblemGeometry, faceGeometry, lockGeometry, ringGeometry, type Point } from './characterGeometry';

const oval = new SphereGeometry(1, 8, 5);
const shoe = new BoxGeometry(1, 1, 1);
const limb = new CylinderGeometry(0.88, 0.7, 2, 6);
const star = emblemGeometry(5, 0.42);
const flower = emblemGeometry(5, 0.78);

const bodice = ringGeometry([
  [0.52, 0.158, 0.113, -0.112],
  [0.64, 0.178, 0.125, -0.109],
  [0.764, 0.219, 0.124, -0.116],
  [0.839, 0.115, 0.086, -0.074],
  [0.857, 0, 0, 0],
], 8);
const skirt = ringGeometry([
  [0.287, 0.275, 0.213, -0.205],
  [0.315, 0.296, 0.223, -0.215],
  [0.428, 0.239, 0.181, -0.175],
  [0.565, 0.164, 0.122, -0.116],
], 16, 0.13);
const trim = ringGeometry([
  [0.324, 0.300, 0.225, -0.217],
  [0.346, 0.289, 0.217, -0.209],
], 16, 0.13);

interface PartProps {
  geometry?: BufferGeometry;
  position: Point;
  scale?: Point;
  rotation?: Point;
  color: string;
}

function Part({ geometry = oval, position, scale, rotation, color }: PartProps) {
  return (
    <mesh geometry={geometry} position={position} scale={scale} rotation={rotation}>
      <meshStandardMaterial color={color} flatShading roughness={0.92} />
    </mesh>
  );
}

function Bow({ color, center }: { color: string; center: string }) {
  return (
    <>
      <Part geometry={lockGeometry} position={[-0.055, 0, 0]} scale={[0.058, 0.064, 0.019]} rotation={[0, 0, -1.28]} color={color} />
      <Part geometry={lockGeometry} position={[0.055, 0, 0]} scale={[0.058, 0.064, 0.019]} rotation={[0, 0, 1.28]} color={color} />
      <Part geometry={shoe} position={[0, 0, 0.016]} scale={[0.042, 0.051, 0.03]} rotation={[0, 0, 0.14]} color={center} />
    </>
  );
}

function HeadAccessory({ accessory, accent, hair, hairShadow }: Character & { hairShadow: string }) {
  if (accessory === 'cat' || accessory === 'bunny') {
    const isBunny = accessory === 'bunny';
    return [-1, 1].map((side) => (
      <group key={side} position={[side * (isBunny ? 0.158 : 0.243), isBunny ? 1.707 : 1.56, -0.044]} rotation-z={-side * (isBunny ? 0.22 : 0.25)}>
        <Part geometry={lockGeometry} position={[0, 0, 0]} scale={[0.088, isBunny ? 0.216 : 0.139, 0.079]} color={isBunny ? accent : hair} />
        <Part geometry={lockGeometry} position={[0, 0.023, 0.055]} scale={[0.044, isBunny ? 0.145 : 0.084, 0.029]} color={isBunny ? '#dfa1b2' : accent} />
      </group>
    ));
  }
  return (
    <group position={[-0.278, 1.465, 0.192]} rotation={[0, -0.35, 0.29]}>
      {accessory === 'bow' ? (
        <Bow color={accent} center={hairShadow} />
      ) : (
        <>
          <Part geometry={accessory === 'star' ? star : flower} position={[0, 0, 0.021]} scale={[0.087, 0.087, 0.087]} color={accent} />
          {accessory === 'flower' && <Part position={[0, 0, 0.026]} scale={[0.029, 0.029, 0.016]} color="#edab45" />}
        </>
      )}
    </group>
  );
}

function Hair({ character, shade, highlight }: { character: Character; shade: string; highlight: string }) {
  const { style, hair, accent } = character;
  const isSwept = style === 'bob' || style === 'ponytail';
  const longSide = style === 'long' || style === 'bob';
  const fringeSide = isSwept ? -1 : 1;

  return (
    <>
      <Part geometry={capGeometry} position={[0, 0, 0]} color={hair} />
      {style === 'bun' && (
        <Part position={[0.16, 1.575, -0.20]} scale={[0.165, 0.153, 0.153]} rotation={[0, 0, -0.15]} color={shade} />
      )}
      {style === 'long' && (
        <Part geometry={lockGeometry} position={[0, 1.125, -0.18]} scale={[0.314, 0.45, 0.143]} color={shade} />
      )}
      {(style === 'twintails' || style === 'ponytail') && (
        (style === 'twintails' ? [-1, 1] : [1]).map((side) => (
          <group key={side} position={[side * (style === 'twintails' ? 0.349 : 0.223), 1.224, -0.163]} rotation-z={side * 0.26}>
            <Part geometry={lockGeometry} position={[0.027 * side, -0.071, 0]} scale={[0.146, style === 'twintails' ? 0.322 : 0.404, 0.117]} color={hair} />
            <Part geometry={lockGeometry} position={[0.101 * side, -0.1, -0.04]} scale={[0.08, 0.264, 0.083]} color={shade} />
            <Part position={[0, 0.175, 0.012]} scale={[0.095, 0.041, 0.077]} color={accent} />
          </group>
        ))
      )}
      {[-1, 1].map((side) => (
        <Part
          key={side}
          geometry={lockGeometry}
          position={[side * 0.297, longSide ? 1.227 : 1.291, 0.08]}
          scale={[0.103, longSide ? 0.263 : 0.178, 0.131]}
          rotation={[0, side * 0.25, side * 0.16]}
          color={side === fringeSide ? shade : hair}
        />
      ))}
      <Part geometry={lockGeometry} position={[-0.153 * fringeSide, 1.441, 0.206]} scale={[0.121, 0.151, 0.091]} rotation={[0, -0.29 * fringeSide, -0.69 * fringeSide]} color={hair} />
      <Part geometry={lockGeometry} position={[0.018 * fringeSide, 1.472, 0.247]} scale={[0.12, 0.166, 0.081]} rotation={[0, 0.11 * fringeSide, 0.3 * fringeSide]} color={highlight} />
      <Part geometry={lockGeometry} position={[0.199 * fringeSide, 1.437, 0.205]} scale={[0.105, 0.151, 0.09]} rotation={[0, 0.27 * fringeSide, 0.37 * fringeSide]} color={hair} />
    </>
  );
}

interface CharacterModelProps {
  character: Character;
  preview?: boolean;
  headTilt?: number;
}

export function CharacterModel({ character, preview = false, headTilt = 0 }: CharacterModelProps) {
  const pose = useRef<Group>(null);
  const faceMaterial = useRef<MeshStandardMaterial>(null);
  const { skin, hair, outfit, accent, outfitCut } = character;
  const face = getCharacterFace(character);
  const closedFace = getCharacterFace(character, true);
  const [hairShadow, hairHighlight, clothShadow] = useMemo(() => [
    new Color(hair).lerp(new Color('#2f1c41'), 0.24).getStyle(),
    new Color(hair).lerp(new Color('#ffe5e1'), 0.08).getStyle(),
    new Color(outfit).lerp(new Color('#38203b'), 0.4).getStyle(),
  ], [hair, outfit]);

  useFrame(({ clock }) => {
    if (!pose.current) return;
    const time = clock.getElapsedTime();
    pose.current.position.y = Math.sin(time * 2) * 0.01;
    pose.current.rotation.z = Math.sin(time * 1.5) * 0.024;
    if (preview) pose.current.rotation.y = Math.sin(time * 0.9) * 0.24;
    if (faceMaterial.current) {
      const blinkTime = (time + character.id.charCodeAt(0) % 13 * 0.16) % 4.75;
      faceMaterial.current.map = blinkTime > 4.62 ? closedFace : face;
    }
  });

  const isJacket = outfitCut === 'jacket';
  const isSailor = outfitCut === 'sailor';
  return (
    <group ref={pose}>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Part geometry={limb} position={[side * 0.103, 0.24, 0]} scale={[0.065, 0.144, 0.063]} color={skin} />
          <Part geometry={limb} position={[side * 0.104, 0.144, 0]} scale={[0.069, isJacket ? 0.075 : 0.05, 0.07]} color={isJacket ? clothShadow : accent} />
          <Part position={[side * 0.104, 0.06, 0.042]} scale={[0.089, 0.062, 0.126]} rotation={[0, side * 0.14, 0]} color={clothShadow} />
          <Part geometry={shoe} position={[side * 0.104, 0.082, 0.074]} scale={[0.114, 0.022, 0.044]} rotation={[0, side * 0.14, 0]} color={accent} />
          <group position={[side * 0.203, 0.754, -0.011]} rotation-z={side * 0.29}>
            <Part geometry={limb} position={[0, -0.102, 0]} scale={[0.057, 0.15, 0.062]} color={skin} />
            <Part position={[0, -0.251, 0.012]} scale={[0.061, 0.073, 0.06]} color={skin} />
            <Part geometry={limb} position={[0, isJacket ? -0.103 : -0.041, 0]} scale={[0.09, isJacket ? 0.117 : 0.07, 0.088]} color={isSailor ? accent : outfit} />
            <Part geometry={limb} position={[0, isJacket ? -0.207 : -0.102, 0]} scale={[0.069, 0.018, 0.07]} color={isSailor ? outfit : accent} />
          </group>
        </group>
      ))}

      <Part geometry={skirt} position={[0, 0, 0]} scale={[isJacket ? 0.86 : 1, 1, 1]} color={isJacket ? clothShadow : outfit} />
      <Part geometry={trim} position={[0, 0, 0]} scale={[isJacket ? 0.86 : 1, 1, 1]} color={accent} />
      <Part geometry={bodice} position={[0, 0, 0]} color={outfit} />
      <Part geometry={limb} position={[0, 0.875, 0.004]} scale={[0.096, 0.053, 0.088]} color={skin} />
      {[-1, 1].map((side) => (
        <Part
          key={side}
          geometry={shoe}
          position={[side * (outfitCut === 'pinafore' ? 0.106 : 0.068), isJacket ? 0.714 : 0.758, 0.111]}
          scale={[isSailor ? 0.055 : 0.042, isSailor ? 0.124 : 0.173, 0.042]}
          rotation={[0, side * 0.18, -side * (isSailor ? 0.6 : 0.19)]}
          color={accent}
        />
      ))}
      <group position={[0, 0.701, 0.15]} scale={0.65}>
        <Bow color={isSailor ? clothShadow : accent} center={isSailor ? accent : clothShadow} />
      </group>
      <Part geometry={shoe} position={[0, 0.551, 0.127]} scale={[0.28, 0.031, 0.03]} color={clothShadow} />

      <group position={[0, 0.9, 0]} rotation-x={headTilt}>
        <group position={[0, -1.013, 0]} scale={[1.055, 1.015, 1]}>
          <mesh geometry={faceGeometry}>
            <meshStandardMaterial ref={faceMaterial} map={face} roughness={0.95} />
          </mesh>
          <Hair character={character} shade={hairShadow} highlight={hairHighlight} />
          <HeadAccessory {...character} hairShadow={hairShadow} />
        </group>
      </group>
    </group>
  );
}
