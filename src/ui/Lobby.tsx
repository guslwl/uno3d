import { useState } from 'react';
import { getCharacter } from '../game/characters';
import { DECK_LIST, getDeckDefinition } from '../game/deck';
import { DEFAULT_TURN_SECONDS, MAX_TURN_SECONDS, describeRules } from '../game/gameRules';
import { joinLink } from '../net/codes';
import { useGameStore } from '../state/store';
import { getAvatarStyle } from './avatars';

interface LobbyProps {
  onOpenSettings: () => void;
}

export function Lobby({ onOpenSettings }: LobbyProps) {
  const lobby = useGameStore((s) => s.lobby);
  const myId = useGameStore((s) => s.myId);
  const error = useGameStore((s) => s.error);
  const darkMode = useGameStore((s) => s.settings.darkMode);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const startGame = useGameStore((s) => s.startGame);
  const kickPlayer = useGameStore((s) => s.kickPlayer);
  const selectDeck = useGameStore((s) => s.selectDeck);
  const updateRules = useGameStore((s) => s.updateRules);
  const leaveLobby = useGameStore((s) => s.leaveLobby);
  const clearError = useGameStore((s) => s.clearError);

  const [copied, setCopied] = useState(false);

  if (!lobby) return null;

  const isHost = myId !== null && lobby.hostId === myId;
  const canStart = isHost && lobby.players.length >= 2;
  const rules = lobby.rules;
  const activeDeck = getDeckDefinition(rules.deckId);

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

      <div className="card-panel lobby-panel">
        <div className="lobby-topbar">
          <div>
            <div className="brand-badge">MATCH SETUP</div>
            <h2 className="lobby-title">Table Lobby</h2>
          </div>
          <div className="lobby-header">
            <div>
              <div className="field-label">Room Code</div>
              <div className="lobby-code">{lobby.code}</div>
            </div>
            <button type="button" className="btn btn-secondary" onClick={handleCopyLink}>
              {copied ? 'Copied!' : 'Copy Link'}
            </button>
          </div>
        </div>

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
            <button type="button" className="dismiss-btn" onClick={clearError} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        <div className="lobby-columns">
          {/* Left column: Roster & Match Actions */}
          <div className="lobby-col-left">
            <div className="field-label">Players ({lobby.players.length}/8)</div>
            <ul className="player-list">
              {lobby.players.map((p) => {
                const avatar = getAvatarStyle(p.name, p.id);
                return (
                  <li key={p.id} className="player-row">
                    <div className="player-info">
                      <span
                        className="avatar-badge"
                        style={{ background: avatar.bg, borderColor: avatar.ring }}
                      >
                        {avatar.initials}
                      </span>
                      <div className="player-meta">
                        <span className="player-name">
                          {p.name}
                          {p.id === myId ? ' (You)' : ''}
                        </span>
                        <span className="player-status-text">
                          <span
                            className={`status-dot ${p.connected ? 'dot-online' : 'dot-offline'}`}
                          />
                          {p.connected ? 'Ready' : 'Offline'}
                          {' · '}{getCharacter(p.characterId).name}
                          {p.id === lobby.hostId ? ' · Host' : ''}
                        </span>
                      </div>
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
                );
              })}
            </ul>

            <div className="lobby-actions">
              {isHost ? (
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  onClick={startGame}
                  disabled={!canStart}
                >
                  {lobby.players.length < 2 ? 'Waiting for players (2+)' : 'Start Match'}
                </button>
              ) : (
                <div className="waiting-note">Waiting for host to start…</div>
              )}

              <button type="button" className="btn btn-ghost" onClick={leaveLobby}>
                Leave Lobby
              </button>
            </div>
          </div>

          {/* Right column: Deck & House Rules */}
          <div className="lobby-col-right">
            <div className="rules-section">
              <div className="field-label">Deck Edition</div>
              {isHost ? (
                <div className="deck-grid" role="radiogroup" aria-label="UNO Deck">
                  {DECK_LIST.map((deck) => {
                    const selected = rules.deckId === deck.id;
                    return (
                      <button
                        key={deck.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`deck-card ${selected ? 'deck-card-active' : ''}`}
                        onClick={() => selectDeck(deck.id)}
                      >
                        <div className="deck-card-head">
                          <span className="deck-card-name">{deck.name}</span>
                          <span
                            className="deck-badge"
                            style={{ backgroundColor: deck.badgeColor }}
                          >
                            {deck.cardCount} cards
                          </span>
                        </div>
                        <div className="deck-card-tagline">{deck.tagline}</div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="deck-readonly">
                  <div className="deck-card-head">
                    <span className="deck-card-name">{activeDeck.name}</span>
                    <span
                      className="deck-badge"
                      style={{ backgroundColor: activeDeck.badgeColor }}
                    >
                      {activeDeck.cardCount} cards
                    </span>
                  </div>
                  <div className="deck-card-tagline">{activeDeck.tagline}</div>
                </div>
              )}
            </div>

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
                      <div className="rule-title">9 Rule</div>
                      <div className="rule-desc">When a 9 is played, the last player to click draws 2</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={rules.nineRace}
                      onChange={(e) => updateRules({ nineRace: e.target.checked })}
                    />
                  </label>

                  <label className="rule-toggle-row">
                    <div>
                      <div className="rule-title">Stack Draws</div>
                      <div className="rule-desc">
                        {rules.strictStacking
                          ? 'Stack equal or higher draw cards (≥)'
                          : 'Stack any draw card, even lower (+2 on +4)'}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={rules.stacking}
                      onChange={(e) => updateRules({ stacking: e.target.checked })}
                    />
                  </label>

                  {rules.stacking && (
                    <div className="segmented" role="group" aria-label="Stacking mode">
                      <button
                        type="button"
                        className={`seg-btn ${rules.strictStacking ? 'seg-btn-active' : ''}`}
                        onClick={() => updateRules({ strictStacking: true })}
                      >
                        Strict (≥)
                      </button>
                      <button
                        type="button"
                        className={`seg-btn ${!rules.strictStacking ? 'seg-btn-active' : ''}`}
                        onClick={() => updateRules({ strictStacking: false })}
                      >
                        Any draw
                      </button>
                    </div>
                  )}

                  <div className="rule-toggle-row">
                    <label className="mercy-toggle-label">
                      <div>
                        <div className="rule-title">Turn Timer</div>
                        <div className="rule-desc">Draw 2 if time runs out</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={rules.turnSeconds > 0}
                        onChange={(e) =>
                          updateRules({ turnSeconds: e.target.checked ? DEFAULT_TURN_SECONDS : 0 })
                        }
                      />
                    </label>
                    {rules.turnSeconds > 0 && (
                      <label className="turn-seconds-field">
                        <input
                          key={rules.turnSeconds}
                          className="text-input"
                          type="number"
                          min={1}
                          max={MAX_TURN_SECONDS}
                          step={1}
                          defaultValue={rules.turnSeconds}
                          aria-label="Seconds per turn"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          onBlur={(e) => {
                            const value = e.currentTarget.valueAsNumber;
                            const seconds = Number.isFinite(value)
                              ? Math.min(MAX_TURN_SECONDS, Math.max(1, Math.round(value)))
                              : rules.turnSeconds;
                            e.currentTarget.value = String(seconds);
                            if (seconds !== rules.turnSeconds) updateRules({ turnSeconds: seconds });
                          }}
                        />
                        <span aria-hidden="true">s</span>
                      </label>
                    )}
                  </div>

                  <div className="rule-toggle-row">
                    <label className="mercy-toggle-label">
                      <div>
                        <div className="rule-title">Mercy Rule</div>
                        <div className="rule-desc">Eliminate players reaching the card limit</div>
                      </div>
                      <input
                        type="checkbox"
                        checked={rules.mercyLimit > 0}
                        onChange={(e) =>
                          updateRules({ mercyLimit: e.target.checked ? 25 : 0 })
                        }
                      />
                    </label>

                    {rules.mercyLimit > 0 && (
                      <div className="stepper" aria-label="Mercy card limit">
                        <button
                          type="button"
                          className="stepper-btn"
                          disabled={rules.mercyLimit <= 15}
                          onClick={() =>
                            updateRules({ mercyLimit: Math.max(15, rules.mercyLimit - 5) })
                          }
                          aria-label="Decrease mercy limit"
                        >
                          −
                        </button>
                        <span className="stepper-val">{rules.mercyLimit}</span>
                        <button
                          type="button"
                          className="stepper-btn"
                          disabled={rules.mercyLimit >= 40}
                          onClick={() =>
                            updateRules({ mercyLimit: Math.min(40, rules.mercyLimit + 5) })
                          }
                          aria-label="Increase mercy limit"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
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
          </div>
        </div>
      </div>
    </div>
  );
}
