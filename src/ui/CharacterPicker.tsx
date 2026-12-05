import { Canvas } from '@react-three/fiber';
import type { CSSProperties } from 'react';
import { CHARACTERS, getCharacter } from '../game/characters';
import { CharacterModel } from '../three/CharacterModel';

interface CharacterPickerProps {
  value: string;
  onChange: (id: string) => void;
  disabled: boolean;
}

export function CharacterPicker({ value, onChange, disabled }: CharacterPickerProps) {
  const selected = getCharacter(value);

  return (
    <fieldset className="character-picker" disabled={disabled}>
      <legend className="field-label">Choose your character</legend>
      <div className="character-picker-body">
        <div
          className="character-preview"
          style={{ '--character-accent': selected.accent } as CSSProperties}
        >
          <div className="character-preview-canvas" aria-hidden="true">
            <Canvas
              orthographic
              dpr={[1, 1.5]}
              camera={{ position: [1.35, 0.95, 5], zoom: 62, near: 0.1, far: 20 }}
            >
              <ambientLight intensity={1.4} />
              <directionalLight position={[2, 4, 5]} intensity={2.4} color="#fff0ee" />
              <directionalLight position={[-2, 2, -3]} intensity={2} color="#d4daff" />
              <group position={[0, -0.94, 0]}>
                <CharacterModel character={selected} preview />
                <mesh position={[0, -0.048, 0]}>
                  <cylinderGeometry args={[0.54, 0.57, 0.075, 12]} />
                  <meshStandardMaterial color={selected.accent} roughness={0.64} />
                </mesh>
                <mesh position={[0, -0.008, 0]} rotation-x={-Math.PI / 2}>
                  <circleGeometry args={[0.31, 32]} />
                  <meshBasicMaterial color="#51344d" transparent opacity={0.14} depthWrite={false} />
                </mesh>
              </group>
            </Canvas>
          </div>
          <span className="character-preview-name">{selected.name}</span>
        </div>
        <div className="character-options">
          {CHARACTERS.map((character) => (
            <label className="character-choice" key={character.id}>
              <input
                type="radio"
                name="character"
                value={character.id}
                checked={character.id === selected.id}
                onChange={() => onChange(character.id)}
              />
              <span className="character-choice-tile">
                <span
                  className="character-swatch"
                  style={{
                    '--character-hair': character.hair,
                    '--character-outfit': character.outfit,
                    '--character-accent': character.accent,
                  } as CSSProperties}
                  aria-hidden="true"
                />
                {character.name}
              </span>
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
