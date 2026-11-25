import { useMemo, useRef } from 'react';
import { useGameStore } from '../state/store';
import type { Theme } from '../themes/types';
import { Card3D } from './Card3D';
import {
  DRAW_PILE_POS,
  discardCardTransform,
  seatCardSpawn,
  type CardTransform,
} from './layout';

interface PilesProps {
  theme: Theme;
}

export function Piles({ theme }: PilesProps) {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const pendingEvents = useGameStore((s) => s.pendingEvents);
  const sendAction = useGameStore((s) => s.sendAction);

  const spawnMapRef = useRef<Map<string, CardTransform>>(new Map());

  const relativeSeatMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!view || !myId) return map;
    const myIdx = view.players.findIndex((p) => p.id === myId);
    const total = view.players.length;
    view.players.forEach((p, idx) => {
      const rel = myIdx === -1 ? idx : (idx - myIdx + total) % total;
      map.set(p.id, rel);
    });
    return map;
  }, [view, myId]);

  useMemo(() => {
    if (!view) return;
    const total = view.players.length;
    for (const item of pendingEvents) {
      if (item.event.type === 'play') {
        const cardId = item.event.card.id;
        if (!spawnMapRef.current.has(cardId)) {
          const rel = relativeSeatMap.get(item.event.playerId) ?? 0;
          spawnMapRef.current.set(cardId, seatCardSpawn(rel, total));
        }
      }
    }
  }, [pendingEvents, relativeSeatMap, view]);

  if (!view || !myId) return null;

  const isMyTurn = view.phase === 'playing' && view.turnPlayerId === myId;
  const canClickDraw =
    isMyTurn &&
    view.pendingDrawCardIds.length === 0 &&
    (view.drawCount > 0 || view.drawPenalty > 0);
  const drawStackCount = Math.min(5, Math.max(1, Math.ceil(view.drawCount / 16)));

  const handleDrawClick = () => {
    if (canClickDraw) {
      sendAction({ type: 'draw' });
    }
  };

  return (
    <group>
      {/* Draw pile */}
      {view.drawCount > 0 &&
        Array.from({ length: drawStackCount }).map((_, i) => {
          const isTop = i === drawStackCount - 1;
          return (
            <Card3D
              key={`draw-stack-${i}`}
              card={null}
              target={{
                position: [DRAW_PILE_POS[0], 0.015 + i * 0.015, DRAW_PILE_POS[2]],
                rotation: [-Math.PI / 2, 0, 0.05],
              }}
              theme={theme}
              hoverable={isTop && canClickDraw}
              highlight={isTop && canClickDraw}
              onClick={isTop ? handleDrawClick : undefined}
            />
          );
        })}

      {/* Discard pile */}
      {view.discardTop.map((card, i) => (
        <Card3D
          key={card.id}
          card={card}
          target={discardCardTransform(card.id, i)}
          spawnFrom={spawnMapRef.current.get(card.id)}
          theme={theme}
        />
      ))}
    </group>
  );
}
