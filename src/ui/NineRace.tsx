import { useEffect, useRef } from 'react';
import type { PendingNineRace } from '../game/types';
import { useGameStore } from '../state/store';

interface NineRaceProps {
  race: PendingNineRace;
  playerId: string;
}

export function NineRace({ race, playerId }: NineRaceProps) {
  const sendAction = useGameStore((s) => s.sendAction);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const waitingRef = useRef<HTMLParagraphElement>(null);
  const canClick = race.remainingPlayerIds.includes(playerId);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (!canClick) waitingRef.current?.focus();
  }, [canClick]);

  return (
    <dialog
      ref={dialogRef}
      className="card-panel nine-race-dialog"
      aria-labelledby="nine-race-title"
      onCancel={(event) => event.preventDefault()}
    >
      <h2 id="nine-race-title" className="modal-title">9 Rule</h2>
      {canClick ? (
        <>
          <p>Last to click draws 2 cards.</p>
          <button
            autoFocus
            type="button"
            className="btn btn-primary"
            onClick={() => sendAction({ type: 'clickNine', raceId: race.id })}
          >
            Click now!
          </button>
        </>
      ) : (
        <p ref={waitingRef} tabIndex={-1} role="status">
          Waiting for {race.remainingPlayerIds.length} more to click…
        </p>
      )}
    </dialog>
  );
}
