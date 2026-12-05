import { describe, expect, it } from 'vitest';
import { getDeckPresetRules } from '../game/gameRules';
import { createRng } from '../game/rng';
import { applyAction, createGame } from '../game/rules';
import { toPlayerView } from '../game/view';
import { evaluateHandTransfer, getCardTransfer, getHandTransfers } from './handTransfers';
import { handLayout, opponentHandLayout, sortHand } from './layout';

const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));

describe('hand transfers', () => {
  it('routes the two fans of a 7 swap around opposite sides of the table', () => {
    const rng = createRng(3);
    const start = createGame(players.slice(0, 2), rng, 0, getDeckPresetRules('chaos'));
    const seven = { id: 'seven', value: '7', color: start.currentColor } as const;
    start.hands.a!.push(seven);
    const result = applyAction(start, 'a', { type: 'play', cardId: seven.id, targetPlayerId: 'b' }, rng);
    if (!result.ok) throw new Error(result.error);
    const before = toPlayerView(start, 'a');
    const after = toPlayerView(result.state, 'a');
    const events = result.events.map((event, i) => ({ seq: i + 1, event }));
    const transfers = getHandTransfers(before, after, events);

    const incoming = getCardTransfer(transfers.get('a'), 3, 7)!;
    const outgoing = getCardTransfer(transfers.get('b'), 3, 7)!;
    const localHand = sortHand(before.me.hand);
    const localFan = handLayout(localHand);
    const localAfter = handLayout(sortHand(after.me.hand));
    const outgoingOrigin = localFan.filter((_, i) => localHand[i]!.id !== seven.id)[3]!;
    const remoteFan = opponentHandLayout(1, 2, 7);

    expect(incoming.from).toEqual(remoteFan[3]);
    expect(outgoing.from).toEqual(outgoingOrigin);
    expect(evaluateHandTransfer(incoming, localAfter[3]!, 0)).toEqual(remoteFan[3]);
    expect(evaluateHandTransfer(incoming, localAfter[3]!, 1)).toEqual(localAfter[3]);
    expect(evaluateHandTransfer(incoming, localAfter[3]!, 0.5).position[0]).toBeGreaterThan(2);
    expect(evaluateHandTransfer(outgoing, remoteFan[3]!, 0.5).position[0]).toBeLessThan(-2);
  });

  it.each([-1, 1] as const)('rotates in direction %s and skips eliminated seats', (direction) => {
    const rng = createRng(3);
    const start = createGame(players, rng, 0, getDeckPresetRules('chaos'));
    start.hands.a!.push({ id: 'zero', value: '0', color: start.currentColor });
    start.eliminated = ['b'];
    start.hands.b = [];
    start.direction = direction;
    const result = applyAction(start, 'a', { type: 'play', cardId: 'zero' }, rng);
    if (!result.ok) throw new Error(result.error);
    const events = result.events.map((event, i) => ({ seq: i + 1, event }));
    const transfers = getHandTransfers(toPlayerView(start, 'a'), toPlayerView(result.state, 'a'), events);
    const sourceSeat = direction === 1 ? 3 : 2;
    const from = opponentHandLayout(sourceSeat, players.length, 7)[0];

    expect(transfers.has('b')).toBe(false);
    expect(transfers.get('a')?.origins[0]).toEqual(from);
    expect(Math.sign(transfers.get('a')!.sweep)).toBe(direction);
    expect(transfers.get(direction === 1 ? 'c' : 'd')?.origins).toHaveLength(7);
  });
});
