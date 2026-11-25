import type { Color } from '../game/types';
import { useGameStore } from '../state/store';
import { ColorPicker } from './ColorPicker';
import { WinnerOverlay } from './WinnerOverlay';

interface GameHUDProps {
  onOpenSettings: () => void;
}

const COLOR_HEX: Record<Color, string> = {
  red: '#e63946',
  yellow: '#f4b400',
  green: '#2a9d8f',
  blue: '#277da1',
};

export function GameHUD({ onOpenSettings }: GameHUDProps) {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const error = useGameStore((s) => s.error);
  const eventLog = useGameStore((s) => s.eventLog);
  const sendAction = useGameStore((s) => s.sendAction);
  const leaveLobby = useGameStore((s) => s.leaveLobby);
  const clearError = useGameStore((s) => s.clearError);

  if (!view || !myId) return null;

  const isMyTurn = view.phase === 'playing' && view.turnPlayerId === myId;
  const turnPlayer = view.players.find((p) => p.id === view.turnPlayerId);
  const mePlayer = view.players.find((p) => p.id === myId);
  const canCallUno =
    view.phase === 'playing' && view.me.hand.length <= 2 && !mePlayer?.unoCalled;
  const vulnerablePlayer =
    view.unoVulnerable && view.unoVulnerable !== myId
      ? view.players.find((p) => p.id === view.unoVulnerable)
      : null;

  return (
    <div className="hud-root">
      {/* Top bar */}
      <div className="hud-top">
        <div className={`turn-pill ${isMyTurn ? 'turn-pill-mine' : ''}`}>
          <span
            className="color-swatch"
            style={{ backgroundColor: COLOR_HEX[view.currentColor] }}
            title={`Current color: ${view.currentColor}`}
          />
          <span className="turn-text">
            {view.phase === 'finished'
              ? 'Game Over'
              : isMyTurn
                ? 'Your Turn!'
                : `${turnPlayer?.name ?? 'Player'}'s Turn`}
          </span>
          <span
            className="direction-badge"
            title={view.direction === 1 ? 'Clockwise' : 'Counter-clockwise'}
          >
            {view.direction === 1 ? '↻' : '↺'}
          </span>
        </div>

        <div className="hud-top-right">
          <button
            type="button"
            className="icon-btn"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
          >
            ⚙
          </button>
          <button type="button" className="btn-hud-leave" onClick={leaveLobby}>
            Leave
          </button>
        </div>
      </div>

      {/* Error toast */}
      {error && (
        <div className="hud-error" role="alert">
          <span>{error}</span>
          <button type="button" className="dismiss-btn" onClick={clearError} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}

      {/* Event log */}
      {eventLog.length > 0 && (
        <div className="event-log" aria-live="polite">
          {eventLog.map((entry) => (
            <div key={entry.id} className="event-log-item">
              {entry.text}
            </div>
          ))}
        </div>
      )}

      {/* Bottom action bar */}
      <div className="hud-bottom">
        {vulnerablePlayer && (
          <button
            type="button"
            className="btn btn-catch"
            onClick={() => sendAction({ type: 'catchUno', targetId: vulnerablePlayer.id })}
          >
            Catch {vulnerablePlayer.name}! (+2)
          </button>
        )}

        {isMyTurn && view.pendingDrawCardId ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => sendAction({ type: 'pass' })}
          >
            Pass Turn
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!isMyTurn}
            onClick={() => sendAction({ type: 'draw' })}
          >
            Draw ({view.drawCount})
          </button>
        )}

        <button
          type="button"
          className={`btn btn-uno ${canCallUno ? 'btn-uno-ready' : ''}`}
          disabled={!canCallUno}
          onClick={() => sendAction({ type: 'callUno' })}
        >
          UNO!
        </button>
      </div>

      <ColorPicker />
      <WinnerOverlay />
    </div>
  );
}
