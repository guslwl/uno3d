import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '../config';
import { DEFAULT_RULES, getDeckPresetRules } from '../game/gameRules';
import { createRng } from '../game/rng';
import { HostCore, LOCAL_CONN_ID, type HostSnapshot } from './hostCore';
import type { HostMsg } from './protocol';

interface SentMessage {
  connId: string;
  msg: HostMsg;
}

function makeHarness(seed = 7) {
  const sent: SentMessage[] = [];
  let now = 1000;
  let lastSnapshot: HostSnapshot | null = null;
  const core = new HostCore({
    code: 'ABC123',
    send: (connId, msg) => sent.push({ connId, msg }),
    persist: (snap) => {
      lastSnapshot = snap;
    },
    rng: createRng(seed),
    now: () => now,
  });

  const messagesFor = (connId: string) => sent.filter((s) => s.connId === connId).map((s) => s.msg);
  const lastStateFor = (connId: string) => {
    const states = messagesFor(connId).filter(
      (m): m is Extract<HostMsg, { type: 'state' }> => m.type === 'state'
    );
    return states[states.length - 1];
  };
  const lastLobbyFor = (connId: string) => {
    const lobbies = messagesFor(connId).filter(
      (m): m is Extract<HostMsg, { type: 'lobby' }> => m.type === 'lobby'
    );
    return lobbies[lobbies.length - 1];
  };

  return {
    core,
    sent,
    messagesFor,
    lastStateFor,
    lastLobbyFor,
    advanceTime: (ms: number) => {
      now += ms;
    },
    getLastSnapshot: () => lastSnapshot,
  };
}

