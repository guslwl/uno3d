import { useEffect, useMemo, useRef } from 'react';
import { isWild } from '../game/deck';
import { canPlay } from '../game/rules';
import { useGameStore } from '../state/store';
import type { Theme } from '../themes/types';
import { Card3D } from './Card3D';
import { DRAW_PILE_TRANSFORM, handLayout } from './layout';

interface HandProps {
  theme: Theme;
}

export function Hand({ theme }: HandProps) {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const sendAction = useGameStore((s) => s.sendAction);
  const openWildPicker = useGameStore((s) => s.openWildPicker);

  const prevIdsRef = useRef<Set<string>>(new Set());

  const hand = view?.me.hand ?? [];
  const currentIds = useMemo(() => new Set(hand.map((c) => c.id)), [hand]);
  const newlyAddedIds = useMemo(() => {
    const added = new Set<string>();
    if (prevIdsRef.current.size > 0) {
      for (const c of hand) {
        if (!prevIdsRef.current.has(c.id)) {
          added.add(c.id);
        }
      }
    }
    return added;
  }, [hand]);

  useEffect(() => {
    prevIdsRef.current = currentIds;
  }, [currentIds]);

  if (!view || !myId) return null;

  const isMyTurn = view.phase === 'playing' && view.turnPlayerId === myId;
  const transforms = handLayout(hand.length);

  return (
    <group>
      {hand.map((card, i) => {
        const base = transforms[i]!;
        let playable = false;
        if (isMyTurn) {
          if (view.pendingDrawCardId) {
            playable = view.pendingDrawCardId === card.id;
          } else {
            playable = canPlay(card, view.topCard, view.currentColor);
          }
        }

        const target = playable
          ? {
              position: [base.position[0], base.position[1] + 0.08, base.position[2]] as [
                number,
                number,
                number,
              ],
              rotation: base.rotation,
            }
          : base;

        const handlePlay = () => {
          if (!playable) return;
          if (isWild(card)) {
            openWildPicker(card.id);
          } else {
            sendAction({ type: 'play', cardId: card.id });
          }
        };

        return (
          <Card3D
            key={card.id}
            card={card}
            target={target}
            spawnFrom={newlyAddedIds.has(card.id) ? DRAW_PILE_TRANSFORM : undefined}
            theme={theme}
            hoverable={playable}
            highlight={playable}
            dimmed={isMyTurn && !playable}
            onClick={handlePlay}
          />
        );
      })}
    </group>
  );
}
