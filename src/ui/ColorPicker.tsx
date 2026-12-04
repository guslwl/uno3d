import { COLOR_META, colorsForSide } from '../game/colors';
import { useGameStore } from '../state/store';

export function ColorPicker() {
  const pendingPlay = useGameStore((s) => s.pendingPlay);
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const resolvePendingColor = useGameStore((s) => s.resolvePendingColor);
  const cancelPendingPlay = useGameStore((s) => s.cancelPendingPlay);
  const sendAction = useGameStore((s) => s.sendAction);

  const isRoulette = Boolean(
    view && myId && view.pendingRoulette && view.pendingRoulette.targetPlayerId === myId
  );
  const isNormalWild = Boolean(pendingPlay && pendingPlay.needsColor && !pendingPlay.chosenColor);

  if (!isRoulette && !isNormalWild) return null;

  const side = view?.activeSide ?? 'light';
  const colors = colorsForSide(side);

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={isRoulette ? 'Color Roulette' : 'Choose wild color'}
    >
      <div className="card-panel modal-panel">
        <h2 className="modal-title">
          {isRoulette ? 'Color Roulette! Pick a Color' : 'Pick a Color'}
        </h2>
        {isRoulette && (
          <p className="subtitle">
            You&apos;ll draw cards until you hit this color
          </p>
        )}
        <div className="color-grid">
          {colors.map((c) => {
            const meta = COLOR_META[c];
            return (
              <button
                key={c}
                type="button"
                className="color-choice-btn"
                style={{ backgroundColor: meta.hex }}
                onClick={() => {
                  if (isRoulette) {
                    sendAction({ type: 'chooseRouletteColor', color: c });
                  } else {
                    resolvePendingColor(c);
                  }
                }}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
        {!isRoulette && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={cancelPendingPlay}
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
