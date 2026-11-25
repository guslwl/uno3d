import { COLORS, createDeck, isNumberCard, isWild, shuffle } from './deck';
import type { Rng } from './rng';
import type { Action, Card, Color, GameEvent, GameState, PlayerInfo } from './types';

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: string };

const INITIAL_HAND_SIZE = 7;

export function createGame(players: PlayerInfo[], rng: Rng, now = Date.now()): GameState {
  if (players.length < 2 || players.length > 8) {
    throw new Error(`Expected 2-8 players, got ${players.length}`);
  }

  let drawPile = shuffle(createDeck(), rng);
  const hands: Record<string, Card[]> = {};
  const unoCalled: Record<string, boolean> = {};

  for (const player of players) {
    hands[player.id] = [];
    unoCalled[player.id] = false;
  }

  for (let i = 0; i < INITIAL_HAND_SIZE; i++) {
    for (const player of players) {
      const card = drawPile.pop();
      if (card) {
        hands[player.id]!.push(card);
      }
    }
  }

  // Flip the top card; if it is not a number card, put it back, reshuffle, and flip again.
  let startCard = drawPile.pop()!;
  while (!isNumberCard(startCard)) {
    drawPile.unshift(startCard);
    drawPile = shuffle(drawPile, rng);
    startCard = drawPile.pop()!;
  }

  return {
    players: players.map((p) => ({ id: p.id, name: p.name })),
    hands,
    drawPile,
    discardPile: [startCard],
    currentColor: startCard.color!,
    turn: 0,
    direction: 1,
    phase: 'playing',
    pendingDraw: null,
    unoCalled,
    unoVulnerable: null,
    winner: null,
    lastActionAt: now,
  };
}

export function canPlay(card: Card, top: Card, currentColor: Color): boolean {
  if (isWild(card)) return true;
  return card.color === currentColor || card.value === top.value;
}

function nextSeat(from: number, direction: 1 | -1, count: number): number {
  return (from + direction + count) % count;
}

function drawForPlayer(
  state: GameState,
  targetId: string,
  count: number,
  rng: Rng,
  events: GameEvent[]
): number {
  const hand = state.hands[targetId]!;
  let drawn = 0;

  for (let i = 0; i < count; i++) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length <= 1) {
        break;
      }
      const top = state.discardPile[state.discardPile.length - 1]!;
      const recycled = state.discardPile.slice(0, -1);
      state.discardPile = [top];
      state.drawPile = shuffle(recycled, rng);
      events.push({ type: 'reshuffle' });
    }
    const card = state.drawPile.pop();
    if (!card) break;
    hand.push(card);
    drawn++;
  }

  if (hand.length > 2) {
    state.unoCalled[targetId] = false;
  }

  if (drawn > 0) {
    events.push({ type: 'draw', playerId: targetId, count: drawn });
  }

  return drawn;
}

function isValidColor(color: unknown): color is Color {
  return typeof color === 'string' && (COLORS as readonly string[]).includes(color);
}