describe('HostCore', () => {
  it('handles hello, roster, startGame, actions, and hides other hands', () => {
    const h = makeHarness(42);
    h.core.localHostJoin('tok-host', 'Host', 'luna');
    h.core.onConnect('c1');
    h.core.onMessage('c1', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-p2',
      name: 'Bob',
      characterId: 'umi',
    });

    const latestLobby = h.lastLobbyFor(LOCAL_CONN_ID);
    expect(latestLobby?.players.map((p) => p.name)).toEqual(['Host', 'Bob']);
    expect(latestLobby?.players.map((p) => p.characterId)).toEqual(['luna', 'umi']);
    expect(latestLobby?.rules).toEqual(DEFAULT_RULES);
    // Tokens are never broadcast
    expect(JSON.stringify(latestLobby)).not.toContain('tok-host');
    expect(JSON.stringify(latestLobby)).not.toContain('tok-p2');

    // Non-host cannot start
    h.core.onMessage('c1', { type: 'startGame' });
    expect(h.messagesFor('c1').some((m) => m.type === 'error')).toBe(true);

    // Host starts
    h.core.onMessage(LOCAL_CONN_ID, { type: 'startGame' });

    const hostState = h.lastStateFor(LOCAL_CONN_ID)!;
    const p2State = h.lastStateFor('c1')!;
    expect(hostState.view.me.hand).toHaveLength(7);
    expect(p2State.view.me.hand).toHaveLength(7);
    expect(hostState.view.players.map((p) => p.characterId)).toEqual(['luna', 'umi']);
    expect(p2State.view.players.map((p) => p.characterId)).toEqual(['luna', 'umi']);

    // Verify no card id from p2's hand appears anywhere in messages sent to host, and vice versa
    const hostMsgsSerialized = JSON.stringify(h.messagesFor(LOCAL_CONN_ID));
    for (const card of p2State.view.me.hand) {
      expect(hostMsgsSerialized).not.toContain(card.id);
    }
    const p2MsgsSerialized = JSON.stringify(h.messagesFor('c1'));
    for (const card of hostState.view.me.hand) {
      expect(p2MsgsSerialized).not.toContain(card.id);
    }

    // Turn 0 is Host: draw a card through HostCore
    h.core.onMessage(LOCAL_CONN_ID, { type: 'action', action: { type: 'draw' } });
    const afterDraw = h.lastStateFor(LOCAL_CONN_ID)!;
    expect(afterDraw.view.me.hand).toHaveLength(8);
  });

  it('allows only the host in the lobby to set rules, sanitizes them, and passes them to game', () => {
    const h = makeHarness(11);
    h.core.localHostJoin('tok-host', 'Host');
    h.core.onMessage('c1', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-p2',
      name: 'Bob',
    });

    // Non-host setRules rejected
    h.core.onMessage('c1', {
      type: 'setRules',
      rules: { ...DEFAULT_RULES, stacking: true },
    });
    expect(h.messagesFor('c1').some((m) => m.type === 'error')).toBe(true);
    expect(h.lastLobbyFor('c1')?.rules).toEqual(DEFAULT_RULES);

    // Host setRules sanitized and broadcast
    h.core.onMessage(LOCAL_CONN_ID, {
      type: 'setRules',
      rules: {
        deckId: 'classic',
        drawMode: 'count',
        drawCount: 99,
        zeroRotate: true,
        sevenSwap: true,
        nineRace: true,
        stacking: true,
        strictStacking: false,
        mercyLimit: 0,
        turnSeconds: 999,
      },
    });
    const expectedRules = {
      deckId: 'classic' as const,
      drawMode: 'count' as const,
      drawCount: 5,
      zeroRotate: true,
      sevenSwap: true,
      nineRace: true,
      stacking: true,
      strictStacking: false,
      mercyLimit: 0,
      turnSeconds: 300,
    };
    expect(h.lastLobbyFor(LOCAL_CONN_ID)?.rules).toEqual(expectedRules);
    expect(h.lastLobbyFor('c1')?.rules).toEqual(expectedRules);

    // Start game and verify view.rules matches
    h.core.onMessage(LOCAL_CONN_ID, { type: 'startGame' });
    expect(h.lastStateFor('c1')?.view.rules).toEqual(expectedRules);

    // Host cannot change rules during a game
    const prevErrors = h.messagesFor(LOCAL_CONN_ID).filter((m) => m.type === 'error').length;
    h.core.onMessage(LOCAL_CONN_ID, {
      type: 'setRules',
      rules: DEFAULT_RULES,
    });
    const newErrors = h.messagesFor(LOCAL_CONN_ID).filter((m) => m.type === 'error').length;
    expect(newErrors).toBe(prevErrors + 1);
  });

  it('reconnects by token and rejects new players mid-game or version mismatch', () => {
    const h = makeHarness(9);
    h.core.localHostJoin('tok-host', 'Host');
    h.core.onMessage('c1', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-p2',
      name: 'Bob',
      characterId: 'hana',
    });
    h.core.onMessage(LOCAL_CONN_ID, { type: 'startGame' });

    const originalHand = h.lastStateFor('c1')!.view.me.hand.map((c) => c.id);

    // Version mismatch rejected
    h.core.onMessage('c-old', {
      type: 'hello',
      version: PROTOCOL_VERSION + 99,
      token: 'tok-x',
      name: 'Old',
    });
    expect(h.messagesFor('c-old').some((m) => m.type === 'rejected')).toBe(true);

    // New player mid-game rejected
    h.core.onMessage('c-new', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-new',
      name: 'Late',
    });
    expect(h.messagesFor('c-new')).toContainEqual({
      type: 'rejected',
      reason: 'game in progress',
    });

    // Bob disconnects and reconnects on a new connection id
    h.core.onDisconnect('c1');
    h.core.onMessage('c2', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-p2',
      name: 'Bob',
    });

    const reconnectedState = h.lastStateFor('c2')!;
    expect(reconnectedState.view.me.hand.map((c) => c.id)).toEqual(originalHand);
    expect(reconnectedState.view.players.find((p) => p.name === 'Bob')?.connected).toBe(true);
    expect(reconnectedState.view.players.find((p) => p.name === 'Bob')?.characterId).toBe('hana');
  });

  it('applies the turn timeout exactly once, even when a late action beats the next tick', () => {
    const h = makeHarness();
    h.core.localHostJoin('tok-host', 'Host');
    h.core.onMessage('c1', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-p2',
      name: 'Bob',
    });
    h.core.onMessage(LOCAL_CONN_ID, {
      type: 'setRules',
      rules: { ...DEFAULT_RULES, turnSeconds: 30 },
    });
    h.core.onMessage(LOCAL_CONN_ID, { type: 'startGame' });
    expect(h.lastStateFor('c1')?.view.turnRemainingMs).toBe(30_000);

    h.advanceTime(29_999);
    h.core.tick();
    expect(h.lastStateFor('c1')?.view.turnPlayerId).toBe('p1');

    h.advanceTime(1);
    h.core.onMessage(LOCAL_CONN_ID, { type: 'action', action: { type: 'draw' } });
    const timeout = h.lastStateFor('c1')!;
    expect(timeout.view.turnPlayerId).toBe('p2');
    expect(timeout.view.players[0]?.cardCount).toBe(9);
    expect(timeout.view.turnRemainingMs).toBe(30_000);
    expect(timeout.events).toContainEqual({ type: 'turnTimeout', playerId: 'p1' });

    h.core.tick();
    expect(h.lastStateFor('c1')).toBe(timeout);
  });

  it('auto-draws and passes for disconnected player after 15s grace period', () => {
    const h = makeHarness(15);
    h.core.localHostJoin('tok-host', 'Host');
    h.core.onMessage('c1', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-p2',
      name: 'Bob',
    });
    h.core.onMessage(LOCAL_CONN_ID, { type: 'startGame' });

    // Host draws (and passes if playable) to pass turn to Bob
    h.core.onMessage(LOCAL_CONN_ID, { type: 'action', action: { type: 'draw' } });
    if (h.lastStateFor(LOCAL_CONN_ID)!.view.pendingDrawCardIds.length > 0) {
      h.core.onMessage(LOCAL_CONN_ID, { type: 'action', action: { type: 'pass' } });
    }
    expect(h.lastStateFor(LOCAL_CONN_ID)!.view.turnPlayerId).toBe('p2');

    // Bob disconnects
    h.core.onDisconnect('c1');
    h.advanceTime(10_000);
    h.core.tick();
    // Still Bob's turn before 15s
    expect(h.lastStateFor(LOCAL_CONN_ID)!.view.turnPlayerId).toBe('p2');

    h.advanceTime(6_000);
    h.core.tick();
    // Auto-drew and advanced back to Host
    expect(h.lastStateFor(LOCAL_CONN_ID)!.view.turnPlayerId).toBe('p1');
    expect(h.lastStateFor(LOCAL_CONN_ID)!.view.players.find((p) => p.id === 'p2')?.cardCount).toBe(
      8
    );
  });

  it('supports deck preset selection and auto-resolves disconnected Color Roulette on tick', () => {
    const h = makeHarness(21);
    h.core.localHostJoin('tok-host', 'Host');
    h.core.onMessage('c1', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-p2',
      name: 'Bob',
    });

    const noMercyRules = getDeckPresetRules('noMercy');
    h.core.onMessage(LOCAL_CONN_ID, { type: 'setRules', rules: noMercyRules });
    expect(h.lastLobbyFor('c1')?.rules).toEqual(noMercyRules);

    h.core.onMessage(LOCAL_CONN_ID, { type: 'startGame' });
    const snap = h.core.snapshot();
    expect(snap.gameState).not.toBeNull();

    // Inject a pendingRoulette on Bob (p2) and restore into HostCore
    const gs = snap.gameState!;
    gs.turn = 1;
    gs.pendingRoulette = { targetPlayerId: 'p2', playedBy: 'p1' };
    gs.lastActionAt = 1000;
    let now = 20_000;
    const restored = HostCore.restore(
      { ...snap, gameState: gs },
      {
        send: (connId, msg) => h.sent.push({ connId, msg }),
        rng: createRng(21),
        now: () => now,
      }
    );
    restored.localHostJoin('tok-host', 'Host');
    // Bob remains disconnected past 15s grace period
    now += 16_000;
    restored.tick(now);

    const hostView = h.lastStateFor(LOCAL_CONN_ID)!.view;
    expect(hostView.pendingRoulette).toBeNull();
    expect(hostView.turnPlayerId).toBe('p1');
  });

  it('resumes a saved 9 challenge and penalizes a disconnected last player after the grace period', () => {
    const h = makeHarness();
    h.core.localHostJoin('tok-host', 'Host');
    h.core.onMessage('c1', {
      type: 'hello',
      version: PROTOCOL_VERSION,
      token: 'tok-p2',
      name: 'Bob',
    });
    h.core.onMessage(LOCAL_CONN_ID, { type: 'startGame' });

    const snap = h.core.snapshot();
    snap.gameState!.rules.nineRace = true;
    snap.gameState!.pendingNineRace = { id: 'nine:1000', remainingPlayerIds: ['p1', 'p2'] };
    const restored = HostCore.restore(snap, {
      send: (connId, msg) => h.sent.push({ connId, msg }),
      rng: createRng(7),
      now: () => 1000,
    });
    restored.localHostJoin('tok-host', 'Host');
    restored.onMessage(LOCAL_CONN_ID, {
      type: 'action',
      action: { type: 'clickNine', raceId: 'nine:1000' },
    });

    restored.tick(15_999);
    expect(h.lastStateFor(LOCAL_CONN_ID)?.view.pendingNineRace?.remainingPlayerIds).toEqual(['p2']);
    restored.tick(16_000);
    const result = h.lastStateFor(LOCAL_CONN_ID)!;
    expect(result.view.pendingNineRace).toBeNull();
    expect(result.view.players.find((p) => p.id === 'p2')?.cardCount).toBe(9);
    expect(result.events).toContainEqual({ type: 'ninePenalty', playerId: 'p2', count: 2 });
  });
});
