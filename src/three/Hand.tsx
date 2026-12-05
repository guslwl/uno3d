import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playHoverSfx } from '../audio/sfx';
import { needsColorChoice } from '../game/deck';
import { canPlayNow } from '../game/rules';
import { useGameStore } from '../state/store';
import type { Theme } from '../themes/types';
import { Card3D } from './Card3D';
import {
  DRAW_FLIGHT_DURATION,
  computeAdaptiveDrawDelay,
  computeStaggerDelay,
} from './animMath';
import { recordCardOrigin } from './cardOriginRegistry';
import {
  DRAW_PILE_FACE_DOWN_TRANSFORM,
  handLayout,
  seatCardSpawn,
  sortHand,
  type CardTransform,
} from './layout';

interface HandProps {
  theme: Theme;
  flipTrigger?: number;
}

interface SpawnMeta {
  from: CardTransform;
  delay: number;
  arc: number;
  duration: number;
}

export function Hand({ theme, flipTrigger = 0 }: HandProps) {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const pendingEvents = useGameStore((s) => s.pendingEvents);
  const sendAction = useGameStore((s) => s.sendAction);
  const startPendingPlay = useGameStore((s) => s.startPendingPlay);

  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const prevIdsRef = useRef<Set<string>>(new Set());
  const lastSeenSeqRef = useRef(0);
  const spawnInfoRef = useRef<Map<string, SpawnMeta>>(new Map());

  const hand = useMemo(() => sortHand(view?.me.hand ?? []), [view?.me.hand]);
  const currentIds = useMemo(() => new Set(hand.map((c) => c.id)), [hand]);

  useMemo(() => {
    const newlyAdded = hand.filter((c) => !prevIdsRef.current.has(c.id));
    if (newlyAdded.length === 0) return;

    const total = view?.players.length ?? 2;
    const myIdx = view ? view.players.findIndex((p) => p.id === myId) : -1;

    let originFrom: CardTransform = DRAW_PILE_FACE_DOWN_TRANSFORM;
    let arc = 0.82;
    let duration = DRAW_FLIGHT_DURATION;
    const isDeal = prevIdsRef.current.size === 0;
    let isTransfer = false;

    if (view && myId && !isDeal) {
      const recent = pendingEvents.filter((item) => item.seq > lastSeenSeqRef.current);
      const swapEv = recent.find(
        (item) =>
          item.event.type === 'swap' &&
          (item.event.playerId === myId || item.event.targetId === myId)
      );
      const rotateEv = recent.find((item) => item.event.type === 'rotate');

      if (swapEv && swapEv.event.type === 'swap') {
        const otherId =
          swapEv.event.playerId === myId ? swapEv.event.targetId : swapEv.event.playerId;
        const otherIdx = view.players.findIndex((p) => p.id === otherId);
        const relIdx =
          myIdx !== -1 && otherIdx !== -1 ? (otherIdx - myIdx + total) % total : 1;
        originFrom = seatCardSpawn(relIdx, total);
        arc = 0.85;
        duration = 0.48;
        isTransfer = true;
      } else if (rotateEv && rotateEv.event.type === 'rotate') {
        const sourceRelIdx = (-rotateEv.event.direction + total) % total;
        originFrom = seatCardSpawn(sourceRelIdx, total);
        arc = 0.85;
        duration = 0.48;
        isTransfer = true;
      }
    }

    if (isDeal) {
      duration = 0.48;
    }

    newlyAdded.forEach((c, idx) => {
      if (!spawnInfoRef.current.has(c.id)) {
        const delay = isDeal
          ? computeStaggerDelay(idx, newlyAdded.length, 0.085, 0.65)
          : isTransfer
            ? computeStaggerDelay(idx, newlyAdded.length, 0.06, 0.4)
            : computeAdaptiveDrawDelay(idx, newlyAdded.length);
        spawnInfoRef.current.set(c.id, {
          from: originFrom,
          delay,
          arc,
          duration,
        });
      }
    });
  }, [hand, pendingEvents, view, myId]);

  useEffect(() => {
    prevIdsRef.current = currentIds;
    for (const key of spawnInfoRef.current.keys()) {
      if (!currentIds.has(key)) {
        spawnInfoRef.current.delete(key);
      }
    }
    const latestSeq = pendingEvents[pendingEvents.length - 1]?.seq ?? 0;
    if (latestSeq > lastSeenSeqRef.current) {
      lastSeenSeqRef.current = latestSeq;
    }
  }, [currentIds, pendingEvents]);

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

  if (!view || !myId) return null;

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
            spawnFrom={spawnMeta?.from}
            spawnDelay={spawnMeta?.delay}
            flightDuration={spawnMeta?.duration}
            flightArc={spawnMeta?.arc}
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
