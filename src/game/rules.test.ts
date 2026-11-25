import { describe, expect, it } from 'vitest';
import { createDeck, isNumberCard } from './deck';
import { createRng } from './rng';
import { applyAction, canPlay, createGame } from './rules';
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
    turn: 0,
    direction: 1,
    phase: 'playing',
    pendingDraw: null,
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
    expect(drawn.state.pendingDraw).toEqual({ playerId: 'p1', cardId: 'r-9-a' });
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
});

describe('UNO call, catch, win, and player view', () => {
  it('handles UNO call, catch vulnerability, and closing catch window', () => {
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
