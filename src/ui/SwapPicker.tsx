import { useGameStore } from '../state/store';
import { getAvatarStyle } from './avatars';

export function SwapPicker() {
  const pendingPlay = useGameStore((s) => s.pendingPlay);
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const resolvePendingTarget = useGameStore((s) => s.resolvePendingTarget);
  const cancelPendingPlay = useGameStore((s) => s.cancelPendingPlay);

  if (
    !pendingPlay ||
    (pendingPlay.needsColor && !pendingPlay.chosenColor) ||
    !pendingPlay.needsTarget ||
    pendingPlay.targetPlayerId ||
    !view ||
    !myId
  ) {
    return null;
  }

  const opponents = view.players.filter((p) => p.id !== myId && !p.eliminated);
  const isDrawTarget = pendingPlay.targetKind === 'draw2';

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={isDrawTarget ? 'Choose player to draw 2 cards' : 'Choose player to swap hands'}
    >
      <div className="card-panel modal-panel">
        <h2 className="modal-title">
          {isDrawTarget ? 'Choose Target (+2)' : 'Swap Hands With'}
        </h2>
        <div className="swap-list">
          {opponents.map((p) => {
            const avatar = getAvatarStyle(p.name, p.id);
            return (
              <button
                key={p.id}
                type="button"
                className="swap-choice-btn"
                onClick={() => resolvePendingTarget(p.id)}
              >
                <span className="swap-choice-player">
                  <span
                    className="avatar-badge avatar-badge-sm"
                    style={{ background: avatar.bg, borderColor: avatar.ring }}
                  >
                    {avatar.initials}
                  </span>
                  <span>{p.name}</span>
                </span>
                <span className="swap-count">
                  {p.cardCount} card{p.cardCount === 1 ? '' : 's'}
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={cancelPendingPlay}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
