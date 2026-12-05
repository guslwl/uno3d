import { getCharacter } from './characters';
import type { Card, GameState, PlayerView } from './types';

function cloneCard(c: Card): Card {
  return {
    id: c.id,
    color: c.color,
    value: c.value,
    ...(c.light ? { light: { ...c.light } } : {}),
    ...(c.dark ? { dark: { ...c.dark } } : {}),
  };
}

export function toPlayerView(
  state: GameState,
  viewerId: string,
  connectedMap?: Record<string, boolean>,
  now = Date.now()
): PlayerView {
  const hand = state.hands[viewerId] ?? [];
  const topCard = state.discardPile[state.discardPile.length - 1]!;
  const discardTop = state.discardPile.slice(-10);
  const eliminated = state.eliminated ?? [];

  return {
    me: {
      id: viewerId,
      hand: hand.map(cloneCard),
    },
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      characterId: getCharacter(p.characterId).id,
      cardCount: state.hands[p.id]?.length ?? 0,
      connected: connectedMap ? connectedMap[p.id] ?? false : undefined,
      unoCalled: Boolean(state.unoCalled[p.id]),
      eliminated: eliminated.includes(p.id),
    })),
    topCard: cloneCard(topCard),
    discardTop: discardTop.map(cloneCard),
    drawCount: state.drawPile.length,
    currentColor: state.currentColor,
    activeSide: state.activeSide ?? 'light',
    turnPlayerId: state.players[state.turn]!.id,
    turnDeadlineAt: state.turnDeadlineAt ?? null,
    turnRemainingMs: state.turnDeadlineAt == null ? null : Math.max(0, state.turnDeadlineAt - now),
    direction: state.direction,
    phase: state.phase,
    rules: { ...state.rules },
    drawPenalty: state.drawPenalty,
    drawPenaltyMin: state.drawPenaltyMin ?? 0,
    pendingDrawCardIds:
      state.pendingDraw && state.pendingDraw.playerId === viewerId
        ? [...state.pendingDraw.cardIds]
        : [],
    pendingRoulette: state.pendingRoulette ? { ...state.pendingRoulette } : null,
    pendingSwapColor: state.pendingSwapColor ? { ...state.pendingSwapColor } : null,
    pendingNineRace: state.pendingNineRace
      ? { id: state.pendingNineRace.id, remainingPlayerIds: [...state.pendingNineRace.remainingPlayerIds] }
      : null,
    unoVulnerable: state.unoVulnerable,
    winner: state.winner,
  };
}
