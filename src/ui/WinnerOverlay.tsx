import { useGameStore } from '../state/store';

export function WinnerOverlay() {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const lobby = useGameStore((s) => s.lobby);
  const rematch = useGameStore((s) => s.rematch);
  const leaveLobby = useGameStore((s) => s.leaveLobby);

  if (!view || view.phase !== 'finished' || !view.winner) return null;

  const winnerPlayer = view.players.find((p) => p.id === view.winner);
  const isMe = view.winner === myId;
  const isHost = myId !== null && lobby?.hostId === myId;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Game over">
      <div className="card-panel modal-panel winner-panel">
        <div className="winner-trophy">🏆</div>
        <h2 className="modal-title">
          {isMe ? 'You Win!' : `${winnerPlayer?.name ?? 'Player'} Wins!`}
        </h2>
        <p className="subtitle">
          {isMe ? 'Nice hand!' : 'Better luck next round!'}
        </p>
        <div className="lobby-actions">
          {isHost ? (
            <button type="button" className="btn btn-primary btn-lg" onClick={rematch}>
              Play Again
            </button>
          ) : (
            <div className="waiting-note">Waiting for host to start a rematch…</div>
          )}
          <button type="button" className="btn btn-ghost" onClick={leaveLobby}>
            Leave Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
