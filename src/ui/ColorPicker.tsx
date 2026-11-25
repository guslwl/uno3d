import type { Color } from '../game/types';
import { useGameStore } from '../state/store';

const COLOR_OPTIONS: { id: Color; label: string; hex: string }[] = [
  { id: 'red', label: 'Red', hex: '#e63946' },
  { id: 'yellow', label: 'Yellow', hex: '#f4b400' },
  { id: 'green', label: 'Green', hex: '#2a9d8f' },
  { id: 'blue', label: 'Blue', hex: '#277da1' },
];

export function ColorPicker() {
  const pendingWildCardId = useGameStore((s) => s.pendingWildCardId);
  const openWildPicker = useGameStore((s) => s.openWildPicker);
  const sendAction = useGameStore((s) => s.sendAction);

  if (!pendingWildCardId) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Choose wild color">
      <div className="card-panel modal-panel">
        <h2 className="modal-title">Pick a Color</h2>
        <div className="color-grid">
          {COLOR_OPTIONS.map((c) => (
            <button
              key={c.id}
              type="button"
              className="color-choice-btn"
              style={{ backgroundColor: c.hex }}
              onClick={() =>
                sendAction({
                  type: 'play',
                  cardId: pendingWildCardId,
                  chosenColor: c.id,
                })
              }
            >
              {c.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => openWildPicker(null)}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
