import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playHoverSfx } from '../audio/sfx';
import { needsColorChoice } from '../game/deck';
import { canPlayNow } from '../game/rules';
import type { PlayerView } from '../game/types';
import { useGameStore } from '../state/store';
import type { Theme } from '../themes/types';
import { Card3D } from './Card3D';
import {
  DRAW_FLIGHT_DURATION,
  computeAdaptiveDrawDelay,
  computeStaggerDelay,
} from './animMath';
import { recordCardOrigin } from './cardOriginRegistry';
import { getCardTransfer, type HandTransfer } from './handTransfers';
import {
  DRAW_PILE_FACE_DOWN_TRANSFORM,
  handLayout,
  sortHand,
} from './layout';

interface HandProps {
  view: PlayerView;
  theme: Theme;
  flipTrigger?: number;
  transfer?: HandTransfer;
}

export function Hand({ view, theme, flipTrigger = 0, transfer }: HandProps) {
  const sendAction = useGameStore((s) => s.sendAction);
  const startPendingPlay = useGameStore((s) => s.startPendingPlay);

  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const prevIdsRef = useRef<Set<string>>(new Set());
  const spawnInfoRef = useRef<Map<string, { delay: number; duration: number }>>(new Map());

  const hand = useMemo(() => sortHand(view.me.hand), [view.me.hand]);
  const currentIds = useMemo(() => new Set(hand.map((c) => c.id)), [hand]);

  useMemo(() => {
    const newlyAdded = hand.filter((c) => !prevIdsRef.current.has(c.id));
    if (newlyAdded.length === 0) return;

    const isDeal = prevIdsRef.current.size === 0;
    newlyAdded.forEach((card, index) => {
      if (!spawnInfoRef.current.has(card.id)) {
        spawnInfoRef.current.set(card.id, {
          delay: isDeal
            ? computeStaggerDelay(index, newlyAdded.length, 0.085, 0.65)
            : computeAdaptiveDrawDelay(index, newlyAdded.length),
          duration: isDeal ? 0.48 : DRAW_FLIGHT_DURATION,
        });
      }
    });
  }, [hand]);

  useEffect(() => {
    prevIdsRef.current = currentIds;
    for (const key of spawnInfoRef.current.keys()) {
      if (!currentIds.has(key)) {
        spawnInfoRef.current.delete(key);
      }
    }
  }, [currentIds]);

  useEffect(() => {
    if (hoveredId !== null && !currentIds.has(hoveredId)) {
      setHoveredId(null);
    }
  }, [hoveredId, currentIds]);

  const handleHoverFactory = useCallback(
    (id: string, playable: boolean) => (isHovered: boolean) => {
      setHoveredId((prev) => {
        if (isHovered) return id;
        return prev === id ? null : prev;
      });
      if (isHovered && playable) {
        playHoverSfx();
      }
    },
    []
  );

  const myId = view.me.id;
  const mePlayer = view.players.find((p) => p.id === myId);
  if (mePlayer?.eliminated) return null;

  const isMyTurn = view.phase === 'playing' && view.turnPlayerId === myId &&
    !view.pendingSwapColor && !view.pendingNineRace;
  const hoveredIndex = hand.findIndex((card) => card.id === hoveredId);
  const transforms = handLayout(hand, hoveredIndex === -1 ? null : hoveredIndex);
  const activeOpponents = view.players.filter((p) => p.id !== myId && !p.eliminated);

  return (
    <group>
      {hand.map((card, i) => {
        const base = transforms[i]!;
        const playable =
          isMyTurn &&
          canPlayNow(card, {
            top: view.topCard,
            currentColor: view.currentColor,
            drawPenalty: view.drawPenalty,
            pendingDrawCardIds: view.pendingDrawCardIds,
            deckId: view.rules.deckId,
            drawPenaltyMin: view.drawPenaltyMin,
            strictStacking: view.rules.strictStacking,
            pendingRoulette: view.pendingRoulette,
          });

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

        const spawnMeta = spawnInfoRef.current.get(card.id);

        const handlePlay = () => {
          if (!playable) return;

          if (card.value === 'discardAll' && card.color !== null) {
            hand.forEach((c, idx) => {
              if (c.color === card.color) {
                const t = transforms[idx];
                if (t) {
                  recordCardOrigin(c.id, t);
                }
              }
            });
          }

          const willWin =
            hand.length === 1 ||
            (card.value === 'discardAll' &&
              card.color !== null &&
              hand.every((c) => c.color === card.color));

          const chooseColorAfterSwap = !willWin && view.rules.deckId === 'chaos' && card.value === 'wildSwap';
          const needColor = needsColorChoice(card, view.rules.deckId) && !chooseColorAfterSwap;
          const targetKind: 'swap' | 'draw2' | null =
            !willWin &&
            ((card.value === '7' && view.rules.sevenSwap) || card.value === 'wildSwap')
              ? 'swap'
              : !willWin && card.value === 'wildTargetDraw2'
                ? 'draw2'
                : null;
          const needTarget = targetKind !== null && activeOpponents.length > 0;
          const autoTargetId =
            needTarget && !chooseColorAfterSwap && activeOpponents.length === 1
              ? activeOpponents[0]!.id
              : undefined;

          if (needColor || (needTarget && !autoTargetId)) {
            startPendingPlay({
              cardId: card.id,
              needsColor: needColor,
              needsTarget: needTarget && !autoTargetId,
              targetKind,
              targetPlayerId: autoTargetId,
            });
          } else {
            sendAction({
              type: 'play',
              cardId: card.id,
              ...(targetKind === 'swap' && autoTargetId ? { swapTargetId: autoTargetId } : {}),
              ...(autoTargetId ? { targetPlayerId: autoTargetId } : {}),
            });
          }
        };

        return (
          <Card3D
            key={card.id}
            card={card}
            target={target}
            handTransfer={getCardTransfer(transfer, i, hand.length)}
            spawnFrom={spawnMeta ? DRAW_PILE_FACE_DOWN_TRANSFORM : undefined}
            spawnDelay={spawnMeta?.delay}
            flightDuration={spawnMeta?.duration}
            flightArc={0.82}
            theme={theme}
            side={view.activeSide}
            deckId={view.rules.deckId}
            flipTrigger={flipTrigger}
            flipDelay={0.14 + computeStaggerDelay(i, hand.length, 0.045, 0.36)}
            flipArc={0.44}
            hoverable={playable}
            hoverStyle={playable ? 'playable' : 'subtle'}
            highlight={playable}
            dimmed={isMyTurn && !playable}
            onClick={handlePlay}
            onHoverChange={handleHoverFactory(card.id, playable)}
          />
        );
      })}
    </group>
  );
}
