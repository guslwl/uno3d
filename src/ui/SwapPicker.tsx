import { useGameStore } from '../state/store';

export function SwapPicker() {
  const pendingSwapCardId = useGameStore((s) => s.pendingSwapCardId);
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const openSwapPicker = useGameStore((s) => s.openSwapPicker);
  const sendAction = useGameStore((s) => s.sendAction);

  if (!pendingSwapCardId || !view || !myId) return null;

  const opponents = view.players.filter((p) => p.id !== myId);

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Choose player to swap hands">
      <div className="card-panel modal-panel">
        <h2 className="modal-title">Swap Hands With</h2>
        <div className="swap-list">
          {opponents.map((p) => (
            <button
              key={p.id}
              type="button"
              className="swap-choice-btn"
              onClick={() =>
                sendAction({
                  type: 'play',
                  cardId: pendingSwapCardId,
                  swapTargetId: p.id,
                })
              }
            >
              <span>{p.name}</span>
              <span className="swap-count">
                {p.cardCount} card{p.cardCount === 1 ? '' : 's'}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => openSwapPicker(null)}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
