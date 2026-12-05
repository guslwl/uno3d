import type { PlayerView } from '../game/types';
import type { QueuedEvent } from '../state/store';
import { computeStaggerDelay } from './animMath';
import { handLayout, opponentHandLayout, seatAngle, sortHand, type CardTransform } from './layout';

export interface HandTransfer {
  seq: number;
  origins: CardTransform[];
  startAngle: number;
  sweep: number;
  lane: number;
}

export interface CardTransfer {
  seq: number;
  from: CardTransform;
  startAngle: number;
  sweep: number;
  lane: number;
  delay: number;
  duration: number;
}

const FULL_TURN = Math.PI * 2;
const mod = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;

export function getHandTransfers(
  previous: PlayerView | null,
  view: PlayerView | null,
  events: readonly QueuedEvent[]
): ReadonlyMap<string, HandTransfer> {
  const transfers = new Map<string, HandTransfer>();
  const newestFirst = [...events].reverse();
  const trigger = newestFirst.find(({ event }) => event.type === 'swap' || event.type === 'rotate');
  if (!previous || !view || !trigger) return transfers;

  const { event, seq } = trigger;
  const total = view.players.length;
  const myIndex = view.players.findIndex((p) => p.id === view.me.id);
  if (myIndex === -1 || total < 2) return transfers;

  const played = newestFirst.find((item) => item.seq < seq && item.event.type === 'play')?.event;

  const addTransfer = (sourceId: string, targetId: string, direction?: 1 | -1) => {
    const sourceIndex = view.players.findIndex((p) => p.id === sourceId);
    const targetIndex = view.players.findIndex((p) => p.id === targetId);
    if (sourceIndex === -1 || targetIndex === -1) return;
    const sourceSeat = mod(sourceIndex - myIndex, total);
    const targetSeat = mod(targetIndex - myIndex, total);
    const count = view.players[targetIndex]!.cardCount;
    const sourcePlayed = played?.type === 'play' && played.playerId === sourceId;
    const forward = mod(targetSeat - sourceSeat, total);
    const signedSeats = direction === -1 || (direction === undefined && forward > total / 2)
      ? forward - total
      : forward;

    let origins: CardTransform[];
    if (sourceId === view.me.id) {
      const hand = sortHand(previous.me.hand);
      origins = handLayout(hand).filter((_, i) => !sourcePlayed || hand[i]!.id !== played.card.id);
    } else {
      // The opponent's played card already animates to the discard pile from this fan.
      origins = opponentHandLayout(sourceSeat, total, count + Number(sourcePlayed)).slice(0, count);
    }

    transfers.set(targetId, {
      seq,
      origins,
      startAngle: seatAngle(sourceSeat, total),
      sweep: signedSeats * FULL_TURN / total,
      lane: event.type === 'swap' && forward !== total / 2 ? Math.sign(signedSeats) * 0.24 : 0,
    });
  };

  if (event.type === 'swap') {
    addTransfer(event.playerId, event.targetId);
    addTransfer(event.targetId, event.playerId);
  } else if (event.type === 'rotate') {
    const active = view.players.filter((p) => !p.eliminated);
    for (const [index, player] of active.entries()) {
      const target = active[mod(index + event.direction, active.length)]!;
      addTransfer(player.id, target.id, event.direction);
    }
  }

  return transfers;
}

export function getCardTransfer(
  hand: HandTransfer | undefined,
  index: number,
  count: number
): CardTransfer | undefined {
  const from = hand?.origins[index];
  if (!hand || !from) return undefined;
  return {
    seq: hand.seq,
    from,
    startAngle: hand.startAngle,
    sweep: hand.sweep,
    lane: hand.lane,
    delay: computeStaggerDelay(index, count, 0.016, 0.13),
    duration: 0.62 + Math.min(Math.abs(hand.sweep) * 0.067, 0.28),
  };
}

export function evaluateHandTransfer(
  transfer: CardTransfer,
  to: CardTransform,
  t: number
): CardTransform {
  const { from, startAngle, sweep, lane } = transfer;
  if (t <= 0) return from;
  if (t >= 1) return to;

  const progress = t * t * (3 - 2 * t);
  const angle = startAngle + sweep * progress;
  const endAngle = startAngle + sweep;
  const lift = Math.sin(Math.PI * progress);
  const lerp = (a: number, b: number) => a + (b - a) * progress;

  // Follow the tabletop perimeter and gather the fan slightly while it moves.
  const spread = 1 - lift * 0.35;
  const x = (2.42 + lane * lift) * Math.cos(angle) + lerp(
    from.position[0] - 2.42 * Math.cos(startAngle),
    to.position[0] - 2.42 * Math.cos(endAngle)
  ) * spread;
  const z = (2.02 + lane * lift) * Math.sin(angle) + lerp(
    from.position[2] - 2.02 * Math.sin(startAngle),
    to.position[2] - 2.02 * Math.sin(endAngle)
  ) * spread;
  const rotation = (axis: 0 | 1 | 2) => {
    const delta = to.rotation[axis] - from.rotation[axis];
    return from.rotation[axis] + Math.atan2(Math.sin(delta), Math.cos(delta)) * progress;
  };

  return {
    position: [x, lerp(from.position[1], to.position[1]) + lift * 0.18, z],
    rotation: [rotation(0), rotation(1), rotation(2) + Math.sign(sweep) * lift * 0.12],
  };
}
