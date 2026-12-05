import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { canPlayNow } from '../game/rules';
import { useGameStore } from '../state/store';
import type { Theme } from '../themes/types';
import { Card3D } from './Card3D';
import {
  DRAW_FLIGHT_DURATION,
  computeAdaptiveDrawDelay,
  getCardFlightProfile,
} from './animMath';
import { consumeCardOrigin } from './cardOriginRegistry';
import {
  DRAW_PILE_POS,
  discardCardTransform,
  seatCardSpawn,
  type CardTransform,
} from './layout';

interface PilesProps {
  theme: Theme;
  flipTrigger?: number;
}

interface DiscardFlightMeta {
  from: CardTransform;
  delay: number;
  duration: number;
  arc: number;
  landPop: number;
  spinZ: number;
  slam: boolean;
}

export function Piles({ theme, flipTrigger = 0 }: PilesProps) {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const pendingEvents = useGameStore((s) => s.pendingEvents);
  const sendAction = useGameStore((s) => s.sendAction);

  const spawnMapRef = useRef<Map<string, DiscardFlightMeta>>(new Map());
  const deckGroupRef = useRef<THREE.Group>(null);
  const lastSeqRef = useRef(0);
  const clockRef = useRef(0);
  const drawBouncesRef = useRef<number[]>([]);
  const shuffleTimerRef = useRef(0);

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
          const exactHandOrigin = consumeCardOrigin(cardId);
          const rel = relativeSeatMap.get(item.event.playerId) ?? 0;
          const profile = getCardFlightProfile(item.event.card.value);
          spawnMapRef.current.set(cardId, {
            from: exactHandOrigin ?? seatCardSpawn(rel, total),
            delay: 0,
            duration: profile.duration,
            arc: profile.arc,
            landPop: profile.landPop,
            spinZ: profile.spinZ,
            slam: profile.slam,
          });
        }
      } else if (item.event.type === 'discardAll') {
        const { cardIds, playerId } = item.event;
        const rel = relativeSeatMap.get(playerId) ?? 0;
        cardIds.forEach((cid, idx) => {
          const isLast = idx === cardIds.length - 1;
          const existing = spawnMapRef.current.get(cid);
          const origin =
            consumeCardOrigin(cid) ?? existing?.from ?? seatCardSpawn(rel, total);
          spawnMapRef.current.set(cid, {
            from: origin,
            delay: idx * 0.065,
            duration: isLast ? 0.44 : 0.34,
            arc: isLast ? 1.25 : 0.92,
            landPop: isLast ? 0.22 : 0.12,
            spinZ: 0,
            slam: isLast,
          });
        });
      }
    }
  }, [pendingEvents, relativeSeatMap, view]);

  useEffect(() => {
    for (const item of pendingEvents) {
      if (item.seq <= lastSeqRef.current) continue;
      lastSeqRef.current = item.seq;

      if (item.event.type === 'draw') {
        const bounces = Math.min(item.event.count, 20);
        const now = clockRef.current;
        for (let i = 0; i < bounces; i++) {
          drawBouncesRef.current.push(now + computeAdaptiveDrawDelay(i, bounces));
        }
      } else if (item.event.type === 'reshuffle') {
        shuffleTimerRef.current = 0.5;
      }
    }
  }, [pendingEvents]);

  const mePlayer = view && myId ? view.players.find((p) => p.id === myId) : undefined;
  const isEliminated = Boolean(mePlayer?.eliminated);
  const isMyTurn = Boolean(
    view && myId && !isEliminated && view.phase === 'playing' &&
      view.turnPlayerId === myId && !view.pendingSwapColor && !view.pendingNineRace
  );
  const canClickDraw = Boolean(
    view &&
      isMyTurn &&
      view.pendingRoulette === null &&
      view.pendingDrawCardIds.length === 0 &&
      (view.drawCount > 0 || view.drawPenalty > 0)
  );
  const hasAnyPlayable = Boolean(
    view &&
      isMyTurn &&
      view.me.hand.some((c) =>
        canPlayNow(c, {
          top: view.topCard,
          currentColor: view.currentColor,
          drawPenalty: view.drawPenalty,
          pendingDrawCardIds: view.pendingDrawCardIds,
          deckId: view.rules.deckId,
          drawPenaltyMin: view.drawPenaltyMin,
          strictStacking: view.rules.strictStacking,
          pendingRoulette: view.pendingRoulette,
        })
      )
  );
  const shouldInviteDraw = Boolean(
    view && canClickDraw && (!hasAnyPlayable || view.drawPenalty > 0)
  );

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const t = clock.getElapsedTime();
    clockRef.current = t;

    const dg = deckGroupRef.current;
    if (!dg) return;

    let dipY = 0;
    const remaining: number[] = [];
    for (const triggerTime of drawBouncesRef.current) {
      const age = t - triggerTime;
      if (age < 0) {
        remaining.push(triggerTime);
      } else if (age < 0.14) {
        dipY -= Math.sin((age / 0.14) * Math.PI) * 0.025;
        remaining.push(triggerTime);
      }
    }
    drawBouncesRef.current = remaining;

    let wobbleX = 0;
    let wobbleRotZ = 0;
    if (shuffleTimerRef.current > 0) {
      shuffleTimerRef.current = Math.max(0, shuffleTimerRef.current - dt);
      const p = shuffleTimerRef.current / 0.5;
      wobbleX = Math.sin(t * 42) * 0.06 * p;
      wobbleRotZ = Math.sin(t * 36) * 0.14 * p;
      dipY += Math.abs(Math.sin(t * 22)) * 0.06 * p;
    }

    const inviteBob = shouldInviteDraw ? Math.sin(t * 4.2) * 0.024 + 0.024 : 0;

    dg.position.x = wobbleX;
    dg.position.y = dipY + inviteBob;
    dg.rotation.z = wobbleRotZ;
  });

  if (!view || !myId) return null;

  const canCallUno =
    view.phase === 'playing' &&
    !isEliminated &&
    !view.pendingSwapColor &&
    !view.pendingNineRace &&
    view.me.hand.length > 0 &&
    view.me.hand.length <= 2 &&
    !mePlayer?.unoCalled;
  const canPass = isMyTurn && view.pendingDrawCardIds.length > 0 && view.pendingRoulette === null;
  const drawStackCount = Math.min(5, Math.max(1, Math.ceil(view.drawCount / 16)));

  const handleDrawClick = () => {
    if (canClickDraw) {
      sendAction({ type: 'draw' });
    }
  };

  return (
    <group>
      {/* Draw pile */}
      <group ref={deckGroupRef}>
        {view.drawCount > 0 ? (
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
                side={view.activeSide}
                deckId={view.rules.deckId}
                flipTrigger={flipTrigger}
                flipDelay={0.1 + i * 0.02}
                hoverable={isTop && canClickDraw}
                hoverStyle={isTop && canClickDraw ? 'subtle' : 'none'}
                highlight={isTop && canClickDraw}
                onClick={isTop ? handleDrawClick : undefined}
              />
            );
          })
        ) : canClickDraw ? (
          <Card3D
            key="draw-stack-empty"
            card={null}
            target={{
              position: [DRAW_PILE_POS[0], 0.015, DRAW_PILE_POS[2]],
              rotation: [-Math.PI / 2, 0, 0.05],
            }}
            theme={theme}
            side={view.activeSide}
            deckId={view.rules.deckId}
            flipTrigger={flipTrigger}
            flipDelay={0.1}
            hoverable
            hoverStyle="subtle"
            highlight
            onClick={handleDrawClick}
          />
        ) : null}
      </group>

      {/* Discard pile */}
      {view.discardTop.map((card, i) => {
        const meta = spawnMapRef.current.get(card.id);
        return (
          <Card3D
            key={card.id}
            card={card}
            target={discardCardTransform(card.id, i)}
            spawnFrom={meta?.from}
            spawnDelay={meta?.delay ?? 0}
            flightDuration={meta?.duration ?? DRAW_FLIGHT_DURATION}
            flightArc={meta?.arc ?? 0.78}
            landPop={meta?.landPop ?? 0.1}
            flightSpinZ={meta?.spinZ ?? 0}
            flightSlam={meta?.slam ?? false}
            theme={theme}
            side={view.activeSide}
            deckId={view.rules.deckId}
            flipTrigger={flipTrigger}
            flipDelay={0.04 + i * 0.015}
          />
        );
      })}

      {/* Stylized UNO call button beside the deck (visible only when needed) */}
      {canCallUno && (
        <Html
          position={[DRAW_PILE_POS[0] - 0.65, 0.22, DRAW_PILE_POS[2] + 0.76]}
          center
          distanceFactor={8.5}
          zIndexRange={[15, 15]}
        >
          <button
            type="button"
            className="uno-table-btn"
            onClick={() => sendAction({ type: 'callUno' })}
            aria-label="Call UNO!"
          >
            <span className="uno-table-btn-gloss" aria-hidden="true" />
            <span className="uno-table-btn-text">UNO</span>
          </button>
        </Html>
      )}

      {/* Pass Turn button centered near the table action area (visible only when needed) */}
      {canPass && (
        <Html
          position={[0, 0.22, 0.72]}
          center
          distanceFactor={8.5}
          zIndexRange={[15, 15]}
        >
          <button
            type="button"
            className="pass-table-btn"
            onClick={() => sendAction({ type: 'pass' })}
          >
            Pass Turn
          </button>
        </Html>
      )}
    </group>
  );
}
