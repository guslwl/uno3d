import { getCharacter } from './characters';
import { isValidColorForSide } from './colors';
import {
  createDeck,
  flipCardToSide,
  getStackableDrawAmount,
  isValidStartCard,
  isWild,
  needsColorChoice,
  shuffle,
} from './deck';
import { DEFAULT_RULES, sanitizeRules, type GameRules } from './gameRules';
import type { Rng } from './rng';
import type {
  Action,
  Card,
  Color,
  DeckId,
  GameEvent,
  GameState,
  PendingRoulette,
  PlayerInfo,
} from './types';

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; error: string };

const INITIAL_HAND_SIZE = 7;

export function createGame(
  players: PlayerInfo[],
  rng: Rng,
  now = Date.now(),
  rules: GameRules = DEFAULT_RULES
): GameState {
  if (players.length < 2 || players.length > 8) {
    throw new Error(`Expected 2-8 players, got ${players.length}`);
  }

  const cleanRules = sanitizeRules(rules);
  let drawPile = shuffle(createDeck(cleanRules.deckId), rng);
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

  // Flip the top card; if it is not a valid start card for this deck, reshuffle and flip again.
  let startCard = drawPile.pop()!;
  while (!isValidStartCard(startCard, cleanRules.deckId)) {
    drawPile.unshift(startCard);
    drawPile = shuffle(drawPile, rng);
    startCard = drawPile.pop()!;
  }

  return {
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      characterId: getCharacter(p.characterId).id,
    })),
    hands,
    drawPile,
    discardPile: [startCard],
    currentColor: startCard.color ?? 'red',
    activeSide: 'light',
    turn: 0,
    direction: 1,
    phase: 'playing',
    rules: cleanRules,
    drawPenalty: 0,
    drawPenaltyMin: 0,
    pendingDraw: null,
    pendingRoulette: null,
    pendingSwapColor: null,
    pendingNineRace: null,
    eliminated: [],
    unoCalled,
    unoVulnerable: null,
    winner: null,
    lastActionAt: now,
    turnDeadlineAt: cleanRules.turnSeconds > 0 ? now + cleanRules.turnSeconds * 1000 : null,
  };
}

export function canPlay(card: Card, top: Card, currentColor: Color, deckId?: DeckId): boolean {
  if (deckId === 'allWild' || isWild(card)) return true;
  return card.color === currentColor || card.value === top.value;
}

export interface PlayContext {
  top: Card;
  currentColor: Color;
  drawPenalty: number;
  pendingDrawCardIds: string[];
  deckId?: DeckId;
  drawPenaltyMin?: number;
  strictStacking?: boolean;
  pendingRoulette?: PendingRoulette | null;
}

export function canPlayNow(card: Card, ctx: PlayContext): boolean {
  if (ctx.pendingRoulette) {
    return false;
  }
  if (ctx.pendingDrawCardIds.length > 0 && !ctx.pendingDrawCardIds.includes(card.id)) {
    return false;
  }
  if (ctx.drawPenalty > 0) {
    const amt = getStackableDrawAmount(card);
    if (amt <= 0) return false;
    const strict = ctx.strictStacking ?? true;
    return strict ? amt >= (ctx.drawPenaltyMin ?? 0) : true;
  }
  return canPlay(card, ctx.top, ctx.currentColor, ctx.deckId);
}

function isEliminated(state: GameState, playerId: string): boolean {
  return (state.eliminated ?? []).includes(playerId);
}

function activePlayers(state: GameState): PlayerInfo[] {
  const elim = state.eliminated ?? [];
  return state.players.filter((p) => !elim.includes(p.id));
}

function nextActiveSeat(state: GameState, from: number, steps = 1): number {
  const count = state.players.length;
  if (count <= 0) return 0;
  let idx = from;
  for (let s = 0; s < steps; s++) {
    for (let guard = 0; guard < count; guard++) {
      idx = (idx + state.direction + count) % count;
      if (!isEliminated(state, state.players[idx]!.id)) {
        break;
      }
    }
  }
  return idx;
}

