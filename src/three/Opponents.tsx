import { Html } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import { useGameStore } from '../state/store';
import type { Theme } from '../themes/types';
import { Card3D } from './Card3D';
import {
  DRAW_FLIGHT_DURATION,
  computeSequentialDrawDelay,
  computeStaggerDelay,
} from './animMath';
import {
  DRAW_PILE_FACE_DOWN_TRANSFORM,
  opponentHandLayout,
  seatPosition,
  type CardTransform,
} from './layout';

interface OpponentsProps {
  theme: Theme;
}

interface OppSpawnMeta {
  from: CardTransform;
  delay: number;
  duration: number;
}

export function Opponents({ theme }: OpponentsProps) {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);

  const prevCountsRef = useRef<Map<string, number>>(new Map());
  const spawnMetaRef = useRef<Map<string, OppSpawnMeta>>(new Map());

  const myIdx = view ? view.players.findIndex((p) => p.id === myId) : -1;
  const total = view?.players.length ?? 0;
  const ordered = useMemo(() => {
    if (!view) return [];
    return myIdx === -1
      ? view.players
      : [...view.players.slice(myIdx), ...view.players.slice(0, myIdx)];
  }, [view, myIdx]);

  useMemo(() => {
    for (const player of ordered.slice(1)) {
      const prevCount = prevCountsRef.current.get(player.id) ?? 0;
      const added = Math.max(0, player.cardCount - prevCount);
      const isDeal = prevCount === 0;
      const duration = isDeal ? 0.46 : DRAW_FLIGHT_DURATION;
      for (let i = prevCount; i < player.cardCount; i++) {
        const key = `${player.id}-${i}`;
        if (!spawnMetaRef.current.has(key)) {
          const delay = isDeal
            ? computeStaggerDelay(i, added, 0.08, 0.6)
            : computeSequentialDrawDelay(i - prevCount, duration);
          spawnMetaRef.current.set(key, {
            from: DRAW_PILE_FACE_DOWN_TRANSFORM,
            delay,
            duration,
          });
        }
      }
    }
  }, [ordered]);

  useEffect(() => {
    const nextCounts = new Map<string, number>();
    for (const player of ordered.slice(1)) {
      nextCounts.set(player.id, player.cardCount);
    }
    prevCountsRef.current = nextCounts;

    for (const key of spawnMetaRef.current.keys()) {
      const dashIdx = key.lastIndexOf('-');
      if (dashIdx === -1) continue;
      const pid = key.slice(0, dashIdx);
      const idx = Number(key.slice(dashIdx + 1));
      const curCount = nextCounts.get(pid) ?? 0;
      if (idx >= curCount) {
        spawnMetaRef.current.delete(key);
      }
    }
  }, [ordered]);

  if (!view || !myId) return null;

  return (
    <group>
      {ordered.slice(1).map((player, offset) => {
        const relIndex = offset + 1;
        const transforms = opponentHandLayout(relIndex, total, player.cardCount);
        const [lx, , lz] = seatPosition(relIndex, total, 2.75, 2.35);
        const isTurn = view.phase === 'playing' && view.turnPlayerId === player.id;

        return (
          <group key={player.id}>
            {transforms.map((t, i) => {
              const key = `${player.id}-${i}`;
              const meta = spawnMetaRef.current.get(key);
              return (
                <Card3D
                  key={key}
                  card={null}
                  target={t}
                  spawnFrom={meta?.from ?? DRAW_PILE_FACE_DOWN_TRANSFORM}
                  spawnDelay={meta?.delay ?? 0}
                  flightDuration={meta?.duration ?? DRAW_FLIGHT_DURATION}
                  flightArc={0.68}
                  theme={theme}
                />
              );
            })}

            <Html position={[lx, 0.92, lz]} center distanceFactor={9}>
              <div className={`seat-tag ${isTurn ? 'seat-tag-turn' : ''}`}>
                <span>{player.name}</span>
                <span>({player.cardCount})</span>
                {player.unoCalled && player.cardCount <= 2 && (
                  <span className="seat-tag-uno">UNO</span>
                )}
                {player.connected === false && (
                  <span className="seat-tag-dc" title="Disconnected">
                    ⚡DC
                  </span>
                )}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
