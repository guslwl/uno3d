import { useEffect, useRef, useState, type FormEvent } from 'react';
import { extractHashJoinCode, normalizeCode } from '../net/codes';
import { getSavedName } from '../net/storage';
import { useGameStore } from '../state/store';

interface HomeProps {
  onOpenSettings: () => void;
}

export function Home({ onOpenSettings }: HomeProps) {
  const initialJoin = extractHashJoinCode() ?? '';
  const [name, setName] = useState(() => getSavedName());
  const [codeInput, setCodeInput] = useState(initialJoin);

  const connection = useGameStore((s) => s.connection);
  const error = useGameStore((s) => s.error);
  const createLobby = useGameStore((s) => s.createLobby);
  const joinByCode = useGameStore((s) => s.joinByCode);
  const clearError = useGameStore((s) => s.clearError);

  const nameRef = useRef<HTMLInputElement>(null);
  const busy = connection === 'connecting';

  useEffect(() => {
    if (initialJoin && nameRef.current) {
      nameRef.current.focus();
    }
  }, [initialJoin]);

  const trimmedName = name.trim();
  const normalizedCode = normalizeCode(codeInput);

  const handleCreate = () => {
    if (!trimmedName || busy) return;
    void createLobby(trimmedName);
  };

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmedName || normalizedCode.length < 4 || busy) return;
    joinByCode(normalizedCode, trimmedName);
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

      <div className="card-panel home-panel">
        <div className="brand-badge">3D MULTIPLAYER</div>
        <h1 className="game-title">
          <span className="title-u">U</span>
          <span className="title-n">N</span>
          <span className="title-o">O</span>
          <span className="title-3d">3D</span>
        </h1>
        <p className="subtitle">Create a table, share the code, and play with friends.</p>

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button type="button" className="dismiss-btn" onClick={clearError} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        <label className="field-label" htmlFor="player-name">
          Your Name
        </label>
        <input
          ref={nameRef}
          id="player-name"
          className="text-input"
          type="text"
          maxLength={16}
          placeholder="Enter nickname..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
          autoComplete="nickname"
        />

        <button
          type="button"
          className="btn btn-primary btn-lg"
          onClick={handleCreate}
          disabled={!trimmedName || busy}
        >
          {busy ? 'Connecting...' : 'Create Lobby'}
        </button>

        <div className="divider">
          <span>or join a friend</span>
        </div>

        <form className="join-row" onSubmit={handleJoin}>
          <input
            className="text-input code-input"
            type="text"
            placeholder="CODE or invite link"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            disabled={busy}
            aria-label="Lobby code or invite link"
          />
          <button
            type="submit"
            className="btn btn-secondary"
            disabled={!trimmedName || normalizedCode.length < 4 || busy}
          >
            Join
          </button>
        </form>
      </div>
    </div>
  );
}
