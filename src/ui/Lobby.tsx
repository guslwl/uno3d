import { useState } from 'react';
import { joinLink } from '../net/codes';
import { useGameStore } from '../state/store';

interface LobbyProps {
  onOpenSettings: () => void;
}

export function Lobby({ onOpenSettings }: LobbyProps) {
  const lobby = useGameStore((s) => s.lobby);
  const myId = useGameStore((s) => s.myId);
  const error = useGameStore((s) => s.error);
  const startGame = useGameStore((s) => s.startGame);
  const kickPlayer = useGameStore((s) => s.kickPlayer);
  const leaveLobby = useGameStore((s) => s.leaveLobby);
  const clearError = useGameStore((s) => s.clearError);

  const [copied, setCopied] = useState(false);

  if (!lobby) return null;

  const isHost = myId !== null && lobby.hostId === myId;
  const canStart = isHost && lobby.players.length >= 2;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinLink(lobby.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      window.prompt('Copy invite link:', joinLink(lobby.code));
    }
  };

  return (
    <div className="screen-backdrop">
      <button
        type="button"
        className="icon-btn floating-settings-btn"
        onClick={onOpenSettings}
        aria-label="Settings"
        title="Settings"
      >
        ⚙
      </button>

      <div className="card-panel lobby-panel">
        <div className="lobby-header">
          <div>
            <div className="field-label">Lobby Code</div>
            <div className="lobby-code">{lobby.code}</div>
          </div>
          <button type="button" className="btn btn-secondary" onClick={handleCopyLink}>
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
        </div>

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button type="button" className="dismiss-btn" onClick={clearError} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        <div className="field-label">Players ({lobby.players.length}/8)</div>
        <ul className="player-list">
          {lobby.players.map((p) => (
            <li key={p.id} className="player-row">
              <div className="player-info">
                <span
                  className={`status-dot ${p.connected ? 'dot-online' : 'dot-offline'}`}
                  title={p.connected ? 'Connected' : 'Disconnected'}
                />
                <span className="player-name">
                  {p.name}
                  {p.id === myId ? ' (You)' : ''}
                </span>
                {p.id === lobby.hostId && (
                  <span className="host-crown" title="Host">
                    👑
                  </span>
                )}
              </div>
              {isHost && p.id !== myId && (
                <button
                  type="button"
                  className="btn-kick"
                  onClick={() => kickPlayer(p.id)}
                  title={`Kick ${p.name}`}
                >
                  Kick
                </button>
              )}
            </li>
          ))}
        </ul>

        <div className="lobby-actions">
          {isHost ? (
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={startGame}
              disabled={!canStart}
            >
              {lobby.players.length < 2 ? 'Waiting for players (2+)' : 'Start Game'}
            </button>
          ) : (
            <div className="waiting-note">Waiting for host to start…</div>
          )}

          <button type="button" className="btn btn-ghost" onClick={leaveLobby}>
            Leave Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
