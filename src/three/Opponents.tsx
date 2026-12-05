import { Html } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import type { PlayerView } from '../game/types';
import type { Theme } from '../themes/types';
import { getAvatarStyle } from '../ui/avatars';
import { Card3D } from './Card3D';
import { SeatCharacter } from './SeatCharacter';
import { getCardTransfer, type HandTransfer } from './handTransfers';
import {
  DRAW_FLIGHT_DURATION,
  computeAdaptiveDrawDelay,
  computeStaggerDelay,
} from './animMath';
import {
  DRAW_PILE_FACE_DOWN_TRANSFORM,
  opponentHandCenter,
  opponentHandLayout,
  seatPosition,
  type CardTransform,
} from './layout';

interface OpponentsProps {
  view: PlayerView;
  theme: Theme;
  flipTrigger?: number;
  transfers: ReadonlyMap<string, HandTransfer>;
}

interface OppSpawnMeta {
  from: CardTransform;
  delay: number;
  duration: number;
}

export function Opponents({ view, theme, flipTrigger = 0, transfers }: OpponentsProps) {
  const prevCountsRef = useRef<Map<string, number>>(new Map());
  const spawnMetaRef = useRef<Map<string, OppSpawnMeta>>(new Map());

  const myIdx = view.players.findIndex((p) => p.id === view.me.id);
  const total = view.players.length;
  const ordered = useMemo(() => {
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
            : computeAdaptiveDrawDelay(i - prevCount, added);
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

  const mercyLimit = view.rules.mercyLimit;

  return (
    <group>
      {ordered.slice(1).map((player, offset) => {
        const relIndex = offset + 1;
        const transforms = opponentHandLayout(relIndex, total, player.cardCount);
        const [lx, , lz] = seatPosition(relIndex, total, 2.94, 2.55);
        const isTurn =
          view.phase === 'playing' && view.turnPlayerId === player.id && !player.eliminated;
        const inMercyDanger =
          !player.eliminated && mercyLimit > 0 && player.cardCount >= mercyLimit - 5;
        const avatar = getAvatarStyle(player.name, player.id);
        const transfer = transfers.get(player.id);

        return (
          <group key={player.id}>
            {!player.eliminated &&
              transforms.map((t, i) => {
                const key = `${player.id}-${i}`;
                const meta = spawnMetaRef.current.get(key);
                return (
                  <Card3D
                    key={key}
                    card={null}
                    target={t}
                    handTransfer={getCardTransfer(transfer, i, transforms.length)}
                    spawnFrom={meta?.from ?? DRAW_PILE_FACE_DOWN_TRANSFORM}
                    spawnDelay={meta?.delay ?? 0}
                    flightDuration={meta?.duration ?? DRAW_FLIGHT_DURATION}
                    flightArc={0.68}
                    theme={theme}
                    side={view.activeSide}
                    deckId={view.rules.deckId}
                    flipTrigger={flipTrigger}
                    flipDelay={
                      0.18 +
                      offset * 0.07 +
                      computeStaggerDelay(i, player.cardCount, 0.025, 0.22)
                    }
                    flipArc={0.34}
                  />
                );
              })}

            <SeatCharacter
              characterId={player.characterId}
              position={[lx, 0.08, lz]}
              handCenter={opponentHandCenter(relIndex, total)}
              scale={total > 5 ? 0.78 : 0.91}
              highlighted={isTurn}
            />

            <Html position={[lx, total > 5 ? 1.69 : 1.93, lz]} center distanceFactor={9}>
              <div
                className={`seat-tag ${isTurn ? 'seat-tag-turn' : ''} ${
                  player.eliminated ? 'seat-tag-eliminated' : ''
                } ${inMercyDanger ? 'seat-tag-danger' : ''}`}
              >
                <span
                  className="avatar-badge avatar-badge-sm"
                  style={{ background: avatar.bg, borderColor: isTurn ? '#ffd166' : avatar.ring }}
                >
                  {avatar.initials}
                </span>
                <span className="seat-tag-name">{player.name}</span>
                {player.eliminated ? (
                  <span className="seat-tag-out">OUT</span>
                ) : (
                  <span className="seat-tag-count">
                    {mercyLimit > 0 ? `${player.cardCount}/${mercyLimit}` : player.cardCount}
                  </span>
                )}
                {!player.eliminated && player.unoCalled && player.cardCount <= 2 && (
                  <span className="seat-tag-uno">UNO!</span>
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