function popDrawCard(state: GameState, rng: Rng, events: GameEvent[]): Card {
  if (state.drawPile.length === 0) {
    if (state.discardPile.length > 1) {
      const recycled = state.discardPile.splice(0, state.discardPile.length - 1);
      state.drawPile = shuffle(recycled, rng);
    } else {
      const serial = state.nextDeckSerial ?? 1;
      state.nextDeckSerial = serial + 1;
      const deck = createDeck(state.rules.deckId);
      for (const card of deck) {
        card.id = `refill-${serial}-${card.id}`;
        flipCardToSide(card, state.activeSide);
      }
      state.drawPile = shuffle(deck, rng);
    }
    events.push({ type: 'reshuffle' });
  }
  return state.drawPile.pop()!;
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

function drawUntilColor(
  state: GameState,
  targetId: string,
  color: Color,
  rng: Rng,
  events: GameEvent[]
): Card[] {
  const hand = state.hands[targetId]!;
  const drawn: Card[] = [];

  while (true) {
    const card = popDrawCard(state, rng, events);
    hand.push(card);
    drawn.push(card);
    if (card.color === color) {
      break;
    }
  }

  if (hand.length > 2) {
    state.unoCalled[targetId] = false;
  }

  if (drawn.length > 0) {
    events.push({ type: 'draw', playerId: targetId, count: drawn.length });
  }

  return drawn;
}

function checkMercyElimination(
  state: GameState,
  targetId: string,
  rng: Rng,
  events: GameEvent[]
): { eliminated: boolean; gameEnded: boolean } {
  if (state.rules.mercyLimit <= 0 || isEliminated(state, targetId)) {
    return { eliminated: false, gameEnded: false };
  }

  const hand = state.hands[targetId]!;
  if (hand.length < state.rules.mercyLimit) {
    return { eliminated: false, gameEnded: false };
  }

  const handSize = hand.length;
  state.eliminated = [...(state.eliminated ?? []), targetId];
  state.drawPile = shuffle([...state.drawPile, ...hand], rng);
  state.hands[targetId] = [];
  state.unoCalled[targetId] = false;
  if (state.unoVulnerable === targetId) {
    state.unoVulnerable = null;
  }
  if (state.pendingDraw?.playerId === targetId) {
    state.pendingDraw = null;
  }

  events.push({ type: 'eliminated', playerId: targetId, handSize });

  const remaining = activePlayers(state);
  if (remaining.length <= 1) {
    const winnerId = remaining[0]?.id ?? null;
    state.phase = 'finished';
    state.winner = winnerId;
    if (winnerId) {
      events.push({ type: 'win', playerId: winnerId });
    }
    return { eliminated: true, gameEnded: true };
  }

  return { eliminated: true, gameEnded: false };
}

export function applyAction(
  state: GameState,
  playerId: string,
  action: Action,
  rng: Rng,
  now = Date.now()
): ActionResult {
  const result = resolveAction(state, playerId, action, rng, now);
  if (!result.ok) return result;

  const next = result.state;
  if (next.phase === 'finished' || next.pendingNineRace) {
    next.turnDeadlineAt = null;
  } else if (next.rules.turnSeconds > 0 && (
    result.events.some((event) => event.type === 'turn') ||
    (!state.pendingSwapColor && next.pendingSwapColor)
  )) {
    next.turnDeadlineAt = now + next.rules.turnSeconds * 1000;
  }
  return result;
}

export function expireTurn(
  state: GameState,
  rng: Rng,
  now = Date.now()
): Extract<ActionResult, { ok: true }> | null {
  if (
    state.phase !== 'playing' || state.pendingNineRace ||
    state.turnDeadlineAt == null || now < state.turnDeadlineAt
  ) return null;

  const next = structuredClone(state);
  const playerId = next.players[next.turn]!.id;
  const events: GameEvent[] = [{ type: 'turnTimeout', playerId }];
  if (next.pendingRoulette) {
    const drawn = drawUntilColor(next, playerId, next.currentColor, rng, events);
    events.push({ type: 'rouletteResult', playerId, color: next.currentColor, count: drawn.length });
  }
  drawForPlayer(next, playerId, 2 + next.drawPenalty, rng, events);
  next.drawPenalty = 0;
  next.drawPenaltyMin = 0;
  next.pendingDraw = null;
  next.pendingRoulette = null;
  next.pendingSwapColor = null;
  next.unoVulnerable = null;
  next.lastActionAt = now;

  const mercy = checkMercyElimination(next, playerId, rng, events);
  if (mercy.gameEnded) {
    next.turnDeadlineAt = null;
  } else {
    next.turn = nextActiveSeat(next, next.turn);
    next.turnDeadlineAt = now + next.rules.turnSeconds * 1000;
    events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
  }
  return { ok: true, state: next, events };
}

function resolveAction(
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

  if (isEliminated(state, playerId)) {
    return { ok: false, error: 'You have been eliminated' };
  }

  if (state.pendingNineRace || action.type === 'clickNine') {
    const race = state.pendingNineRace;
    if (action.type !== 'clickNine' || action.raceId !== race?.id) {
      return { ok: false, error: 'A matching 9 Rule challenge is required' };
    }
    if (!race.remainingPlayerIds.includes(playerId)) {
      return { ok: false, error: 'You already clicked for this 9' };
    }

    const next = structuredClone(state);
    const remainingPlayerIds = race.remainingPlayerIds.filter((id) => id !== playerId);
    next.lastActionAt = now;
    if (remainingPlayerIds.length > 0) {
      next.pendingNineRace = { ...race, remainingPlayerIds };
      return { ok: true, state: next, events: [] };
    }

    const events: GameEvent[] = [];
    next.pendingNineRace = null;
    const drawn = drawForPlayer(next, playerId, 2, rng, events);
    if (next.unoVulnerable === playerId && next.hands[playerId]!.length > 1) {
      next.unoVulnerable = null;
    }
    events.push({ type: 'ninePenalty', playerId, count: drawn.length });

    const mercy = checkMercyElimination(next, playerId, rng, events);
    if (mercy.gameEnded) return { ok: true, state: next, events };

    const playedBy = next.players[next.turn]!.id;
    if (next.hands[playedBy]!.length === 0 && !isEliminated(next, playedBy)) {
      next.phase = 'finished';
      next.winner = playedBy;
      events.push({ type: 'win', playerId: playedBy });
    } else {
      next.turn = nextActiveSeat(next, next.turn);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    }
    return { ok: true, state: next, events };
  }

  if (state.pendingSwapColor || action.type === 'chooseSwapColor') {
    if (action.type !== 'chooseSwapColor' || state.pendingSwapColor?.playerId !== playerId) {
      return { ok: false, error: 'Waiting for the Wild Swap color choice' };
    }
    if (!isValidColorForSide(action.color, state.activeSide)) {
      return { ok: false, error: 'Invalid color for current side' };
    }
    const next = structuredClone(state);
    next.pendingSwapColor = null;
    next.currentColor = action.color;
    next.turn = nextActiveSeat(next, next.turn);
    next.lastActionAt = now;
    return { ok: true, state: next, events: [{ type: 'turn', playerId: next.players[next.turn]!.id }] };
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
    const mercy = checkMercyElimination(next, action.targetId, rng, events);
    next.lastActionAt = now;
    if (mercy.gameEnded) {
      return { ok: true, state: next, events };
    }
    if (mercy.eliminated && next.players[next.turn]?.id === action.targetId) {
      next.turn = nextActiveSeat(next, next.turn, 1);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    }
    return { ok: true, state: next, events };
  }

  if (action.type === 'chooseRouletteColor') {
    if (!state.pendingRoulette || state.pendingRoulette.targetPlayerId !== playerId) {
      return { ok: false, error: 'No Color Roulette choice pending for you' };
    }
    const activeSide = state.activeSide ?? 'light';
    if (!isValidColorForSide(action.color, activeSide)) {
      return { ok: false, error: 'Invalid color for current side' };
    }

    const next = structuredClone(state);
    const events: GameEvent[] = [];
    next.pendingRoulette = null;
    next.currentColor = action.color;
    next.unoVulnerable = null;
    next.lastActionAt = now;

    const drawn = drawUntilColor(next, playerId, action.color, rng, events);
    events.push({ type: 'rouletteResult', playerId, color: action.color, count: drawn.length });

    const mercy = checkMercyElimination(next, playerId, rng, events);
    if (mercy.gameEnded) {
      return { ok: true, state: next, events };
    }

    if (!mercy.eliminated) {
      events.push({ type: 'skip', playerId });
    }
    next.turn = nextActiveSeat(next, next.turn, 1);
    events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    return { ok: true, state: next, events };
  }

  if (state.pendingRoulette !== null) {
    return { ok: false, error: 'Must choose a color for Color Roulette' };
  }

  if (state.turn !== playerIdx) {
    return { ok: false, error: 'Not your turn' };
  }

  const next = structuredClone(state);
  const events: GameEvent[] = [];
  const activeSide = next.activeSide ?? 'light';

  if (action.type === 'pass') {
    if (!next.pendingDraw || next.pendingDraw.playerId !== playerId) {
      return { ok: false, error: 'Cannot pass right now' };
    }
    next.pendingDraw = null;
    next.turn = nextActiveSeat(next, next.turn, 1);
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

    // Taking an accumulated draw stack penalty.
    if (next.drawPenalty > 0) {
      const penalty = next.drawPenalty;
      next.drawPenalty = 0;
      next.drawPenaltyMin = 0;
      drawForPlayer(next, playerId, penalty, rng, events);
      const mercy = checkMercyElimination(next, playerId, rng, events);
      if (mercy.gameEnded) {
        return { ok: true, state: next, events };
      }
      if (!mercy.eliminated) {
        events.push({ type: 'skip', playerId });
      }
      next.turn = nextActiveSeat(next, next.turn, 1);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
      return { ok: true, state: next, events };
    }

    const top = next.discardPile[next.discardPile.length - 1]!;
    const hand = next.hands[playerId]!;

    if (next.rules.drawMode === 'untilPlayable') {
      const drawnCards: Card[] = [];
      let card: Card;

      do {
        card = popDrawCard(next, rng, events);
        hand.push(card);
        drawnCards.push(card);
      } while (!canPlay(card, top, next.currentColor, next.rules.deckId));

      if (hand.length > 2) {
        next.unoCalled[playerId] = false;
      }
      if (drawnCards.length > 0) {
        events.push({ type: 'draw', playerId, count: drawnCards.length });
      }

      const mercy = checkMercyElimination(next, playerId, rng, events);
      if (mercy.gameEnded) {
        return { ok: true, state: next, events };
      }
      if (mercy.eliminated) {
        next.turn = nextActiveSeat(next, next.turn, 1);
        events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
        return { ok: true, state: next, events };
      }

      next.pendingDraw = { playerId, cardIds: [card.id] };
      return { ok: true, state: next, events };
    }

    // Count mode (draw N cards).
    const drawn = drawForPlayer(next, playerId, next.rules.drawCount, rng, events);
    const mercy = checkMercyElimination(next, playerId, rng, events);
    if (mercy.gameEnded) {
      return { ok: true, state: next, events };
    }
    if (mercy.eliminated) {
      next.turn = nextActiveSeat(next, next.turn, 1);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
      return { ok: true, state: next, events };
    }

    const playableIds = drawn
      .filter((c) => canPlay(c, top, next.currentColor, next.rules.deckId))
      .map((c) => c.id);

    if (playableIds.length > 0) {
      next.pendingDraw = { playerId, cardIds: playableIds };
    } else {
      next.turn = nextActiveSeat(next, next.turn, 1);
      events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    }
    return { ok: true, state: next, events };
  }

  if (action.type === 'play') {
    let hand = next.hands[playerId]!;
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
        deckId: next.rules.deckId,
        drawPenaltyMin: next.drawPenaltyMin,
        strictStacking: next.rules.strictStacking,
        pendingRoulette: next.pendingRoulette,
      })
    ) {
      if (pendingDrawCardIds.length > 0) {
        return { ok: false, error: 'You may only play a playable card you just drew or pass' };
      }
      if (next.drawPenalty > 0) {
        const minReq =
          next.rules.strictStacking && next.drawPenaltyMin > 0
            ? `+${next.drawPenaltyMin}+`
            : 'any draw card';
        return { ok: false, error: `Must stack ${minReq} or take the draw penalty` };
      }
      return { ok: false, error: 'Card does not match color or value' };
    }

    const willWin =
      hand.length === 1 ||
      (card.value === 'discardAll' &&
        card.color !== null &&
        hand.every((c) => c.color === card.color));

    const chooseColorAfterSwap = !willWin && next.rules.deckId === 'chaos' && card.value === 'wildSwap';
    const requireColor = needsColorChoice(card, next.rules.deckId) && !chooseColorAfterSwap;
    if (requireColor && !isValidColorForSide(action.chosenColor, activeSide)) {
      return { ok: false, error: 'Must choose a valid color for wild card' };
    }

    const targetId = action.targetPlayerId ?? action.swapTargetId;
    const needsTarget =
      !willWin &&
      ((next.rules.sevenSwap && card.value === '7') ||
        card.value === 'wildSwap' ||
        card.value === 'wildTargetDraw2');

    if (needsTarget) {
      if (
        !targetId ||
        targetId === playerId ||
        !next.players.some((p) => p.id === targetId) ||
        isEliminated(next, targetId)
      ) {
        return { ok: false, error: 'Must choose an active opponent' };
      }
    }

    // Catch window from previous player closes when the next player plays.
    next.unoVulnerable = null;

    hand.splice(cardIdx, 1);

    let discardedExtras: Card[] = [];
    if (card.value === 'discardAll' && card.color !== null) {
      const extras: Card[] = [];
      const kept: Card[] = [];
      for (const c of hand) {
        if (c.color === card.color) {
          extras.push(c);
        } else {
          kept.push(c);
        }
      }
      hand = kept;
      next.hands[playerId] = kept;
      for (const extra of extras) {
        next.discardPile.push(extra);
      }
      discardedExtras = extras;
    }

    next.discardPile.push(card);
    next.pendingDraw = null;

    if (requireColor) {
      next.currentColor = action.chosenColor!;
    } else if (card.color !== null) {
      next.currentColor = card.color;
    }

    next.lastActionAt = now;

    events.push({
      type: 'play',
      playerId,
      card,
      chosenColor: requireColor ? action.chosenColor : undefined,
    });

    if (card.value === 'discardAll' && card.color !== null) {
      events.push({
        type: 'discardAll',
        playerId,
        color: card.color,
        count: discardedExtras.length + 1,
        cardIds: [...discardedExtras.map((c) => c.id), card.id],
      });
    }

    const triggersNineRace = next.rules.nineRace && card.value === '9';
    if (hand.length === 0 && !triggersNineRace) {
      next.phase = 'finished';
      next.winner = playerId;
      events.push({ type: 'win', playerId });
      return { ok: true, state: next, events };
    }

    // Apply hand-changing effects (7 swap, wildSwap, 0 rotate) before normal UNO vulnerability check.
    if ((next.rules.sevenSwap && card.value === '7') || card.value === 'wildSwap') {
      const swapId = targetId!;
      const myNewHand = next.hands[swapId]!;
      const targetNewHand = next.hands[playerId]!;
      next.hands[playerId] = myNewHand;
      next.hands[swapId] = targetNewHand;
      next.unoVulnerable = null;
      next.unoCalled[playerId] = false;
      next.unoCalled[swapId] = false;
      events.push({ type: 'swap', playerId, targetId: swapId });
      if (chooseColorAfterSwap) {
        next.pendingSwapColor = { playerId };
        return { ok: true, state: next, events };
      }
    } else if (next.rules.zeroRotate && card.value === '0') {
      const active = activePlayers(next);
      const newHands: Record<string, Card[]> = {};
      for (const p of next.players) {
        if (isEliminated(next, p.id)) {
          newHands[p.id] = next.hands[p.id]!;
        }
      }
      for (let i = 0; i < active.length; i++) {
        const fromId = active[i]!.id;
        const toIdx = (i + next.direction + active.length) % active.length;
        const toId = active[toIdx]!.id;
        newHands[toId] = next.hands[fromId]!;
      }
      next.hands = newHands;
      next.unoVulnerable = null;
      for (const p of active) {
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

    if (triggersNineRace) {
      next.pendingNineRace = {
        id: `${card.id}:${now}`,
        remainingPlayerIds: activePlayers(next).map((p) => p.id),
      };
      return { ok: true, state: next, events };
    }

    const stackAmt = getStackableDrawAmount(card);
    const activeCount = activePlayers(next).length;

    if (card.value === 'flip') {
      const newSide = activeSide === 'light' ? 'dark' : 'light';
      next.activeSide = newSide;
      for (const p of next.players) {
        for (const c of next.hands[p.id]!) {
          flipCardToSide(c, newSide);
        }
      }
      for (const c of next.drawPile) {
        flipCardToSide(c, newSide);
      }
      for (const c of next.discardPile) {
        flipCardToSide(c, newSide);
      }
      const flippedTop = next.discardPile[next.discardPile.length - 1]!;
      next.currentColor = flippedTop.color ?? (newSide === 'dark' ? 'pink' : 'red');
      events.push({ type: 'flip', playerId, side: newSide });
      next.turn = nextActiveSeat(next, next.turn, 1);
    } else if (card.value === 'wildColorRoulette') {
      const rIdx = nextActiveSeat(next, next.turn, 1);
      const rId = next.players[rIdx]!.id;
      next.turn = rIdx;
      next.pendingRoulette = { targetPlayerId: rId, playedBy: playerId };
      events.push({ type: 'rouletteStart', playerId: rId, by: playerId });
      events.push({ type: 'turn', playerId: rId });
      return { ok: true, state: next, events };
    } else if (card.value === 'wildDrawColor') {
      const tIdx = nextActiveSeat(next, next.turn, 1);
      const tId = next.players[tIdx]!.id;
      drawUntilColor(next, tId, next.currentColor, rng, events);
      const mercy = checkMercyElimination(next, tId, rng, events);
      if (mercy.gameEnded) {
        return { ok: true, state: next, events };
      }
      if (!mercy.eliminated) {
        events.push({ type: 'skip', playerId: tId });
      }
      next.turn = nextActiveSeat(next, tIdx, 1);
    } else if (card.value === 'wildTargetDraw2') {
      const tId = targetId!;
      drawForPlayer(next, tId, 2, rng, events);
      events.push({ type: 'targetDraw', playerId, targetId: tId, count: 2 });
      const mercy = checkMercyElimination(next, tId, rng, events);
      if (mercy.gameEnded) {
        return { ok: true, state: next, events };
      }
      next.turn = nextActiveSeat(next, next.turn, 1);
    } else if (card.value === 'skipAll') {
      events.push({ type: 'skipAll', playerId });
      // Turn stays with the current player
    } else if (card.value === 'wildDoubleSkip') {
      if (activeCount === 2) {
        const skippedIdx = nextActiveSeat(next, next.turn, 1);
        events.push({ type: 'skip', playerId: next.players[skippedIdx]!.id });
        // Returns to current player in 2-player game
      } else {
        const s1 = nextActiveSeat(next, next.turn, 1);
        const s2 = nextActiveSeat(next, s1, 1);
        events.push({ type: 'skip', playerId: next.players[s1]!.id });
        events.push({ type: 'skip', playerId: next.players[s2]!.id });
        next.turn = nextActiveSeat(next, s2, 1);
      }
    } else if (card.value === 'skip' || card.value === 'wildSkip') {
      const skippedIdx = nextActiveSeat(next, next.turn, 1);
      events.push({ type: 'skip', playerId: next.players[skippedIdx]!.id });
      next.turn = nextActiveSeat(next, skippedIdx, 1);
    } else if (card.value === 'reverse' || card.value === 'wildReverse') {
      next.direction = next.direction === 1 ? -1 : 1;
      events.push({ type: 'reverse' });
      if (activeCount === 2) {
        const skippedIdx = nextActiveSeat(next, next.turn, 1);
        events.push({ type: 'skip', playerId: next.players[skippedIdx]!.id });
        next.turn = nextActiveSeat(next, skippedIdx, 1);
      } else {
        next.turn = nextActiveSeat(next, next.turn, 1);
      }
    } else if (stackAmt > 0) {
      if (card.value === 'wildReverse4') {
        next.direction = next.direction === 1 ? -1 : 1;
        events.push({ type: 'reverse' });
      }
      if (next.rules.stacking) {
        next.drawPenalty += stackAmt;
        next.drawPenaltyMin = stackAmt;
        next.turn = nextActiveSeat(next, next.turn, 1);
        events.push({
          type: 'stack',
          playerId: next.players[next.turn]!.id,
          total: next.drawPenalty,
        });
      } else {
        const tIdx = nextActiveSeat(next, next.turn, 1);
        const tId = next.players[tIdx]!.id;
        drawForPlayer(next, tId, stackAmt, rng, events);
        const mercy = checkMercyElimination(next, tId, rng, events);
        if (mercy.gameEnded) {
          return { ok: true, state: next, events };
        }
        if (!mercy.eliminated) {
          events.push({ type: 'skip', playerId: tId });
        }
        next.turn = nextActiveSeat(next, tIdx, 1);
      }
    } else {
      next.turn = nextActiveSeat(next, next.turn, 1);
    }

    events.push({ type: 'turn', playerId: next.players[next.turn]!.id });
    return { ok: true, state: next, events };
  }

  return { ok: false, error: 'Unknown action' };
}
