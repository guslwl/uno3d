import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { CylinderGeometry, Group, SphereGeometry, TorusGeometry } from 'three';
import type { Character } from '../game/characters';

type Point = [number, number, number];

const sphere = new SphereGeometry(1, 24, 16);
const skirt = new CylinderGeometry(0.18, 0.29, 0.25, 32);
const hem = new TorusGeometry(0.282, 0.014, 8, 32);

interface OvalProps {
  at: Point;
  size: Point;
  color: string;
  tilt?: number;
}

function Oval({ at, size, color, tilt = 0 }: OvalProps) {
  return (
    <mesh geometry={sphere} position={at} scale={size} rotation-z={tilt}>
      <meshStandardMaterial color={color} roughness={0.75} />
    </mesh>
  );
}

function Bow({ color }: { color: string }) {
  return (
    <>
      <Oval at={[-0.09, 0, 0]} size={[0.097, 0.057, 0.035]} color={color} tilt={0.3} />
      <Oval at={[0.09, 0, 0]} size={[0.097, 0.057, 0.035]} color={color} tilt={-0.3} />
      <Oval at={[0, 0, 0.031]} size={[0.043, 0.047, 0.03]} color={color} />
    </>
  );
}

function HeadAccessory({ accessory, accent, hair }: Character) {
  switch (accessory) {
    case 'cat':
      return (
        <>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 0.26, 1.59, -0.025]} rotation-z={-side * 0.24}>
              <mesh scale={[0.12, 0.14, 0.09]}>
                <coneGeometry args={[1, 2, 3]} />
                <meshStandardMaterial color={hair} />
              </mesh>
              <mesh position={[0, 0, 0.068]} scale={[0.071, 0.09, 0.03]}>
                <coneGeometry args={[1, 2, 3]} />
                <meshStandardMaterial color={accent} />
              </mesh>
            </group>
          ))}
        </>
      );
    case 'bunny':
      return (
        <>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 0.18, 1.73, -0.055]} rotation-z={-side * 0.24}>
              <Oval at={[0, 0, 0]} size={[0.08, 0.19, 0.058]} color={accent} />
              <Oval at={[0, 0.018, 0.046]} size={[0.038, 0.125, 0.024]} color="#ee8fae" />
            </group>
          ))}
        </>
      );
    case 'bow':
      return <group position={[-0.26, 1.48, 0.225]} rotation-z={0.36}><Bow color={accent} /></group>;
    case 'flower':
    case 'star':
      return (
        <group position={[-0.255, 1.45, 0.24]}>
          {[0, 1, 2, 3, 4].map((petal) => {
            const angle = petal * Math.PI * 2 / 5;
            return (
              <Oval
                key={petal}
                at={[Math.sin(angle) * 0.047, Math.cos(angle) * 0.047, 0]}
                size={accessory === 'star' ? [0.022, 0.06, 0.023] : [0.042, 0.048, 0.025]}
                tilt={-angle}
                color={accent}
              />
            );
          })}
          <Oval at={[0, 0, 0.02]} size={[0.033, 0.032, 0.021]} color="#ffbf5d" />
        </group>
      );
  }
}

function HairSilhouette({ hair, style, accent }: Character) {
  switch (style) {
    case 'twintails':
      return (
        <>
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 0.34, 1.30, -0.13]} rotation-z={side * 0.23}>
              <Oval at={[side * 0.055, -0.17, -0.03]} size={[0.146, 0.3, 0.15]} color={hair} />
              <Oval at={[0, 0.045, 0.035]} size={[0.088, 0.041, 0.087]} color={accent} />
            </group>
          ))}
        </>
      );
    case 'bun':
      return <Oval at={[0.17, 1.60, -0.18]} size={[0.185, 0.18, 0.17]} color={hair} />;
    case 'ponytail':
      return (
        <>
          <Oval at={[0.28, 1.11, -0.22]} size={[0.16, 0.38, 0.15]} color={hair} tilt={0.44} />
          <Oval at={[0.16, 1.40, -0.19]} size={[0.1, 0.054, 0.087]} color={accent} tilt={0.44} />
        </>
      );
    case 'long':
      return <Oval at={[0, 1.06, -0.17]} size={[0.34, 0.45, 0.195]} color={hair} />;
    case 'bob':
      return <Oval at={[0, 1.18, -0.1]} size={[0.344, 0.315, 0.243]} color={hair} />;
  }
}

