import { getCharacter } from '../game/characters';
import { CharacterModel } from './CharacterModel';

interface SeatCharacterProps {
  characterId: string;
  position: [number, number, number];
  scale: number;
  highlighted: boolean;
}

export function SeatCharacter({ characterId, position, scale, highlighted }: SeatCharacterProps) {
  const character = getCharacter(characterId);
  const yaw = Math.atan2(-position[0], 7 - position[2]);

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
      <CharacterModel character={character} />
    </group>
  );
}
