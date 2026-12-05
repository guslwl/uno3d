import { describe, expect, it } from 'vitest';
import { createDeck, isNumberCard } from './deck';
import { DEFAULT_RULES, getDeckPresetRules, sanitizeRules } from './gameRules';
import { createRng } from './rng';
import { applyAction, canPlay, canPlayNow, createGame, expireTurn } from './rules';
import type { Card, GameState, PlayerInfo } from './types';
import { toPlayerView } from './view';

const p2: PlayerInfo[] = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];

const p3: PlayerInfo[] = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
  { id: 'p3', name: 'Cara' },
];

function makeState(overrides: Partial<GameState>): GameState {
  const base: GameState = {
    players: p3,
    hands: {
      p1: [{ id: 'r-1-a', color: 'red', value: '1' }],
      p2: [{ id: 'b-2-a', color: 'blue', value: '2' }],
      p3: [{ id: 'g-3-a', color: 'green', value: '3' }],
    },
    drawPile: [
      { id: 'y-4-a', color: 'yellow', value: '4' },
      { id: 'r-5-a', color: 'red', value: '5' },
    ],
    discardPile: [{ id: 'r-0', color: 'red', value: '0' }],
    currentColor: 'red',
    activeSide: 'light',
    turn: 0,
    direction: 1,
    phase: 'playing',
    rules: { ...DEFAULT_RULES },
    drawPenalty: 0,
    drawPenaltyMin: 0,
    pendingDraw: null,
    pendingRoulette: null,
    pendingSwapColor: null,
    pendingNineRace: null,
    eliminated: [],
    unoCalled: { p1: false, p2: false, p3: false },
    unoVulnerable: null,
    winner: null,
    lastActionAt: 0,
  };
  return { ...base, ...overrides };
}

describe('deck', () => {
  it('has 108 unique cards with standard UNO counts', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(108);
    expect(new Set(deck.map((c) => c.id)).size).toBe(108);

    const byColor = (color: Card['color']) => deck.filter((c) => c.color === color);
    for (const color of ['red', 'yellow', 'green', 'blue'] as const) {
      const colored = byColor(color);
      expect(colored).toHaveLength(25);
      expect(colored.filter((c) => c.value === '0')).toHaveLength(1);
      expect(colored.filter((c) => c.value === 'skip')).toHaveLength(2);
      expect(colored.filter((c) => c.value === 'reverse')).toHaveLength(2);
      expect(colored.filter((c) => c.value === 'draw2')).toHaveLength(2);
    }
    const wilds = byColor(null);
    expect(wilds.filter((c) => c.value === 'wild')).toHaveLength(4);
    expect(wilds.filter((c) => c.value === 'wild4')).toHaveLength(4);
  });
});

describe('createGame', () => {
  it('deals 7 cards each and starts with a number card', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const state = createGame(p3, createRng(seed), 100);
      expect(state.players).toHaveLength(3);
      for (const p of p3) {
        expect(state.hands[p.id]).toHaveLength(7);
      }
      expect(state.discardPile).toHaveLength(1);
      const top = state.discardPile[0]!;
      expect(isNumberCard(top)).toBe(true);
      expect(state.currentColor).toBe(top.color);
      expect(state.drawPile.length + state.discardPile.length + 21).toBe(108);
    }
  });
});

describe('9 Rule', () => {
  it('pauses the turn, accepts each active player once, and penalizes the last click', () => {
    const rng = createRng(32);
    const state = makeState({ rules: { ...DEFAULT_RULES, nineRace: true } });
    state.hands.p1!.push({ id: 'nine', color: 'red', value: '9' });

    const play = applyAction(state, 'p1', { type: 'play', cardId: 'nine' }, rng);
    if (!play.ok) throw new Error(play.error);
    const race = play.state.pendingNineRace!;
    expect(toPlayerView(play.state, 'p3').pendingNineRace?.remainingPlayerIds).toEqual(['p1', 'p2', 'p3']);
    expect(applyAction(play.state, 'p1', { type: 'draw' }, rng).ok).toBe(false);
    expect(applyAction(play.state, 'p2', { type: 'clickNine', raceId: 'stale' }, rng).ok).toBe(false);

    const click = { type: 'clickNine', raceId: race.id } as const;
    const first = applyAction(play.state, 'p3', click, rng);
    if (!first.ok) throw new Error(first.error);
    expect(applyAction(first.state, 'p3', click, rng).ok).toBe(false);
    const second = applyAction(first.state, 'p1', click, rng);
    if (!second.ok) throw new Error(second.error);
    expect(second.state.hands.p2).toHaveLength(1);
    expect(second.state.turn).toBe(0);

    const last = applyAction(second.state, 'p2', click, rng);
    if (!last.ok) throw new Error(last.error);
    expect(last.state.pendingNineRace).toBeNull();
    expect(last.state.hands.p2).toHaveLength(3);
    expect(last.state.turn).toBe(1);
    expect(last.events).toContainEqual({ type: 'ninePenalty', playerId: 'p2', count: 2 });
    expect(applyAction(last.state, 'p2', click, rng).ok).toBe(false);
  });

  it.each(['p1', 'p2'])('settles a final 9 only after the last click from %s', (lastId) => {
    const rng = createRng(32);
    const state = makeState({ players: p2, rules: { ...DEFAULT_RULES, nineRace: true } });
    state.hands.p1 = [{ id: 'nine', color: 'red', value: '9' }];

    const play = applyAction(state, 'p1', { type: 'play', cardId: 'nine' }, rng);
    if (!play.ok) throw new Error(play.error);
    expect(play.state.phase).toBe('playing');
    const click = { type: 'clickNine', raceId: play.state.pendingNineRace!.id } as const;
    const first = applyAction(play.state, lastId === 'p1' ? 'p2' : 'p1', click, rng);
    if (!first.ok) throw new Error(first.error);
    const last = applyAction(first.state, lastId, click, rng);
    if (!last.ok) throw new Error(last.error);

    expect(last.state.winner).toBe(lastId === 'p1' ? null : 'p1');
    expect(last.state.hands.p1).toHaveLength(lastId === 'p1' ? 2 : 0);
  });
});

