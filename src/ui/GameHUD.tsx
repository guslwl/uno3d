import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { COLOR_META } from '../game/colors';
import { getDeckDefinition } from '../game/deck';
import { describeRules } from '../game/gameRules';
import { useGameStore } from '../state/store';
import { ColorPicker } from './ColorPicker';
import { SwapPicker } from './SwapPicker';
import { WinnerOverlay } from './WinnerOverlay';

interface GameHUDProps {
  onOpenSettings: () => void;
}

interface CalloutState {
  id: number;
  text: string;
  tone: 'info' | 'warn' | 'uno' | 'dark' | 'danger';
}

interface FlashState {
  id: number;
  tone: 'dark' | 'light' | 'danger' | 'color';
  colorHex?: string;
}

export function GameHUD({ onOpenSettings }: GameHUDProps) {
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const error = useGameStore((s) => s.error);
  const eventLog = useGameStore((s) => s.eventLog);
  const pendingEvents = useGameStore((s) => s.pendingEvents);
  const sendAction = useGameStore((s) => s.sendAction);
  const leaveLobby = useGameStore((s) => s.leaveLobby);
  const clearError = useGameStore((s) => s.clearError);

  const [callout, setCallout] = useState<CalloutState | null>(null);
  const [flash, setFlash] = useState<FlashState | null>(null);
  const lastSeqRef = useRef(0);

  useEffect(() => {
    if (!view) return;
    let nextCallout: CalloutState | null = null;
    let nextFlash: FlashState | null = null;
    const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? 'Player';

    for (const item of pendingEvents) {
      if (item.seq <= lastSeqRef.current) continue;
      lastSeqRef.current = item.seq;

      const ev = item.event;
      if (ev.type === 'uno') {
        nextCallout = { id: item.seq, text: `${nameOf(ev.playerId)}: UNO!`, tone: 'uno' };
      } else if (ev.type === 'caught') {
        nextCallout = {
          id: item.seq,
          text: `CAUGHT ${nameOf(ev.playerId)}! +2`,
          tone: 'warn',
        };
      } else if (ev.type === 'eliminated') {
        nextCallout = {
          id: item.seq,
          text: `${nameOf(ev.playerId)} KNOCKED OUT! (${ev.handSize})`,
          tone: 'danger',
        };
        nextFlash = { id: item.seq, tone: 'danger' };
      } else if (ev.type === 'flip') {
        nextCallout = {
          id: item.seq,
          text: `FLIP TO ${ev.side.toUpperCase()} SIDE!`,
          tone: ev.side === 'dark' ? 'dark' : 'info',
        };
        nextFlash = { id: item.seq, tone: ev.side === 'dark' ? 'dark' : 'light' };
      } else if (ev.type === 'skipAll') {
        nextCallout = {
          id: item.seq,
          text: 'SKIP EVERYONE!',
          tone: 'info',
        };
      } else if (ev.type === 'discardAll') {
        nextCallout = {
          id: item.seq,
          text: `DISCARD ALL ${ev.color.toUpperCase()}! (${ev.count})`,
          tone: 'info',
        };
        nextFlash = { id: item.seq, tone: 'color', colorHex: COLOR_META[ev.color].hex };
      } else if (ev.type === 'rouletteStart') {
        nextCallout = {
          id: item.seq,
          text: `COLOR ROULETTE: ${nameOf(ev.playerId)}!`,
          tone: 'warn',
        };
      } else if (ev.type === 'rouletteResult') {
        nextCallout = {
          id: item.seq,
          text: `ROULETTE: ${ev.color.toUpperCase()} (+${ev.count})`,
          tone: 'warn',
        };
      } else if (ev.type === 'targetDraw') {
        nextCallout = {
          id: item.seq,
          text: `${nameOf(ev.targetId)} HIT +${ev.count}!`,
          tone: 'warn',
        };
      } else if (ev.type === 'stack') {
        nextCallout = { id: item.seq, text: `STACK +${ev.total}!`, tone: 'warn' };
      } else if (ev.type === 'swap') {
        nextCallout = {
          id: item.seq,
          text: `SWAP: ${nameOf(ev.playerId)} ⇄ ${nameOf(ev.targetId)}`,
          tone: 'info',
        };
      } else if (ev.type === 'rotate') {
        nextCallout = { id: item.seq, text: 'HANDS ROTATED!', tone: 'info' };
      } else if (ev.type === 'reverse') {
        nextCallout = { id: item.seq, text: 'REVERSE!', tone: 'info' };
      } else if (ev.type === 'skip') {
        nextCallout = { id: item.seq, text: `SKIPPED ${nameOf(ev.playerId)}!`, tone: 'warn' };
      } else if (ev.type === 'play') {
        switch (ev.card.value) {
          case 'wild4':
            nextCallout = { id: item.seq, text: 'WILD +4!', tone: 'warn' };
            break;
          case 'wildReverse4':
            nextCallout = { id: item.seq, text: 'REVERSE +4!', tone: 'danger' };
            break;
          case 'wild6':
            nextCallout = { id: item.seq, text: 'WILD +6!', tone: 'danger' };
            nextFlash = { id: item.seq, tone: 'danger' };
            break;
          case 'wild10':
            nextCallout = { id: item.seq, text: 'WILD +10!', tone: 'danger' };
            nextFlash = { id: item.seq, tone: 'danger' };
            break;
          case 'wildDrawColor':
            nextCallout = { id: item.seq, text: 'DRAW COLOR!', tone: 'dark' };
            break;
          case 'wildDoubleSkip':
            nextCallout = { id: item.seq, text: 'DOUBLE SKIP!', tone: 'warn' };
            break;
          case 'draw5':
            nextCallout = { id: item.seq, text: 'DRAW +5!', tone: 'danger' };
            break;
        }
      }
    }

    if (nextCallout) {
      setCallout(nextCallout);
    }
    if (nextFlash) {
      setFlash(nextFlash);
    }
  }, [pendingEvents, view]);

  useEffect(() => {
    if (!callout) return;
    const timer = setTimeout(() => setCallout(null), 1350);
    return () => clearTimeout(timer);
  }, [callout]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 580);
    return () => clearTimeout(timer);
  }, [flash]);

  if (!view || !myId) return null;

  const mePlayer = view.players.find((p) => p.id === myId);
  const amEliminated = Boolean(mePlayer?.eliminated);
  const isMyTurn = view.phase === 'playing' && !amEliminated && view.turnPlayerId === myId;
  const turnPlayer = view.players.find((p) => p.id === view.turnPlayerId);
  const vulnerablePlayer =
    !amEliminated && view.unoVulnerable && view.unoVulnerable !== myId
      ? view.players.find((p) => p.id === view.unoVulnerable && !p.eliminated)
      : null;
  const ruleChips = describeRules(view.rules).filter((label) => label !== 'Draw 1');
  const deckDef = getDeckDefinition(view.rules.deckId);
  const deckLabel =
    view.rules.deckId === 'flip'
      ? `${deckDef.shortName} · ${view.activeSide.toUpperCase()}`
      : deckDef.shortName;
  const mercyLimit = view.rules.mercyLimit;
  const mercyDanger = mercyLimit > 0 && view.me.hand.length >= mercyLimit - 5;
  const rouletteOther =
    view.pendingRoulette && view.pendingRoulette.targetPlayerId !== myId
      ? view.players.find((p) => p.id === view.pendingRoulette!.targetPlayerId)
      : null;

  return (
    <div className="hud-root">
      {flash && (
        <div
          key={flash.id}
          className={`screen-flash flash-${flash.tone}`}
          style={
            flash.colorHex
              ? ({ '--flash-color': flash.colorHex } as CSSProperties)
              : undefined
          }
          aria-hidden="true"
        />
      )}
      {/* Top bar */}
      <div className="hud-top">
        <div className="hud-top-left">
          <div className={`turn-pill ${isMyTurn ? 'turn-pill-mine' : ''}`}>
            {view.rules.deckId === 'allWild' ? (
              <span className="color-swatch color-swatch-rainbow" title="All Wild" />
            ) : (
              <span
                className="color-swatch"
                style={{ backgroundColor: COLOR_META[view.currentColor].hex }}
                title={`Current color: ${COLOR_META[view.currentColor].label}`}
              />
            )}
            <span className="turn-text">
              {view.phase === 'finished'
                ? 'Game Over'
                : amEliminated
                  ? 'Eliminated (Spectating)'
                  : isMyTurn
                    ? 'Your Turn!'
                    : `${turnPlayer?.name ?? 'Player'}'s Turn`}
            </span>
            {view.drawPenalty > 0 && !isMyTurn && (
              <span className="penalty-badge">+{view.drawPenalty} pending</span>
            )}
            <span
              className="direction-badge"
              title={view.direction === 1 ? 'Clockwise' : 'Counter-clockwise'}
            >
              {view.direction === 1 ? '↻' : '↺'}
            </span>
          </div>

          <div className="hud-rule-chips">
            <span
              className={`hud-rule-chip hud-deck-chip ${
                view.activeSide === 'dark' ? 'hud-deck-dark' : ''
              }`}
            >
              {deckLabel}
            </span>
            {mercyLimit > 0 && !amEliminated && (
              <span className={`hud-rule-chip mercy-pill ${mercyDanger ? 'mercy-pill-danger' : ''}`}>
                Hand {view.me.hand.length}/{mercyLimit}
              </span>
            )}
            {ruleChips.map((chip) => (
              <span key={chip} className="hud-rule-chip">
                {chip}
              </span>
            ))}
          </div>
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

      {/* Action callout popup */}
      {callout && (
        <div
          key={callout.id}
          className={`action-callout callout-${callout.tone}`}
          role="status"
          aria-live="polite"
        >
          {callout.text}
        </div>
      )}

      {/* Eliminated spectator banner */}
      {amEliminated && view.phase === 'playing' && (
        <div className="eliminated-banner" role="status">
          You hit the Mercy limit ({mercyLimit} cards) — spectating remaining players
        </div>
      )}

      {/* Roulette waiting banner */}
      {rouletteOther && view.phase === 'playing' && (
        <div className="roulette-banner" role="status">
          Waiting for {rouletteOther.name} to pick a Color Roulette color…
        </div>
      )}

      {/* Stack prompt banner */}
      {isMyTurn && view.drawPenalty > 0 && view.pendingRoulette === null && (
        <div className="stack-banner" role="status">
          Stack{' '}
          {view.rules.strictStacking && view.drawPenaltyMin > 0
            ? `+${view.drawPenaltyMin} or higher`
            : 'any draw card'}{' '}
          or click the deck to take {view.drawPenalty} cards
        </div>
      )}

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

      {/* Bottom action bar (shown only when Catch is available) */}
      {vulnerablePlayer && (
        <div className="hud-bottom">
          <button
            type="button"
            className="btn btn-catch"
            onClick={() => sendAction({ type: 'catchUno', targetId: vulnerablePlayer.id })}
          >
            Catch {vulnerablePlayer.name}! (+2)
          </button>
        </div>
      )}

      <ColorPicker />
      <SwapPicker />
      <WinnerOverlay />
    </div>
  );
}
