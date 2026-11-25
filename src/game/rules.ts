import { COLORS, createDeck, isNumberCard, isWild, shuffle } from './deck';
import { DEFAULT_RULES, sanitizeRules, type GameRules } from './gameRules';
import type { Rng } from './rng';
import type { Action, Card, Color, GameEvent, GameState, PlayerInfo } from './types';

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: string };

const INITIAL_HAND_SIZE = 7;
const MAX_UNTIL_PLAYABLE_DRAWS = 120;

export function createGame(
  players: PlayerInfo[],
  rng: Rng,
  now = Date.now(),
  rules: GameRules = DEFAULT_RULES
): GameState {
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
    rules: sanitizeRules(rules),
    drawPenalty: 0,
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

export interface PlayContext {
  top: Card;
  currentColor: Color;
  drawPenalty: number;
  pendingDrawCardIds: string[];
}

export function canPlayNow(card: Card, ctx: PlayContext): boolean {
  if (ctx.pendingDrawCardIds.length > 0 && !ctx.pendingDrawCardIds.includes(card.id)) {
    return false;
  }
  if (ctx.drawPenalty > 0 && card.value !== 'draw2' && card.value !== 'wild4') {
    return false;
  }
  return canPlay(card, ctx.top, ctx.currentColor);
}

function nextSeat(from: number, direction: 1 | -1, count: number): number {
  return (from + direction + count) % count;
}

function popDrawCard(state: GameState, rng: Rng, events: GameEvent[]): Card | null {
  if (state.drawPile.length === 0) {
    if (state.discardPile.length <= 1) {
      return null;
    }
    const top = state.discardPile[state.discardPile.length - 1]!;
    const recycled = state.discardPile.slice(0, -1);
    state.discardPile = [top];
    state.drawPile = shuffle(recycled, rng);
    events.push({ type: 'reshuffle' });
  }
  return state.drawPile.pop() ?? null;
}

function drawForPlayer(
  state: GameState,
  targetId: string,
  count: number,
  rng: Rng,
  events: GameEvent[]
): Card[] {
  const hand = state.hands[targetId]!;
  const drawn: Card[] = [];

  for (let i = 0; i < count; i++) {
    const card = popDrawCard(state, rng, events);
    if (!card) break;
    hand.push(card);
    drawn.push(card);
  }

  if (hand.length > 2) {
    state.unoCalled[targetId] = false;
  }

  if (drawn.length > 0) {
    events.push({ type: 'draw', playerId: targetId, count: drawn.length });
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
      return { ok: false, error: 'Already drew cards; play one or pass' };
    }

    // Catch window closes when the next player draws.
    next.unoVulnerable = null;
    next.lastActionAt = now;

    // Taking an accumulated +2/+4 stack penalty.
    if (next.drawPenalty > 0) {
      const penalty = next.drawPenalty;
      next.drawPenalty = 0;
      drawForPlayer(next, playerId, penalty, rng, events);
      events.push({ type: 'skip', playerId });
      next.turn = nextSeat(next.turn, next.direction, playerCount);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
      return { ok: true, state: next, events };
    }

    const top = next.discardPile[next.discardPile.length - 1]!;
    const hand = next.hands[playerId]!;

    if (next.rules.drawMode === 'untilPlayable') {
      const drawnCards: Card[] = [];
      let foundPlayable: Card | null = null;

      for (let i = 0; i < MAX_UNTIL_PLAYABLE_DRAWS; i++) {
        const card = popDrawCard(next, rng, events);
        if (!card) break;
        hand.push(card);
        drawnCards.push(card);
        if (canPlay(card, top, next.currentColor)) {
          foundPlayable = card;
          break;
        }
      }

      if (hand.length > 2) {
        next.unoCalled[playerId] = false;
      }
      if (drawnCards.length > 0) {
        events.push({ type: 'draw', playerId, count: drawnCards.length });
      }

      if (foundPlayable) {
        next.pendingDraw = { playerId, cardIds: [foundPlayable.id] };
      } else {
        next.turn = nextSeat(next.turn, next.direction, playerCount);
        events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
      }
      return { ok: true, state: next, events };
    }

    // Count mode (draw N cards).
    const drawn = drawForPlayer(next, playerId, next.rules.drawCount, rng, events);
    const playableIds = drawn
      .filter((c) => canPlay(c, top, next.currentColor))
      .map((c) => c.id);

    if (playableIds.length > 0) {
      next.pendingDraw = { playerId, cardIds: playableIds };
    } else {
      next.turn = nextSeat(next.turn, next.direction, playerCount);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    }
    return { ok: true, state: next, events };
  }

  if (action.type === 'play') {
    const hand = next.hands[playerId]!;
    const cardIdx = hand.findIndex((c) => c.id === action.cardId);
    if (cardIdx === -1) {
      return { ok: false, error: 'Card not in hand' };
    }

    const card = hand[cardIdx]!;
    const top = next.discardPile[next.discardPile.length - 1]!;
    const pendingDrawCardIds =
      next.pendingDraw && next.pendingDraw.playerId === playerId ? next.pendingDraw.cardIds : [];

    if (
      !canPlayNow(card, {
        top,
        currentColor: next.currentColor,
        drawPenalty: next.drawPenalty,
        pendingDrawCardIds,
      })
    ) {
      if (pendingDrawCardIds.length > 0) {
        return { ok: false, error: 'You may only play a playable card you just drew or pass' };
      }
      if (next.drawPenalty > 0) {
        return { ok: false, error: 'Must stack a +2/+4 or take the draw penalty' };
      }
      return { ok: false, error: 'Card does not match color or value' };
    }

    if (isWild(card) && !isValidColor(action.chosenColor)) {
      return { ok: false, error: 'Must choose a valid color for wild card' };
    }

    const willWin = hand.length === 1;
    if (next.rules.sevenSwap && card.value === '7' && !willWin) {
      if (
        !action.swapTargetId ||
        action.swapTargetId === playerId ||
        !next.players.some((p) => p.id === action.swapTargetId)
      ) {
        return { ok: false, error: 'Must choose another player to swap hands with' };
      }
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

    // Apply 7 swap or 0 rotate before normal UNO vulnerability check.
    if (next.rules.sevenSwap && card.value === '7') {
      const targetId = action.swapTargetId!;
      const myNewHand = next.hands[targetId]!;
      const targetNewHand = next.hands[playerId]!;
      next.hands[playerId] = myNewHand;
      next.hands[targetId] = targetNewHand;
      next.unoVulnerable = null;
      next.unoCalled[playerId] = false;
      next.unoCalled[targetId] = false;
      events.push({ type: 'swap', playerId, targetId });
    } else if (next.rules.zeroRotate && card.value === '0') {
      const newHands: Record<string, Card[]> = {};
      for (let i = 0; i < playerCount; i++) {
        const fromId = next.players[i]!.id;
        const toId = next.players[nextSeat(i, next.direction, playerCount)]!.id;
        newHands[toId] = next.hands[fromId]!;
      }
      next.hands = newHands;
      next.unoVulnerable = null;
      for (const p of next.players) {
        next.unoCalled[p.id] = false;
      }
      events.push({ type: 'rotate', direction: next.direction });
    } else {
      if (hand.length === 1 && !next.unoCalled[playerId]) {
        next.unoVulnerable = playerId;
      } else if (hand.length > 2) {
        next.unoCalled[playerId] = false;
      }
    }

    if (next.rules.stacking && (card.value === 'draw2' || card.value === 'wild4')) {
      next.drawPenalty += card.value === 'draw2' ? 2 : 4;
      next.turn = nextSeat(next.turn, next.direction, playerCount);
      events.push({
        type: 'stack',
        playerId: next.players[next.turn]!.id,
        total: next.drawPenalty,
      });
    } else if (card.value === 'skip') {
      const skippedIdx = nextSeat(next.turn, next.direction, playerCount);
      events.push({ type: 'skip', playerId: next.players[skippedIdx]!.id });
      next.turn = nextSeat(skippedIdx, next.direction, playerCount);
    } else if (card.value === 'reverse') {
      next.direction = next.direction === 1 ? -1 : 1;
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