describe('legal and illegal plays', () => {
  it('rejects wrong turn, non-matching card, and wild without color', () => {
    const rng = createRng(1);
    const state = makeState({
      hands: {
        p1: [
          { id: 'b-9-a', color: 'blue', value: '9' },
          { id: 'w-0', color: null, value: 'wild' },
          { id: 'r-5-a', color: 'red', value: '5' },
        ],
        p2: [{ id: 'r-2-a', color: 'red', value: '2' }],
        p3: [{ id: 'g-3-a', color: 'green', value: '3' }],
      },
      discardPile: [{ id: 'r-0', color: 'red', value: '0' }],
      currentColor: 'red',
    });

    expect(canPlay(state.hands.p1[0]!, state.discardPile[0]!, 'red')).toBe(false);
    expect(applyAction(state, 'p2', { type: 'play', cardId: 'r-2-a' }, rng).ok).toBe(false);
    expect(applyAction(state, 'p1', { type: 'play', cardId: 'b-9-a' }, rng).ok).toBe(false);
    expect(applyAction(state, 'p1', { type: 'play', cardId: 'w-0' }, rng).ok).toBe(false);

    const wildOk = applyAction(
      state,
      'p1',
      { type: 'play', cardId: 'w-0', chosenColor: 'green' },
      rng
    );
    expect(wildOk.ok).toBe(true);
    if (wildOk.ok) {
      expect(wildOk.state.currentColor).toBe('green');
      expect(wildOk.state.turn).toBe(1);
    }
  });
});

describe('action cards', () => {
  it('handles skip', () => {
    const state = makeState({
      hands: {
        p1: [
          { id: 'r-skip-a', color: 'red', value: 'skip' },
          { id: 'r-1-a', color: 'red', value: '1' },
        ],
        p2: [{ id: 'b-2-a', color: 'blue', value: '2' }],
        p3: [{ id: 'g-3-a', color: 'green', value: '3' }],
      },
    });
    const res = applyAction(state, 'p1', { type: 'play', cardId: 'r-skip-a' }, createRng(1));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.turn).toBe(2);
      expect(res.events.some((e) => e.type === 'skip' && e.playerId === 'p2')).toBe(true);
    }
  });

  it('handles reverse in 3-player vs 2-player games', () => {
    const state3 = makeState({
      hands: {
        p1: [
          { id: 'r-reverse-a', color: 'red', value: 'reverse' },
          { id: 'r-1-a', color: 'red', value: '1' },
        ],
        p2: [{ id: 'b-2-a', color: 'blue', value: '2' }],
        p3: [{ id: 'g-3-a', color: 'green', value: '3' }],
      },
    });
    const res3 = applyAction(state3, 'p1', { type: 'play', cardId: 'r-reverse-a' }, createRng(1));
    expect(res3.ok).toBe(true);
    if (res3.ok) {
      expect(res3.state.direction).toBe(-1);
      expect(res3.state.turn).toBe(2);
    }

    const state2 = makeState({
      players: p2,
      hands: {
        p1: [
          { id: 'r-reverse-a', color: 'red', value: 'reverse' },
          { id: 'r-1-a', color: 'red', value: '1' },
        ],
        p2: [{ id: 'b-2-a', color: 'blue', value: '2' }],
      },
    });
    const res2 = applyAction(state2, 'p1', { type: 'play', cardId: 'r-reverse-a' }, createRng(1));
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.state.direction).toBe(-1);
      expect(res2.state.turn).toBe(0); // acts as skip in 2-player
      expect(res2.events.some((e) => e.type === 'skip' && e.playerId === 'p2')).toBe(true);
    }
  });

  it('handles draw2 and wild4', () => {
    const state = makeState({
      hands: {
        p1: [
          { id: 'r-draw2-a', color: 'red', value: 'draw2' },
          { id: 'w4-0', color: null, value: 'wild4' },
          { id: 'r-1-a', color: 'red', value: '1' },
        ],
        p2: [{ id: 'b-2-a', color: 'blue', value: '2' }],
        p3: [{ id: 'g-3-a', color: 'green', value: '3' }],
      },
      drawPile: [
        { id: 'y-1-a', color: 'yellow', value: '1' },
        { id: 'y-2-a', color: 'yellow', value: '2' },
        { id: 'y-3-a', color: 'yellow', value: '3' },
        { id: 'y-4-a', color: 'yellow', value: '4' },
        { id: 'y-5-a', color: 'yellow', value: '5' },
        { id: 'y-6-a', color: 'yellow', value: '6' },
      ],
    });
    const res = applyAction(state, 'p1', { type: 'play', cardId: 'r-draw2-a' }, createRng(1));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.hands.p2).toHaveLength(3);
    expect(res.state.turn).toBe(2);

    const res2 = applyAction(
      { ...res.state, turn: 0 },
      'p1',
      { type: 'play', cardId: 'w4-0', chosenColor: 'blue' },
      createRng(1)
    );
    expect(res2.ok).toBe(true);
    if (res2.ok) {
      expect(res2.state.hands.p2).toHaveLength(7);
      expect(res2.state.currentColor).toBe('blue');
      expect(res2.state.turn).toBe(2);
    }
  });
});

describe('draw and pass', () => {
  it('allows playing or passing a playable drawn card, and auto-advances on unplayable', () => {
    const rng = createRng(1);
    const statePlayable = makeState({
      drawPile: [{ id: 'r-9-a', color: 'red', value: '9' }],
    });

    const drawn = applyAction(statePlayable, 'p1', { type: 'draw' }, rng);
    expect(drawn.ok).toBe(true);
    if (!drawn.ok) return;
    expect(drawn.state.pendingDraw).toEqual({ playerId: 'p1', cardIds: ['r-9-a'] });
    expect(drawn.state.turn).toBe(0);

    // Cannot play other card while pendingDraw is active
    expect(applyAction(drawn.state, 'p1', { type: 'play', cardId: 'r-1-a' }, rng).ok).toBe(false);

    // Can play the drawn card
    const played = applyAction(drawn.state, 'p1', { type: 'play', cardId: 'r-9-a' }, rng);
    expect(played.ok).toBe(true);
    if (played.ok) {
      expect(played.state.pendingDraw).toBeNull();
      expect(played.state.turn).toBe(1);
    }

    // Can pass instead
    const passed = applyAction(drawn.state, 'p1', { type: 'pass' }, rng);
    expect(passed.ok).toBe(true);
    if (passed.ok) {
      expect(passed.state.pendingDraw).toBeNull();
      expect(passed.state.turn).toBe(1);
      expect(passed.state.hands.p1).toHaveLength(2);
    }

    // Unplayable draw auto-advances
    const stateUnplayable = makeState({
      drawPile: [{ id: 'b-9-a', color: 'blue', value: '9' }],
    });
    const auto = applyAction(stateUnplayable, 'p1', { type: 'draw' }, rng);
    expect(auto.ok).toBe(true);
    if (auto.ok) {
      expect(auto.state.pendingDraw).toBeNull();
      expect(auto.state.turn).toBe(1);
    }
  });

  it('reshuffles discard pile when draw pile is empty', () => {
    const state = makeState({
      drawPile: [],
      discardPile: [
        { id: 'y-1-a', color: 'yellow', value: '1' },
        { id: 'g-2-a', color: 'green', value: '2' },
        { id: 'r-0', color: 'red', value: '0' },
      ],
    });
    const res = applyAction(state, 'p1', { type: 'draw' }, createRng(42));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.events.some((e) => e.type === 'reshuffle')).toBe(true);
      expect(res.state.discardPile).toHaveLength(1);
      expect(res.state.discardPile[0]!.id).toBe('r-0');
      expect(res.state.hands.p1).toHaveLength(2);
      expect(res.state.drawPile).toHaveLength(1);
    }
  });

  it('fills a No Mercy draw stack past the last recyclable discard', () => {
    const rng = createRng(42);
    const state = makeState({
      rules: { ...getDeckPresetRules('noMercy'), mercyLimit: 0 },
      drawPile: [],
      discardPile: [
        { id: 'recycle', color: 'blue', value: '1' },
        { id: 'top', color: null, value: 'wild10' },
      ],
      drawPenalty: 180,
      drawPenaltyMin: 10,
    });

    const result = applyAction(state, 'p1', { type: 'draw' }, rng);
    if (!result.ok) throw new Error(result.error);
    const hand = result.state.hands.p1!;
    expect(hand).toHaveLength(181);
    expect(hand[1]?.id).toBe('recycle');
    expect(result.state.discardPile.map((card) => card.id)).toEqual(['top']);
    const cards = [...Object.values(result.state.hands).flat(), ...result.state.drawPile];
    expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length);
  });

  it('supplies Flip draws with both faces set to the active side', () => {
    const state = makeState({
      rules: getDeckPresetRules('flip'),
      activeSide: 'dark',
      currentColor: 'teal',
      drawPile: [],
    });
    const result = applyAction(state, 'p1', { type: 'draw' }, createRng(42));
    if (!result.ok) throw new Error(result.error);
    const drawn = result.state.hands.p1!.at(-1)!;
    expect(drawn.light).toBeDefined();
    expect(drawn.dark).toEqual({ color: drawn.color, value: drawn.value });
  });
});

