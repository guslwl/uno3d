import { useState } from 'react';
import { describeRules } from '../game/gameRules';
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
  const updateRules = useGameStore((s) => s.updateRules);
  const leaveLobby = useGameStore((s) => s.leaveLobby);
  const clearError = useGameStore((s) => s.clearError);

  const [copied, setCopied] = useState(false);

  if (!lobby) return null;

  const isHost = myId !== null && lobby.hostId === myId;
  const canStart = isHost && lobby.players.length >= 2;
  const rules = lobby.rules;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinLink(lobby.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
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

        <div className="rules-section">
          <div className="field-label">House Rules</div>
          {isHost ? (
            <div className="rules-controls">
              <div className="draw-mode-row">
                <div className="segmented" role="group" aria-label="Draw mode">
                  <button
                    type="button"
                    className={`seg-btn ${rules.drawMode === 'count' ? 'seg-btn-active' : ''}`}
                    onClick={() => updateRules({ drawMode: 'count' })}
                  >
                    Draw N cards
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${rules.drawMode === 'untilPlayable' ? 'seg-btn-active' : ''}`}
                    onClick={() => updateRules({ drawMode: 'untilPlayable' })}
                  >
                    Draw until playable
                  </button>
                </div>

                {rules.drawMode === 'count' && (
                  <div className="stepper" aria-label="Cards to draw">
                    <button
                      type="button"
                      className="stepper-btn"
                      disabled={rules.drawCount <= 1}
                      onClick={() => updateRules({ drawCount: rules.drawCount - 1 })}
                      aria-label="Decrease draw count"
                    >
                      −
                    </button>
                    <span className="stepper-val">{rules.drawCount}</span>
                    <button
                      type="button"
                      className="stepper-btn"
                      disabled={rules.drawCount >= 5}
                      onClick={() => updateRules({ drawCount: rules.drawCount + 1 })}
                      aria-label="Increase draw count"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>

              <label className="rule-toggle-row">
                <div>
                  <div className="rule-title">0 Rule</div>
                  <div className="rule-desc">All hands rotate in play direction</div>
                </div>
                <input
                  type="checkbox"
                  checked={rules.zeroRotate}
                  onChange={(e) => updateRules({ zeroRotate: e.target.checked })}
                />
              </label>

              <label className="rule-toggle-row">
                <div>
                  <div className="rule-title">7 Rule</div>
                  <div className="rule-desc">Swap hands with another player</div>
                </div>
                <input
                  type="checkbox"
                  checked={rules.sevenSwap}
                  onChange={(e) => updateRules({ sevenSwap: e.target.checked })}
                />
              </label>

              <label className="rule-toggle-row">
                <div>
                  <div className="rule-title">Stack +2 / +4</div>
                  <div className="rule-desc">Pass the draw penalty to the next player</div>
                </div>
                <input
                  type="checkbox"
                  checked={rules.stacking}
                  onChange={(e) => updateRules({ stacking: e.target.checked })}
                />
              </label>
            </div>
          ) : (
            <ul className="rules-readonly">
              {describeRules(rules).map((label) => (
                <li key={label} className="rule-chip-readonly">
                  {label}
                </li>
              ))}
            </ul>
          )}
        </div>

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
