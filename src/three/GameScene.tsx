import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { COLOR_META } from '../game/colors';
import type { PlayerView } from '../game/types';
import { useGameStore } from '../state/store';
import { getTheme } from '../themes';
import { Hand } from './Hand';
import { Opponents } from './Opponents';
import { Piles } from './Piles';
import { SeatCharacter } from './SeatCharacter';
import { TableEffects } from './TableEffects';
import { TurnIndicator } from './TurnIndicator';
import { consumeCameraPunch, consumeCameraShake } from './cardOriginRegistry';
import { getHandTransfers } from './handTransfers';
import { LOCAL_HAND_CENTER } from './layout';

function ResponsiveCamera() {
  const { camera, size } = useThree();
  const basePosRef = useRef(new THREE.Vector3(0, 6.5, 7));
  const shakeRef = useRef(0);
  const punchRef = useRef(0);
  const lastFovRef = useRef(45);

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

    const punch = consumeCameraPunch();
    if (punch > 0) {
      punchRef.current = Math.min(7, Math.max(punchRef.current, punch));
    }
    punchRef.current = THREE.MathUtils.damp(punchRef.current, 0, 10, dt);

    if (camera instanceof THREE.PerspectiveCamera) {
      const nextFov = 45 - punchRef.current;
      if (Math.abs(nextFov - lastFovRef.current) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
        lastFovRef.current = nextFov;
      }
    }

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
  const myId = useGameStore((s) => s.myId);
  const pendingEvents = useGameStore((s) => s.pendingEvents);
  const themeId = useGameStore((s) => s.settings.themeId);
  const darkMode = useGameStore((s) => s.settings.darkMode);

  const [flipTrigger, setFlipTrigger] = useState(0);
  const lastFlipSeqRef = useRef(0);
  const lastTransferEventRef = useRef(0);
  const previousViewRef = useRef<PlayerView | null>(null);
  const transfers = useMemo(
    () => getHandTransfers(
      previousViewRef.current,
      view,
      pendingEvents.filter(({ seq }) => seq > lastTransferEventRef.current)
    ),
    [view, pendingEvents]
  );

  useLayoutEffect(() => {
    previousViewRef.current = view;
    lastTransferEventRef.current = pendingEvents.at(-1)?.seq ?? 0;
  }, [view, pendingEvents]);

  useEffect(() => {
    let flipped = false;
    for (const item of pendingEvents) {
      if (item.seq <= lastFlipSeqRef.current) continue;
      lastFlipSeqRef.current = item.seq;
      if (item.event.type === 'flip') {
        flipped = true;
      }
    }
    if (flipped) {
      setFlipTrigger((c) => c + 1);
    }
  }, [pendingEvents]);

  const theme = getTheme(themeId);
  const me = view?.players.find((p) => p.id === myId);
  const { Environment, Table } = theme;
  const flipDarkSide = screen === 'game' && view?.activeSide === 'dark';
  const activeColorHex =
    screen === 'game' && view
      ? view.rules.deckId === 'allWild'
        ? '#ffd166'
        : COLOR_META[view.currentColor].hex
      : undefined;

  return (
    <div className="scene-layer">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, toneMappingExposure: 1.12 }}
        camera={{ position: [0, 6.5, 7], fov: 45, near: 0.1, far: 100 }}
      >
        <ResponsiveCamera />
        <Environment darkMode={darkMode} flipDarkSide={flipDarkSide} />
        <Table
          darkMode={darkMode}
          flipDarkSide={flipDarkSide}
          activeColorHex={activeColorHex}
        />

        {screen === 'game' && view && (
          <>
            <Piles theme={theme} flipTrigger={flipTrigger} />
            <Hand view={view} theme={theme} flipTrigger={flipTrigger} transfer={transfers.get(view.me.id)} />
            <Opponents view={view} theme={theme} flipTrigger={flipTrigger} transfers={transfers} />
            {me && (
              <SeatCharacter
                characterId={me.characterId}
                position={[-2.42, 0.08, 2.48]}
                handCenter={LOCAL_HAND_CENTER}
                scale={0.69}
                highlighted={view.phase === 'playing' && view.turnPlayerId === me.id && !me.eliminated}
              />
            )}
            <TurnIndicator />
            <TableEffects />
          </>
        )}
      </Canvas>
    </div>
  );
}