export function applyAction(
  state: GameState,
  playerId: string,
  action: Action,
  rng: Rng,
  now = Date.now()
): ActionResult {
  if (state.phase !== 'playing') {
    return { ok: false, error: 'Game has already finished' };
  }

  const playerIdx = state.players.findIndex((p) => p.id === playerId);
  if (playerIdx === -1) {
    return { ok: false, error: 'Unknown player' };
  }

  if (action.type === 'callUno') {
    const hand = state.hands[playerId]!;
    if (hand.length > 2) {
      return { ok: false, error: 'Can only call UNO with 2 or fewer cards' };
    }
    const next = structuredClone(state);
    next.unoCalled[playerId] = true;
    if (next.unoVulnerable === playerId) {
      next.unoVulnerable = null;
    }
    next.lastActionAt = now;
    return { ok: true, state: next, events: [{ type: 'uno', playerId }] };
  }

  if (action.type === 'catchUno') {
    if (state.unoVulnerable === null || state.unoVulnerable !== action.targetId) {
      return { ok: false, error: 'Player is not vulnerable to UNO catch' };
    }
    if (action.targetId === playerId) {
      return { ok: false, error: 'Cannot catch yourself' };
    }
    const next = structuredClone(state);
    const events: GameEvent[] = [];
    next.unoVulnerable = null;
    events.push({ type: 'caught', playerId: action.targetId, by: playerId });
    drawForPlayer(next, action.targetId, 2, rng, events);
    next.lastActionAt = now;
    return { ok: true, state: next, events };
  }

  if (state.turn !== playerIdx) {
    return { ok: false, error: 'Not your turn' };
  }

  const next = structuredClone(state);
  const events: GameEvent[] = [];
  const playerCount = next.players.length;

  if (action.type === 'pass') {
    if (!next.pendingDraw || next.pendingDraw.playerId !== playerId) {
      return { ok: false, error: 'Cannot pass right now' };
    }
    next.pendingDraw = null;
    next.turn = nextSeat(next.turn, next.direction, playerCount);
    next.lastActionAt = now;
    events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    return { ok: true, state: next, events };
  }

  if (action.type === 'draw') {
    if (next.pendingDraw) {
      return { ok: false, error: 'Already drew a card; play it or pass' };
    }

    // Catch window closes when the next player draws.
    next.unoVulnerable = null;

    const hand = next.hands[playerId]!;
    const prevLen = hand.length;
    const drawnCount = drawForPlayer(next, playerId, 1, rng, events);
    next.lastActionAt = now;

    if (drawnCount === 0 || hand.length === prevLen) {
      next.turn = nextSeat(next.turn, next.direction, playerCount);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
      return { ok: true, state: next, events };
    }

    const drawnCard = hand[hand.length - 1]!;
    const top = next.discardPile[next.discardPile.length - 1]!;
    if (canPlay(drawnCard, top, next.currentColor)) {
      next.pendingDraw = { playerId, cardId: drawnCard.id };
    } else {
      next.turn = nextSeat(next.turn, next.direction, playerCount);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    }
    return { ok: true, state: next, events };
  }

  if (action.type === 'play') {
    if (next.pendingDraw) {
      if (next.pendingDraw.playerId !== playerId || next.pendingDraw.cardId !== action.cardId) {
        return { ok: false, error: 'You may only play the card you just drew or pass' };
      }
    }

    const hand = next.hands[playerId]!;
    const cardIdx = hand.findIndex((c) => c.id === action.cardId);
    if (cardIdx === -1) {
      return { ok: false, error: 'Card not in hand' };
    }

    const card = hand[cardIdx]!;
    const top = next.discardPile[next.discardPile.length - 1]!;
    if (!canPlay(card, top, next.currentColor)) {
      return { ok: false, error: 'Card does not match color or value' };
    }

    if (isWild(card) && !isValidColor(action.chosenColor)) {
      return { ok: false, error: 'Must choose a valid color for wild card' };
    }

    // Catch window from previous player closes when the next player plays.
    next.unoVulnerable = null;

    hand.splice(cardIdx, 1);
    next.discardPile.push(card);
    next.pendingDraw = null;
    next.currentColor = isWild(card) ? action.chosenColor! : card.color!;
    next.lastActionAt = now;

    events.push({
      type: 'play',
      playerId,
      card,
      chosenColor: isWild(card) ? action.chosenColor : undefined,
    });

    if (hand.length === 0) {
      next.phase = 'finished';
      next.winner = playerId;
      events.push({ type: 'win', playerId });
      return { ok: true, state: next, events };
    }

    if (hand.length === 1 && !next.unoCalled[playerId]) {
      next.unoVulnerable = playerId;
    } else if (hand.length > 2) {
      next.unoCalled[playerId] = false;
    }

    if (card.value === 'skip') {
      const skippedIdx = nextSeat(next.turn, next.direction, playerCount);
      events.push({ type: 'skip', playerId: next.players[skippedIdx]!.id });
      next.turn = nextSeat(skippedIdx, next.direction, playerCount);
    } else if (card.value === 'reverse') {
      next.direction = (next.direction === 1 ? -1 : 1);
      events.push({ type: 'reverse' });
      if (playerCount === 2) {
        const skippedIdx = nextSeat(next.turn, next.direction, playerCount);
        events.push({ type: 'skip', playerId: next.players[skippedIdx]!.id });
        next.turn = nextSeat(skippedIdx, next.direction, playerCount);
      } else {
        next.turn = nextSeat(next.turn, next.direction, playerCount);
      }
    } else if (card.value === 'draw2') {
      const targetIdx = nextSeat(next.turn, next.direction, playerCount);
      const targetId = next.players[targetIdx]!.id;
      drawForPlayer(next, targetId, 2, rng, events);
      events.push({ type: 'skip', playerId: targetId });
      next.turn = nextSeat(targetIdx, next.direction, playerCount);
    } else if (card.value === 'wild4') {
      const targetIdx = nextSeat(next.turn, next.direction, playerCount);
      const targetId = next.players[targetIdx]!.id;
      drawForPlayer(next, targetId, 4, rng, events);
      events.push({ type: 'skip', playerId: targetId });
      next.turn = nextSeat(targetIdx, next.direction, playerCount);
    } else {
      next.turn = nextSeat(next.turn, next.direction, playerCount);
    }

    events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    return { ok: true, state: next, events };
  }

  return { ok: false, error: 'Unknown action' };
}
