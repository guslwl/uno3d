import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useGameStore } from '../state/store';
import { getTheme } from '../themes';
import { Hand } from './Hand';
import { Opponents } from './Opponents';
import { Piles } from './Piles';
import { TurnIndicator } from './TurnIndicator';

function ResponsiveCamera() {
  const { camera, size } = useThree();

  useFrame(() => {
    const aspect = size.width / Math.max(1, size.height);
    const pullBack = aspect < 1 ? (1 - aspect) * 4.8 : 0;
    camera.position.set(0, 6.5 + pullBack * 0.45, 7.0 + pullBack);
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
          </>
        )}
      </Canvas>
    </div>
  );
}