describe('UNO call, catch, win, and player view', () => {
  it('handles UNO call, catch, and closing catch window', () => {
    const rng = createRng(1);
    const state = makeState({
      hands: {
        p1: [
          { id: 'r-1-a', color: 'red', value: '1' },
          { id: 'r-2-a', color: 'red', value: '2' },
        ],
        p2: [{ id: 'r-3-a', color: 'red', value: '3' }],
        p3: [{ id: 'g-4-a', color: 'green', value: '4' }],
      },
    });

    // Forget to call UNO -> p1 becomes vulnerable
    const played = applyAction(state, 'p1', { type: 'play', cardId: 'r-1-a' }, rng);
    expect(played.ok).toBe(true);
    if (!played.ok) return;
    expect(played.state.unoVulnerable).toBe('p1');

    // p3 catches p1
    const caught = applyAction(played.state, 'p3', { type: 'catchUno', targetId: 'p1' }, rng);
    expect(caught.ok).toBe(true);
    if (caught.ok) {
      expect(caught.state.unoVulnerable).toBeNull();
      expect(caught.state.hands.p1).toHaveLength(3);
      expect(caught.events.some((e) => e.type === 'caught' && e.playerId === 'p1')).toBe(true);
    }

    // Window closes when p2 plays or draws
    const afterP2Draw = applyAction(played.state, 'p2', { type: 'draw' }, rng);
    expect(afterP2Draw.ok).toBe(true);
    if (afterP2Draw.ok) {
      expect(afterP2Draw.state.unoVulnerable).toBeNull();
      expect(
        applyAction(afterP2Draw.state, 'p3', { type: 'catchUno', targetId: 'p1' }, rng).ok
      ).toBe(false);
    }

    // Calling UNO beforehand prevents vulnerability
    const called = applyAction(state, 'p1', { type: 'callUno' }, rng);
    expect(called.ok).toBe(true);
    if (called.ok) {
      const safePlay = applyAction(called.state, 'p1', { type: 'play', cardId: 'r-1-a' }, rng);
      expect(safePlay.ok).toBe(true);
      if (safePlay.ok) {
        expect(safePlay.state.unoVulnerable).toBeNull();
      }
    }
  });

  it('detects win when hand becomes empty and hides other hands in view', () => {
    const state = makeState({
      hands: {
        p1: [{ id: 'r-1-a', color: 'red', value: '1' }],
        p2: [{ id: 'b-secret', color: 'blue', value: '2' }],
        p3: [{ id: 'g-secret', color: 'green', value: '3' }],
      },
    });

    const viewP1 = toPlayerView(state, 'p1', { p1: true, p2: true, p3: false });
    expect(viewP1.me.hand.map((c) => c.id)).toEqual(['r-1-a']);
    const serialized = JSON.stringify(viewP1);
    expect(serialized).not.toContain('b-secret');
    expect(serialized).not.toContain('g-secret');
    expect(serialized).not.toContain('y-4-a'); // draw pile hidden
    expect(viewP1.players.find((p) => p.id === 'p3')?.connected).toBe(false);

    const winRes = applyAction(state, 'p1', { type: 'play', cardId: 'r-1-a' }, createRng(1));
    expect(winRes.ok).toBe(true);
    if (winRes.ok) {
      expect(winRes.state.phase).toBe('finished');
      expect(winRes.state.winner).toBe('p1');
      expect(winRes.events.some((e) => e.type === 'win' && e.playerId === 'p1')).toBe(true);
    }
  });
});

