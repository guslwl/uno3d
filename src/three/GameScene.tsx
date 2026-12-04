import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../state/store';
import { getTheme } from '../themes';
import { Hand } from './Hand';
import { Opponents } from './Opponents';
import { Piles } from './Piles';
import { TableEffects } from './TableEffects';
import { TurnIndicator } from './TurnIndicator';
import { consumeCameraShake } from './cardOriginRegistry';

function ResponsiveCamera() {
  const { camera, size } = useThree();
  const basePosRef = useRef(new THREE.Vector3(0, 6.5, 7));
  const shakeRef = useRef(0);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const aspect = size.width / Math.max(1, size.height);
    const pullBack = aspect < 1 ? (1 - aspect) * 4.8 : 0;

    const targetX = 0;
    const targetY = 6.5 + pullBack * 0.45;
    const targetZ = 7.0 + pullBack;

    basePosRef.current.x = THREE.MathUtils.damp(basePosRef.current.x, targetX, 8, dt);
    basePosRef.current.y = THREE.MathUtils.damp(basePosRef.current.y, targetY, 8, dt);
    basePosRef.current.z = THREE.MathUtils.damp(basePosRef.current.z, targetZ, 8, dt);

    const impulse = consumeCameraShake();
    if (impulse > 0) {
      shakeRef.current = Math.min(0.45, Math.max(shakeRef.current, impulse));
    }
    shakeRef.current = THREE.MathUtils.damp(shakeRef.current, 0, 14, dt);

    const t = clock.getElapsedTime();
    const ox = shakeRef.current > 0.002 ? Math.sin(t * 58) * shakeRef.current : 0;
    const oy = shakeRef.current > 0.002 ? Math.cos(t * 71) * shakeRef.current * 0.7 : 0;

    camera.position.set(basePosRef.current.x + ox, basePosRef.current.y + oy, basePosRef.current.z);
    camera.lookAt(0, 0.1, 0.25);
  });

  return null;
}

export function GameScene() {
  const screen = useGameStore((s) => s.screen);
  const view = useGameStore((s) => s.view);
  const themeId = useGameStore((s) => s.settings.themeId);

  const theme = getTheme(themeId);
  const { Environment, Table } = theme;

  return (
    <div className="scene-layer">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 6.5, 7], fov: 45, near: 0.1, far: 100 }}
      >
        <ResponsiveCamera />
        <Environment />
        <Table />

        {screen === 'game' && view && (
          <>
            <Piles theme={theme} />
            <Hand theme={theme} />
            <Opponents theme={theme} />
            <TurnIndicator />
            <TableEffects />
          </>
        )}
      </Canvas>
    </div>
  );
}
