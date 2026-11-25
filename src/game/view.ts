import type { GameState, PlayerView } from './types';

export function toPlayerView(
  state: GameState,
  viewerId: string,
  connectedMap?: Record<string, boolean>
): PlayerView {
  const hand = state.hands[viewerId] ?? [];
  const topCard = state.discardPile[state.discardPile.length - 1]!;
  const discardTop = state.discardPile.slice(-10);

  return {
    me: {
      id: viewerId,
      hand: hand.map((c) => ({ ...c })),
    },
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      cardCount: state.hands[p.id]?.length ?? 0,
      connected: connectedMap ? connectedMap[p.id] ?? false : undefined,
      unoCalled: Boolean(state.unoCalled[p.id]),
    })),
    topCard: { ...topCard },
    discardTop: discardTop.map((c) => ({ ...c })),
    drawCount: state.drawPile.length,
    currentColor: state.currentColor,
    turnPlayerId: state.players[state.turn]!.id,
    direction: state.direction,
    phase: state.phase,
    rules: { ...state.rules },
    drawPenalty: state.drawPenalty,
    pendingDrawCardIds:
      state.pendingDraw && state.pendingDraw.playerId === viewerId
        ? [...state.pendingDraw.cardIds]
        : [],
    unoVulnerable: state.unoVulnerable,
    winner: state.winner,
  };
}