export function CharacterModel({ character }: { character: Character }) {
  const pose = useRef<Group>(null);
  const { skin, hair, eyes, outfit, accent } = character;

  useFrame(({ clock }) => {
    if (!pose.current) return;
    const time = clock.getElapsedTime();
    pose.current.position.y = Math.sin(time * 2.2) * 0.012;
    pose.current.rotation.z = Math.sin(time * 1.55) * 0.029;
  });

  return (
    <group ref={pose}>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Oval at={[side * 0.103, 0.22, 0.005]} size={[0.075, 0.185, 0.08]} color={skin} />
          <Oval at={[side * 0.103, 0.109, 0.008]} size={[0.077, 0.085, 0.081]} color={accent} />
          <Oval at={[side * 0.105, 0.052, 0.061]} size={[0.092, 0.06, 0.133]} color={outfit} />
          <group position={[side * 0.202, 0.682, 0.015]} rotation-z={side * 0.36}>
            <Oval at={[0, 0, 0]} size={[0.083, 0.11, 0.088]} color={outfit} />
            <Oval at={[0, -0.138, 0.02]} size={[0.057, 0.105, 0.061]} color={skin} />
            <Oval at={[0, -0.21, 0.043]} size={[0.067, 0.064, 0.062]} color={skin} />
          </group>
        </group>
      ))}

      <mesh geometry={skirt} position={[0, 0.435, 0]} scale-z={0.76}>
        <meshStandardMaterial color={outfit} />
      </mesh>
      <mesh geometry={hem} position={[0, 0.323, 0]} rotation-x={Math.PI / 2} scale-y={0.76}>
        <meshStandardMaterial color={accent} />
      </mesh>
      <Oval at={[0, 0.63, 0]} size={[0.199, 0.226, 0.146]} color={outfit} />
      <Oval at={[0, 0.855, 0]} size={[0.091, 0.113, 0.081]} color={skin} />
      <group position={[0, 0.743, 0.132]} scale={0.54}>
        <Bow color={accent} />
      </group>
      <Oval at={[0, 0.608, 0.145]} size={[0.019, 0.019, 0.013]} color={accent} />

      <HairSilhouette {...character} />
      <Oval at={[0, 1.263, -0.048]} size={[0.356, 0.369, 0.315]} color={hair} />
      <Oval at={[0, 1.199, 0.053]} size={[0.31, 0.298, 0.258]} color={skin} />
      <Oval at={[-0.092, 1.45, 0.177]} size={[0.203, 0.115, 0.131]} color={hair} tilt={0.36} />
      <Oval at={[0.138, 1.436, 0.164]} size={[0.153, 0.096, 0.144]} color={hair} tilt={-0.58} />

      {[-1, 1].map((side) => (
        <group key={side}>
          <Oval at={[side * 0.289, 1.17, 0.052]} size={[0.051, 0.071, 0.05]} color={skin} />
          <Oval at={[side * 0.275, 1.335, 0.138]} size={[0.072, 0.176, 0.088]} color={hair} tilt={side * 0.18} />
          <group position={[side * 0.114, 1.217, 0.284]} rotation-y={side * 0.28}>
            <Oval at={[0, 0, 0]} size={[0.068, 0.088, 0.018]} color="#30223d" tilt={side * 0.1} />
            <Oval at={[0, -0.009, 0.013]} size={[0.059, 0.072, 0.014]} color="#fff7fa" />
            <Oval at={[0, -0.006, 0.024]} size={[0.041, 0.065, 0.014]} color={eyes} />
            <Oval at={[-0.015, 0.021, 0.036]} size={[0.019, 0.023, 0.008]} color="#ffffff" />
            <Oval at={[0.017, -0.031, 0.035]} size={[0.009, 0.009, 0.007]} color="#f8e9ff" />
          </group>
          <Oval at={[side * 0.183, 1.096, 0.245]} size={[0.045, 0.019, 0.016]} color="#ef8c9b" />
        </group>
      ))}

      <Oval at={[0, 1.115, 0.306]} size={[0.02, 0.016, 0.018]} color={skin} />
      <Oval at={[0, 1.056, 0.281]} size={[0.035, 0.025, 0.018]} color="#8d455d" />
      <Oval at={[0, 1.048, 0.296]} size={[0.02, 0.01, 0.006]} color="#ffa7b9" />
      <HeadAccessory {...character} />
    </group>
  );
}
