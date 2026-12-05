import { useEffect, useRef, useState, type FormEvent } from 'react';
import { extractHashJoinCode, normalizeCode } from '../net/codes';
import { getSavedCharacterId, getSavedName } from '../net/storage';
import { useGameStore } from '../state/store';
import { CharacterPicker } from './CharacterPicker';

interface HomeProps {
  onOpenSettings: () => void;
}

export function Home({ onOpenSettings }: HomeProps) {
  const initialJoin = extractHashJoinCode() ?? '';
  const [name, setName] = useState(() => getSavedName());
  const [characterId, setCharacterId] = useState(getSavedCharacterId);
  const [codeInput, setCodeInput] = useState(initialJoin);

  const connection = useGameStore((s) => s.connection);
  const error = useGameStore((s) => s.error);
  const darkMode = useGameStore((s) => s.settings.darkMode);
  const updateSettings = useGameStore((s) => s.updateSettings);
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
    void createLobby(trimmedName, characterId);
  };

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    if (!trimmedName || normalizedCode.length < 4 || busy) return;
    joinByCode(normalizedCode, trimmedName, characterId);
  };

  return (
    <div className="screen-backdrop home-backdrop">
      <div className="floating-top-controls">
        <button
          type="button"
          className="icon-btn"
          onClick={() => updateSettings({ darkMode: !darkMode })}
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          title={darkMode ? 'Light Mode' : 'Dark Mode'}
        >
          {darkMode ? '☀' : '🌙'}
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Settings"
        >
          ⚙
        </button>
      </div>

      <div className="card-panel home-panel">
        <div className="brand-badge">CONSOLE EDITION · 3D MULTIPLAYER</div>

        <div className="uno-hero-emblem" aria-label="UNO 3D">
          <div className="uno-hero-oval">
            <h1 className="uno-hero-text">
              <span className="uno-hero-word">UNO</span>
              <span className="uno-hero-3d">3D</span>
            </h1>
          </div>
        </div>

        <p className="subtitle">Pick a deck, deal the cards, and rule the table.</p>

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button type="button" className="dismiss-btn" onClick={clearError} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        <label className="field-label" htmlFor="player-name">
          Player Name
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

        <CharacterPicker value={characterId} onChange={setCharacterId} disabled={busy} />

        <button
          type="button"
          className="btn btn-primary btn-lg"
          onClick={handleCreate}
          disabled={!trimmedName || busy}
        >
          {busy ? 'Connecting...' : 'Create Table'}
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