describe('house rules', () => {
  it('clamps and sanitizes GameRules', () => {
    expect(sanitizeRules(null)).toEqual(DEFAULT_RULES);
    expect(
      sanitizeRules({
        deckId: 'noMercy',
        drawMode: 'untilPlayable',
        drawCount: 99,
        zeroRotate: 1,
        sevenSwap: false,
        stacking: 'yes',
        strictStacking: false,
        mercyLimit: 25,
      })
    ).toEqual({
      deckId: 'noMercy',
      drawMode: 'untilPlayable',
      drawCount: 5,
      zeroRotate: true,
      sevenSwap: false,
      nineRace: false,
      stacking: true,
      strictStacking: false,
      mercyLimit: 25,
      turnSeconds: 0,
    });
    expect(sanitizeRules({ drawCount: -3, mercyLimit: 5, deckId: 'bogus' })).toEqual({
      ...DEFAULT_RULES,
      drawCount: 1,
      strictStacking: true,
      mercyLimit: 10,
      deckId: 'classic',
    });
    expect(getDeckPresetRules('noMercy').mercyLimit).toBe(25);
    expect(getDeckPresetRules('noMercy').stacking).toBe(true);
    expect(getDeckPresetRules('allWild').stacking).toBe(true);
  });

  it('supports draw count = 3', () => {
    const rng = createRng(1);
    const stateWithPlayable = makeState({
      rules: { ...DEFAULT_RULES, drawMode: 'count', drawCount: 3 },
      drawPile: [
        { id: 'b-7-a', color: 'blue', value: '7' },
        { id: 'r-8-a', color: 'red', value: '8' },
        { id: 'g-9-a', color: 'green', value: '9' },
      ],
    });
    const drawn = applyAction(stateWithPlayable, 'p1', { type: 'draw' }, rng);
    expect(drawn.ok).toBe(true);
    if (!drawn.ok) return;
    expect(drawn.state.hands.p1).toHaveLength(4);
    expect(drawn.state.pendingDraw?.cardIds).toEqual(['r-8-a']);
    // Card not drawn in this batch cannot be played
    expect(applyAction(drawn.state, 'p1', { type: 'play', cardId: 'r-1-a' }, rng).ok).toBe(false);
    // Playable drawn card can be played
    const played = applyAction(drawn.state, 'p1', { type: 'play', cardId: 'r-8-a' }, rng);
    expect(played.ok).toBe(true);
    if (played.ok) {
      expect(played.state.turn).toBe(1);
    }

    // If none of the 3 drawn cards are playable, turn advances automatically
    const stateNoPlayable = makeState({
      rules: { ...DEFAULT_RULES, drawMode: 'count', drawCount: 3 },
      drawPile: [
        { id: 'b-7-a', color: 'blue', value: '7' },
        { id: 'y-8-a', color: 'yellow', value: '8' },
        { id: 'g-9-a', color: 'green', value: '9' },
      ],
    });
    const auto = applyAction(stateNoPlayable, 'p1', { type: 'draw' }, rng);
    expect(auto.ok).toBe(true);
    if (auto.ok) {
      expect(auto.state.hands.p1).toHaveLength(4);
      expect(auto.state.pendingDraw).toBeNull();
      expect(auto.state.turn).toBe(1);
    }
  });

  it('supports draw until playable and allows passing', () => {
    const rng = createRng(1);
    const state = makeState({
      rules: { ...DEFAULT_RULES, drawMode: 'untilPlayable' },
      drawPile: [
        { id: 'y-9-a', color: 'yellow', value: '9' },
        { id: 'r-6-a', color: 'red', value: '6' },
        { id: 'b-7-a', color: 'blue', value: '7' },
        { id: 'g-8-a', color: 'green', value: '8' },
      ],
    });

    const drawn = applyAction(state, 'p1', { type: 'draw' }, rng);
    expect(drawn.ok).toBe(true);
    if (!drawn.ok) return;
    // Popped g-8, b-7, then stopped at r-6
    expect(drawn.state.hands.p1).toHaveLength(4);
    expect(drawn.state.drawPile).toHaveLength(1);
    expect(drawn.state.pendingDraw).toEqual({ playerId: 'p1', cardIds: ['r-6-a'] });

    const passed = applyAction(drawn.state, 'p1', { type: 'pass' }, rng);
    expect(passed.ok).toBe(true);
    if (passed.ok) {
      expect(passed.state.turn).toBe(1);
      expect(passed.state.pendingDraw).toBeNull();
    }
  });

  it('rotates all hands on 0 in current direction, unless 0 wins the game', () => {
    const rng = createRng(1);
    const stateDir1 = makeState({
      rules: { ...DEFAULT_RULES, zeroRotate: true },
      hands: {
        p1: [
          { id: 'r-0-a', color: 'red', value: '0' },
          { id: 'r-1-a', color: 'red', value: '1' },
        ],
        p2: [{ id: 'b-2-a', color: 'blue', value: '2' }],
        p3: [{ id: 'g-3-a', color: 'green', value: '3' }],
      },
      discardPile: [{ id: 'r-9', color: 'red', value: '9' }],
      direction: 1,
    });
    const res1 = applyAction(stateDir1, 'p1', { type: 'play', cardId: 'r-0-a' }, rng);
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      expect(res1.events.some((e) => e.type === 'rotate' && e.direction === 1)).toBe(true);
      expect(res1.state.hands.p2.map((c) => c.id)).toEqual(['r-1-a']);
      expect(res1.state.hands.p3.map((c) => c.id)).toEqual(['b-2-a']);
      expect(res1.state.hands.p1.map((c) => c.id)).toEqual(['g-3-a']);
      expect(res1.state.unoVulnerable).toBeNull();
    }

    const stateDirNeg = makeState({
      ...stateDir1,
      direction: -1,
    });
    const resNeg = applyAction(stateDirNeg, 'p1', { type: 'play', cardId: 'r-0-a' }, rng);
    expect(resNeg.ok).toBe(true);
    if (resNeg.ok) {
      expect(resNeg.events.some((e) => e.type === 'rotate' && e.direction === -1)).toBe(true);
      expect(resNeg.state.hands.p3.map((c) => c.id)).toEqual(['r-1-a']);
      expect(resNeg.state.hands.p2.map((c) => c.id)).toEqual(['g-3-a']);
      expect(resNeg.state.hands.p1.map((c) => c.id)).toEqual(['b-2-a']);
    }

    // Playing 0 as final card wins immediately with no rotation
    const winState = makeState({
      rules: { ...DEFAULT_RULES, zeroRotate: true },
      hands: {
        p1: [{ id: 'r-0-a', color: 'red', value: '0' }],
        p2: [{ id: 'b-2-a', color: 'blue', value: '2' }],
        p3: [{ id: 'g-3-a', color: 'green', value: '3' }],
      },
      discardPile: [{ id: 'r-9', color: 'red', value: '9' }],
    });
    const winRes = applyAction(winState, 'p1', { type: 'play', cardId: 'r-0-a' }, rng);
    expect(winRes.ok).toBe(true);
    if (winRes.ok) {
      expect(winRes.state.phase).toBe('finished');
      expect(winRes.state.winner).toBe('p1');
      expect(winRes.events.some((e) => e.type === 'rotate')).toBe(false);
    }
  });

  it('swaps hands on 7 when rule is enabled, and ignores swapTargetId when off', () => {
    const rng = createRng(1);
    const state = makeState({
      rules: { ...DEFAULT_RULES, sevenSwap: true },
      hands: {
        p1: [
          { id: 'r-7-a', color: 'red', value: '7' },
          { id: 'r-1-a', color: 'red', value: '1' },
        ],
        p2: [{ id: 'b-2-a', color: 'blue', value: '2' }],
        p3: [
          { id: 'g-3-a', color: 'green', value: '3' },
          { id: 'g-4-a', color: 'green', value: '4' },
        ],
      },
    });

    // Missing or self target rejected
    expect(applyAction(state, 'p1', { type: 'play', cardId: 'r-7-a' }, rng).ok).toBe(false);
    expect(
      applyAction(state, 'p1', { type: 'play', cardId: 'r-7-a', swapTargetId: 'p1' }, rng).ok
    ).toBe(false);

    const swapped = applyAction(
      state,
      'p1',
      { type: 'play', cardId: 'r-7-a', swapTargetId: 'p3' },
      rng
    );
    expect(swapped.ok).toBe(true);
    if (swapped.ok) {
      expect(swapped.events.some((e) => e.type === 'swap' && e.targetId === 'p3')).toBe(true);
      expect(swapped.state.hands.p1.map((c) => c.id)).toEqual(['g-3-a', 'g-4-a']);
      expect(swapped.state.hands.p3.map((c) => c.id)).toEqual(['r-1-a']);
      expect(swapped.state.unoVulnerable).toBeNull();
    }

    // With rule off, no target needed
    const offState = { ...state, rules: { ...DEFAULT_RULES, sevenSwap: false } };
    const offRes = applyAction(offState, 'p1', { type: 'play', cardId: 'r-7-a' }, rng);
    expect(offRes.ok).toBe(true);
  });

  it('stacks +2 and +4 when stacking is enabled and resets on draw penalty', () => {
    const rng = createRng(1);
    const state = makeState({
      rules: { ...DEFAULT_RULES, stacking: true },
      hands: {
        p1: [
          { id: 'r-draw2-a', color: 'red', value: 'draw2' },
          { id: 'r-1-a', color: 'red', value: '1' },
        ],
        p2: [
          { id: 'b-draw2-a', color: 'blue', value: 'draw2' },
          { id: 'w4-0', color: null, value: 'wild4' },
          { id: 'r-9-a', color: 'red', value: '9' },
        ],
        p3: [{ id: 'g-3-a', color: 'green', value: '3' }],
      },
      drawPile: [
        { id: 'y-1-a', color: 'yellow', value: '1' },
        { id: 'y-2-a', color: 'yellow', value: '2' },
        { id: 'y-3-a', color: 'yellow', value: '3' },
        { id: 'y-4-a', color: 'yellow', value: '4' },
        { id: 'y-5-a', color: 'yellow', value: '5' },
        { id: 'y-6-a', color: 'yellow', value: '6' },
      ],
    });

    const step1 = applyAction(state, 'p1', { type: 'play', cardId: 'r-draw2-a' }, rng);
    expect(step1.ok).toBe(true);
    if (!step1.ok) return;
    expect(step1.state.drawPenalty).toBe(2);
    expect(step1.state.turn).toBe(1); // p2 not skipped yet

    // p2 cannot play a normal number card while penalty is pending
    expect(applyAction(step1.state, 'p2', { type: 'play', cardId: 'r-9-a' }, rng).ok).toBe(false);

    // p2 stacks +2 onto p3
    const step2 = applyAction(step1.state, 'p2', { type: 'play', cardId: 'b-draw2-a' }, rng);
    expect(step2.ok).toBe(true);
    if (!step2.ok) return;
    expect(step2.state.drawPenalty).toBe(4);
    expect(step2.state.turn).toBe(2); // p3's turn

    // p3 takes the penalty (draws 4, skipped back to p1, penalty resets)
    const step3 = applyAction(step2.state, 'p3', { type: 'draw' }, rng);
    expect(step3.ok).toBe(true);
    if (step3.ok) {
      expect(step3.state.hands.p3).toHaveLength(5);
      expect(step3.state.drawPenalty).toBe(0);
      expect(step3.state.turn).toBe(0);
      expect(step3.events.some((e) => e.type === 'skip' && e.playerId === 'p3')).toBe(true);
    }

    // +4 on +2 is allowed
    const wildStack = applyAction(
      step1.state,
      'p2',
      { type: 'play', cardId: 'w4-0', chosenColor: 'green' },
      rng
    );
    expect(wildStack.ok).toBe(true);
    if (wildStack.ok) {
      expect(wildStack.state.drawPenalty).toBe(6);
      expect(wildStack.state.currentColor).toBe('green');
    }
  });
});

