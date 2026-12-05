import { getCharacter } from '../game/characters';
import { CharacterModel } from './CharacterModel';

interface SeatCharacterProps {
  characterId: string;
  position: [number, number, number];
  handCenter: [number, number, number];
  scale: number;
  highlighted: boolean;
}

export function SeatCharacter({ characterId, position, handCenter, scale, highlighted }: SeatCharacterProps) {
  const character = getCharacter(characterId);
  const dx = handCenter[0] - position[0];
  const dz = handCenter[2] - position[2];
  const yaw = Math.atan2(dx, dz);
  const eyeHeight = position[1] + 1.15 * scale;
  const headTilt = Math.min(0.36, Math.max(-0.12, Math.atan2(
    eyeHeight - handCenter[1],
    Math.hypot(dx, dz)
  )));

  return (
    <group position={position} scale={scale} rotation-y={yaw}>
      <mesh position={[0, -0.04, 0]}>
        <cylinderGeometry args={[0.408, 0.446, 0.073, 12]} />
        <meshStandardMaterial
          color={highlighted ? '#ffd166' : character.outfit}
          emissive={highlighted ? '#f7aa39' : '#000000'}
          emissiveIntensity={0.35}
          roughness={0.72}
        />
      </mesh>
      <CharacterModel character={character} headTilt={headTilt} />
    </group>
  );
}
