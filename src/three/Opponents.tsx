import { Html } from '@react-three/drei';
import { useGameStore } from '../state/store';
import type { Theme } from '../themes/types';
import { Card3D } from './Card3D';
import { DRAW_PILE_TRANSFORM, opponentHandLayout, seatPosition } from './layout';

interface OpponentsProps {
  theme: Theme;
}

export function Opponents({ theme }: OpponentsProps) {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);

  if (!view || !myId) return null;

  const myIdx = view.players.findIndex((p) => p.id === myId);
  const total = view.players.length;
  const ordered =
    myIdx === -1
      ? view.players
      : [...view.players.slice(myIdx), ...view.players.slice(0, myIdx)];

  return (
    <group>
      {ordered.slice(1).map((player, offset) => {
        const relIndex = offset + 1;
        const transforms = opponentHandLayout(relIndex, total, player.cardCount);
        const [lx, , lz] = seatPosition(relIndex, total, 2.75, 2.35);
        const isTurn = view.phase === 'playing' && view.turnPlayerId === player.id;

        return (
          <group key={player.id}>
            {transforms.map((t, i) => (
              <Card3D
                key={`${player.id}-${i}`}
                card={null}
                target={t}
                spawnFrom={DRAW_PILE_TRANSFORM}
                theme={theme}
              />
            ))}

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