describe('turn timer', () => {
  it('pauses during the 9 challenge and starts a fresh clock for the next turn', () => {
    const rng = createRng(22);
    const state = makeState({
      rules: { ...DEFAULT_RULES, nineRace: true, turnSeconds: 30 },
      turnDeadlineAt: 31_000,
    });
    state.hands.p1!.push({ id: 'nine', color: 'red', value: '9' });
    const play = applyAction(state, 'p1', { type: 'play', cardId: 'nine' }, rng, 30_999);
    if (!play.ok) throw new Error(play.error);
    expect(play.state.turnDeadlineAt).toBeNull();
    expect(expireTurn(play.state, rng, 50_000)).toBeNull();

    const raceId = play.state.pendingNineRace!.id;
    let current = play.state;
    for (const id of ['p1', 'p2', 'p3']) {
      const result = applyAction(current, id, { type: 'clickNine', raceId }, rng, 50_000);
      if (!result.ok) throw new Error(result.error);
      current = result.state;
    }
    expect(current.turn).toBe(1);
    expect(current.turnDeadlineAt).toBe(80_000);
  });

  it('keeps the deadline when a playable card is drawn and applies a fresh deadline after timeout', () => {
    const rng = createRng(22);
    const state = makeState({
      rules: { ...DEFAULT_RULES, turnSeconds: 30 },
      turnDeadlineAt: 31_000,
      drawPile: [
        { id: 'draw-a', color: 'blue', value: '3' },
        { id: 'draw-b', color: 'green', value: '7' },
        { id: 'playable', color: 'red', value: '2' },
      ],
    });
    const draw = applyAction(state, 'p1', { type: 'draw' }, rng, 22_000);
    if (!draw.ok) throw new Error(draw.error);
    expect(draw.state.pendingDraw?.cardIds).toEqual(['playable']);
    expect(draw.state.turnDeadlineAt).toBe(31_000);
    expect(expireTurn(draw.state, rng, 30_999)).toBeNull();

    const result = expireTurn(draw.state, rng, 31_000)!;
    expect(result.state.hands.p1).toHaveLength(4);
    expect(result.state.pendingDraw).toBeNull();
    expect(result.state.turn).toBe(1);
    expect(result.state.turnDeadlineAt).toBe(61_000);
  });

  it('adds the timeout penalty to a pending stack and applies the Mercy limit', () => {
    const rng = createRng(22);
    const state = makeState({
      rules: { ...getDeckPresetRules('noMercy'), mercyLimit: 10, turnSeconds: 30 },
      turnDeadlineAt: 31_000,
      drawPenalty: 10,
      drawPenaltyMin: 10,
    });
    const result = expireTurn(state, rng, 31_000)!;
    expect(result.events).toContainEqual({ type: 'draw', playerId: 'p1', count: 12 });
    expect(result.state.eliminated).toContain('p1');
    expect(result.state.drawPenalty).toBe(0);
    expect(result.state.turn).toBe(1);
  });
});

