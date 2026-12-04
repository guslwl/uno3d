import { useGameStore } from '../state/store';
import { getAvatarStyle } from './avatars';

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
  const winnerAvatar = getAvatarStyle(winnerPlayer?.name ?? 'Player', view.winner);

  const standings = [...view.players].sort((a, b) => {
    if (a.id === view.winner) return -1;
    if (b.id === view.winner) return 1;
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    return a.cardCount - b.cardCount;
  });

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Game over">
      <div className="card-panel modal-panel winner-panel">
        <div className="winner-avatar-wrap">
          <span
            className="avatar-badge avatar-badge-lg"
            style={{ background: winnerAvatar.bg, borderColor: '#ffd166' }}
          >
            {winnerAvatar.initials}
          </span>
          <span className="winner-crown" aria-hidden="true">
            🏆
          </span>
        </div>

        <h2 className="modal-title">
          {isMe ? 'You Win!' : `${winnerPlayer?.name ?? 'Player'} Wins!`}
        </h2>
        <p className="subtitle">
          {isMe ? 'Victory at the table!' : 'Better luck next round!'}
        </p>

        <ul className="winner-standings">
          {standings.map((p, idx) => {
            const av = getAvatarStyle(p.name, p.id);
            const isWin = p.id === view.winner;
            return (
              <li
                key={p.id}
                className={`winner-standing-row ${isWin ? 'winner-standing-first' : ''}`}
              >
                <span className="winner-standing-left">
                  <span className="winner-rank">#{idx + 1}</span>
                  <span
                    className="avatar-badge avatar-badge-sm"
                    style={{ background: av.bg, borderColor: isWin ? '#ffd166' : av.ring }}
                  >
                    {av.initials}
                  </span>
                  <span>
                    {p.name}
                    {p.id === myId ? ' (You)' : ''}
                  </span>
                </span>
                <span className="winner-standing-right">
                  {isWin ? (
                    <span className="winner-badge">WINNER</span>
                  ) : p.eliminated ? (
                    <span className="seat-tag-out">OUT</span>
                  ) : (
                    <span>
                      {p.cardCount} card{p.cardCount === 1 ? '' : 's'}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>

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