describe('new decks & deck mechanics', () => {
  it('creates all 5 decks with expected card counts and unique ids', () => {
    const expected: Array<[Parameters<typeof createDeck>[0], number]> = [
      ['classic', 108],
      ['flip', 112],
      ['noMercy', 168],
      ['allWild', 112],
      ['chaos', 132],
    ];
    for (const [deckId, count] of expected) {
      const deck = createDeck(deckId);
      expect(deck).toHaveLength(count);
      expect(new Set(deck.map((c) => c.id)).size).toBe(count);
    }

    // Flip deck guarantees light/dark faces and non-wild pairing for flip cards
    const flipDeck = createDeck('flip');
    for (const card of flipDeck) {
      expect(card.light).toBeDefined();
      expect(card.dark).toBeDefined();
      if (card.light?.value === 'flip') {
        expect(card.dark?.color).not.toBeNull();
      }
      if (card.dark?.value === 'flip') {
        expect(card.light?.color).not.toBeNull();
      }
    }
  });

  it('starts games properly across all 5 decks', () => {
    const rng = createRng(12);
    for (const deckId of ['classic', 'flip', 'noMercy', 'allWild', 'chaos'] as const) {
      const rules = getDeckPresetRules(deckId);
      const state = createGame(p3, rng, 100, rules);
      expect(state.activeSide).toBe('light');
      expect(state.eliminated).toEqual([]);
      expect(state.pendingRoulette).toBeNull();
      if (deckId === 'allWild') {
        expect(state.discardPile[0]!.value).toBe('wild');
      } else {
        expect(isNumberCard(state.discardPile[0]!)).toBe(true);
      }
    }
  });

  it('supports UNO Flip!: draw1, wild2, flip to dark side, draw5, skipAll, wildDrawColor', () => {
    const rng = createRng(5);
    const flipState = makeState({
      rules: getDeckPresetRules('flip'),
      hands: {
        p1: [
          {
            id: 'f-flip',
            color: 'red',
            value: 'flip',
            light: { color: 'red', value: 'flip' },
            dark: { color: 'purple', value: '7' },
          },
          {
            id: 'f-draw5',
            color: 'blue',
            value: '3',
            light: { color: 'blue', value: '3' },
            dark: { color: 'purple', value: 'draw5' },
          },
          {
            id: 'f-skipall',
            color: 'green',
            value: '4',
            light: { color: 'green', value: '4' },
            dark: { color: 'purple', value: 'skipAll' },
          },
        ],
        p2: [
          {
            id: 'f-p2',
            color: 'yellow',
            value: '5',
            light: { color: 'yellow', value: '5' },
            dark: { color: 'teal', value: '2' },
          },
        ],
        p3: [
          {
            id: 'f-p3',
            color: 'red',
            value: '6',
            light: { color: 'red', value: '6' },
            dark: { color: 'pink', value: 'wildDrawColor' },
          },
        ],
      },
      drawPile: [
        {
          id: 'f-d0',
          color: 'red',
          value: '1',
          light: { color: 'red', value: '1' },
          dark: { color: 'pink', value: '4' },
        },
        {
          id: 'f-d1',
          color: 'blue',
          value: '2',
          light: { color: 'blue', value: '2' },
          dark: { color: 'orange', value: '8' },
        },
        {
          id: 'f-d2',
          color: 'green',
          value: '3',
          light: { color: 'green', value: '3' },
          dark: { color: 'teal', value: '9' },
        },
        {
          id: 'f-d3',
          color: 'yellow',
          value: '4',
          light: { color: 'yellow', value: '4' },
          dark: { color: 'pink', value: '1' },
        },
        {
          id: 'f-d4',
          color: 'red',
          value: '5',
          light: { color: 'red', value: '5' },
          dark: { color: 'orange', value: '2' },
        },
        {
          id: 'f-d5',
          color: 'blue',
          value: '6',
          light: { color: 'blue', value: '6' },
          dark: { color: 'teal', value: '3' },
        },
        {
          id: 'f-d6',
          color: 'green',
          value: '7',
          light: { color: 'green', value: '7' },
          dark: { color: 'teal', value: '5' },
        },
      ],
      discardPile: [
        {
          id: 'f-top',
          color: 'red',
          value: '9',
          light: { color: 'red', value: '9' },
          dark: { color: 'pink', value: '6' },
        },
      ],
    });

    // Reject dark color on light side before flip
    expect(
      applyAction(
        flipState,
        'p1',
        { type: 'play', cardId: 'f-flip', chosenColor: 'purple' },
        rng
      ).ok
    ).toBe(true); // colored card ignores chosenColor; wild enforces side color

    // Test Light side draw1 and wild2 before flipping
    const lightDrawState = makeState({
      rules: getDeckPresetRules('flip'),
      hands: {
        p1: [
          { id: 'l-d1', color: 'red', value: 'draw1' },
          { id: 'l-w2', color: null, value: 'wild2' },
        ],
        p2: [{ id: 'l-p2', color: 'blue', value: '3' }],
        p3: [{ id: 'l-p3', color: 'green', value: '4' }],
      },
    });
    const d1Res = applyAction(lightDrawState, 'p1', { type: 'play', cardId: 'l-d1' }, rng);
    expect(d1Res.ok).toBe(true);
    if (d1Res.ok) {
      expect(d1Res.state.hands.p2).toHaveLength(2);
      expect(d1Res.state.turn).toBe(2);
    }
    const w2Res = applyAction(
      lightDrawState,
      'p1',
      { type: 'play', cardId: 'l-w2', chosenColor: 'green' },
      rng
    );
    expect(w2Res.ok).toBe(true);
    if (w2Res.ok) {
      expect(w2Res.state.currentColor).toBe('green');
      expect(w2Res.state.hands.p2).toHaveLength(3);
      expect(w2Res.state.turn).toBe(2);
    }

    // Flip to Dark side
    const flipped = applyAction(flipState, 'p1', { type: 'play', cardId: 'f-flip' }, rng);
    expect(flipped.ok).toBe(true);
    if (!flipped.ok) return;
    expect(flipped.state.activeSide).toBe('dark');
    expect(flipped.state.currentColor).toBe('purple');
    expect(flipped.state.hands.p1[0]!.value).toBe('draw5');
    expect(flipped.state.hands.p1[0]!.color).toBe('purple');
    expect(flipped.state.turn).toBe(1);

    // Light color rejected on dark side; p2 passes/plays back to p1 via p3
    const p2Draw = applyAction(flipped.state, 'p2', { type: 'draw' }, rng);
    expect(p2Draw.ok).toBe(true);
    if (!p2Draw.ok) return;
    expect(p2Draw.state.turn).toBe(2);

    const p3State = structuredClone(p2Draw.state);
    p3State.hands.p3 = [
      {
        id: 'f-wdc',
        color: null,
        value: 'wildDrawColor',
        light: { color: 'red', value: '6' },
        dark: { color: null, value: 'wildDrawColor' },
      },
      {
        id: 'f-p3-extra',
        color: 'teal',
        value: '9',
        light: { color: 'blue', value: '9' },
        dark: { color: 'teal', value: '9' },
      },
    ];
    // Light color 'red' rejected on dark side
    expect(
      applyAction(
        p3State,
        'p3',
        { type: 'play', cardId: 'f-wdc', chosenColor: 'red' },
        rng
      ).ok
    ).toBe(false);

    // p3 plays wildDrawColor choosing 'pink' -> p1 draws until hitting pink, skipped -> p2 turn
    const wdcRes = applyAction(
      p3State,
      'p3',
      { type: 'play', cardId: 'f-wdc', chosenColor: 'pink' },
      rng
    );
    expect(wdcRes.ok).toBe(true);
    if (!wdcRes.ok) return;
    expect(wdcRes.state.currentColor).toBe('pink');
    // p1 drew until pink (at least 1 card ending with color pink) and was skipped -> turn is p2 (idx 1)
    expect(wdcRes.state.turn).toBe(1);
    expect(wdcRes.state.hands.p1.some((c) => c.color === 'pink')).toBe(true);

    // Skip Everyone keeps turn on the player who played it
    const skipAllState = makeState({
      rules: getDeckPresetRules('flip'),
      activeSide: 'dark',
      currentColor: 'purple',
      discardPile: [{ id: 'd-top', color: 'purple', value: '1' }],
      hands: {
        p1: [
          { id: 'd-sa', color: 'purple', value: 'skipAll' },
          { id: 'd-n', color: 'purple', value: '2' },
        ],
        p2: [{ id: 'd-2', color: 'teal', value: '3' }],
        p3: [{ id: 'd-3', color: 'pink', value: '4' }],
      },
    });
    const saRes = applyAction(skipAllState, 'p1', { type: 'play', cardId: 'd-sa' }, rng);
    expect(saRes.ok).toBe(true);
    if (saRes.ok) {
      expect(saRes.state.turn).toBe(0);
      expect(saRes.events.some((e) => e.type === 'skipAll')).toBe(true);
    }
  });

  it('supports No Mercy: discardAll, escalating stacks, reverse+4, color roulette, and elimination', () => {
    const rng = createRng(3);

    // 1. Discard All drops all cards of matching color and keeps Discard All on top
    const discardAllState = makeState({
      rules: getDeckPresetRules('noMercy'),
      hands: {
        p1: [
          { id: 'nm-da', color: 'red', value: 'discardAll' },
          { id: 'nm-r3', color: 'red', value: '3' },
          { id: 'nm-r8', color: 'red', value: '8' },
          { id: 'nm-b1', color: 'blue', value: '1' },
        ],
        p2: [{ id: 'b-2', color: 'blue', value: '2' }],
        p3: [{ id: 'g-3', color: 'green', value: '3' }],
      },
    });
    const daRes = applyAction(discardAllState, 'p1', { type: 'play', cardId: 'nm-da' }, rng);
    expect(daRes.ok).toBe(true);
    if (!daRes.ok) return;
    expect(daRes.state.hands.p1.map((c) => c.id)).toEqual(['nm-b1']);
    expect(daRes.state.discardPile[daRes.state.discardPile.length - 1]!.id).toBe('nm-da');
    expect(
      daRes.events.some(
        (e) =>
          e.type === 'discardAll' &&
          e.count === 3 &&
          e.cardIds.join(',') === 'nm-r3,nm-r8,nm-da'
      )
    ).toBe(true);

    // 2. Escalating stacking: +2 -> +4 -> +6 -> +10; lower stack rejected
    const stackState = makeState({
      rules: getDeckPresetRules('noMercy'),
      hands: {
        p1: [
          { id: 'nm-w6', color: null, value: 'wild6' },
          { id: 'nm-r1', color: 'red', value: '1' },
        ],
        p2: [
          { id: 'nm-d2', color: 'blue', value: 'draw2' },
          { id: 'nm-w10', color: null, value: 'wild10' },
        ],
        p3: [{ id: 'g-3', color: 'green', value: '3' }],
      },
    });
    const s1 = applyAction(
      stackState,
      'p1',
      { type: 'play', cardId: 'nm-w6', chosenColor: 'blue' },
      rng
    );
    expect(s1.ok).toBe(true);
    if (!s1.ok) return;
    expect(s1.state.drawPenalty).toBe(6);
    expect(s1.state.drawPenaltyMin).toBe(6);

    // +2 cannot stack onto +6
    expect(
      canPlayNow(s1.state.hands.p2[0]!, {
        top: s1.state.discardPile[s1.state.discardPile.length - 1]!,
        currentColor: s1.state.currentColor,
        drawPenalty: s1.state.drawPenalty,
        drawPenaltyMin: s1.state.drawPenaltyMin,
        pendingDrawCardIds: [],
        deckId: 'noMercy',
      })
    ).toBe(false);
    expect(applyAction(s1.state, 'p2', { type: 'play', cardId: 'nm-d2' }, rng).ok).toBe(false);

    // +10 can stack onto +6
    const s2 = applyAction(
      s1.state,
      'p2',
      { type: 'play', cardId: 'nm-w10', chosenColor: 'red' },
      rng
    );
    expect(s2.ok).toBe(true);
    if (s2.ok) {
      expect(s2.state.drawPenalty).toBe(16);
      expect(s2.state.drawPenaltyMin).toBe(10);
    }

    // With strictStacking: false, +2 CAN stack onto +4 / +6
    const nonStrictState = {
      ...s1.state,
      rules: { ...s1.state.rules, strictStacking: false },
    };
    expect(
      canPlayNow(nonStrictState.hands.p2[0]!, {
        top: nonStrictState.discardPile[nonStrictState.discardPile.length - 1]!,
        currentColor: nonStrictState.currentColor,
        drawPenalty: nonStrictState.drawPenalty,
        drawPenaltyMin: nonStrictState.drawPenaltyMin,
        strictStacking: false,
        pendingDrawCardIds: [],
        deckId: 'noMercy',
      })
    ).toBe(true);
    const nonStrictRes = applyAction(nonStrictState, 'p2', { type: 'play', cardId: 'nm-d2' }, rng);
    expect(nonStrictRes.ok).toBe(true);
    if (nonStrictRes.ok) {
      expect(nonStrictRes.state.drawPenalty).toBe(8);
    }

    // 3. Wild Reverse +4 flips direction first and stacks onto the next player in new direction
    const rev4State = makeState({
      rules: getDeckPresetRules('noMercy'),
      hands: {
        p1: [
          { id: 'nm-wr4', color: null, value: 'wildReverse4' },
          { id: 'nm-r1', color: 'red', value: '1' },
        ],
        p2: [{ id: 'b-2', color: 'blue', value: '2' }],
        p3: [{ id: 'g-3', color: 'green', value: '3' }],
      },
    });
    const rev4Res = applyAction(
      rev4State,
      'p1',
      { type: 'play', cardId: 'nm-wr4', chosenColor: 'green' },
      rng
    );
    expect(rev4Res.ok).toBe(true);
    if (rev4Res.ok) {
      expect(rev4Res.state.direction).toBe(-1);
      expect(rev4Res.state.turn).toBe(2); // p3 receives the stack in reversed direction
      expect(rev4Res.state.drawPenalty).toBe(4);
    }

    // 4. Color Roulette + Mercy Rule elimination & auto-win
    const rouletteState = makeState({
      rules: { ...getDeckPresetRules('noMercy'), mercyLimit: 10 },
      hands: {
        p1: [
          { id: 'nm-cr', color: null, value: 'wildColorRoulette' },
          { id: 'nm-r1', color: 'red', value: '1' },
        ],
        p2: Array.from({ length: 8 }, (_, i) => ({
          id: `p2-${i}`,
          color: 'yellow' as const,
          value: '1' as const,
        })),
        p3: [{ id: 'g-3', color: 'green', value: '3' }],
      },
      drawPile: [
        { id: 'd-stop', color: 'blue', value: '5' },
        { id: 'd-miss2', color: 'red', value: '4' },
        { id: 'd-miss1', color: 'green', value: '2' },
      ],
    });
    const rStart = applyAction(rouletteState, 'p1', { type: 'play', cardId: 'nm-cr' }, rng);
    expect(rStart.ok).toBe(true);
    if (!rStart.ok) return;
    expect(rStart.state.pendingRoulette).toEqual({ targetPlayerId: 'p2', playedBy: 'p1' });
    expect(rStart.state.turn).toBe(1);

    // Other actions blocked during roulette
    expect(applyAction(rStart.state, 'p2', { type: 'draw' }, rng).ok).toBe(false);

    // p2 picks blue -> draws 3 cards (8 + 3 = 11 >= 10) -> eliminated!
    const rChoice = applyAction(
      rStart.state,
      'p2',
      { type: 'chooseRouletteColor', color: 'blue' },
      rng
    );
    expect(rChoice.ok).toBe(true);
    if (!rChoice.ok) return;
    expect(rChoice.state.eliminated).toEqual(['p2']);
    expect(rChoice.state.hands.p2).toEqual([]);
    expect(rChoice.state.turn).toBe(2); // p3's turn

    // Eliminated player cannot act
    expect(applyAction(rChoice.state, 'p2', { type: 'draw' }, rng).ok).toBe(false);

    // Eliminate p3 -> p1 wins automatically!
    const almostWin = structuredClone(rChoice.state);
    almostWin.drawPenalty = 9;
    almostWin.drawPile = Array.from({ length: 12 }, (_, i) => ({
      id: `extra-${i}`,
      color: 'red' as const,
      value: '7' as const,
    }));
    const p3Penalty = applyAction(almostWin, 'p3', { type: 'draw' }, rng);
    expect(p3Penalty.ok).toBe(true);
    if (p3Penalty.ok) {
      expect(p3Penalty.state.eliminated).toEqual(['p2', 'p3']);
      expect(p3Penalty.state.phase).toBe('finished');
      expect(p3Penalty.state.winner).toBe('p1');
    }
  });

  it('supports UNO All Wild! & Chaos Remix special cards', () => {
    const rng = createRng(9);
    const awState = makeState({
      rules: getDeckPresetRules('allWild'),
      hands: {
        p1: [
          { id: 'aw-ds', color: null, value: 'wildDoubleSkip' },
          { id: 'aw-td2', color: null, value: 'wildTargetDraw2' },
          { id: 'aw-swap', color: null, value: 'wildSwap' },
        ],
        p2: [{ id: 'aw-p2', color: null, value: 'wild' }],
        p3: [{ id: 'aw-p3', color: null, value: 'wild' }],
      },
      discardPile: [{ id: 'aw-top', color: null, value: 'wild' }],
    });

    // Double Skip in 3-player game skips p2 & p3 -> back to p1
    const dsRes = applyAction(awState, 'p1', { type: 'play', cardId: 'aw-ds' }, rng);
    expect(dsRes.ok).toBe(true);
    if (!dsRes.ok) return;
    expect(dsRes.state.turn).toBe(0);

    // Wild Targeted +2 forces p3 to draw 2 without skipping p2
    const tdRes = applyAction(
      dsRes.state,
      'p1',
      { type: 'play', cardId: 'aw-td2', targetPlayerId: 'p3' },
      rng
    );
    expect(tdRes.ok).toBe(true);
    if (!tdRes.ok) return;
    expect(tdRes.state.hands.p3).toHaveLength(3);
    expect(tdRes.state.turn).toBe(1);
  });

  it('swaps Chaos hands before allowing the player to choose a color', () => {
    const rng = createRng(9);
    const chaosState = makeState({
      rules: getDeckPresetRules('chaos'),
      hands: {
        p1: [
          { id: 'ch-ws', color: null, value: 'wildSwap' },
          { id: 'ch-r1', color: 'red', value: '1' },
        ],
        p2: [{ id: 'ch-b2', color: 'blue', value: '2' }],
        p3: [{ id: 'ch-g3', color: 'green', value: '3' }],
      },
    });
    expect(
      applyAction(chaosState, 'p1', { type: 'play', cardId: 'ch-ws' }, rng).ok
    ).toBe(false);
    const swap = applyAction(
      chaosState,
      'p1',
      { type: 'play', cardId: 'ch-ws', targetPlayerId: 'p3' },
      rng
    );
    expect(swap.ok).toBe(true);
    if (!swap.ok) return;
    expect(swap.state.currentColor).toBe('red');
    expect(swap.state.turn).toBe(0);
    expect(toPlayerView(swap.state, 'p1').me.hand.map((c) => c.id)).toEqual(['ch-g3']);
    expect(toPlayerView(swap.state, 'p3').me.hand.map((c) => c.id)).toEqual(['ch-r1']);
    expect(applyAction(swap.state, 'p1', { type: 'draw' }, rng).ok).toBe(false);
    expect(applyAction(swap.state, 'p3', { type: 'chooseSwapColor', color: 'green' }, rng).ok)
      .toBe(false);
    const choice = applyAction(swap.state, 'p1', { type: 'chooseSwapColor', color: 'green' }, rng);
    expect(choice.ok).toBe(true);
    if (!choice.ok) return;
    expect(choice.state.currentColor).toBe('green');
    expect(choice.state.pendingSwapColor).toBeNull();
    expect(choice.state.turn).toBe(1);
  });
});
