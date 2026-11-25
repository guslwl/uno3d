import { useGameStore } from '../state/store';

export function ConnectionBanner() {
  const screen = useGameStore((s) => s.screen);
  const connection = useGameStore((s) => s.connection);
  const retryConnection = useGameStore((s) => s.retryConnection);
  const leaveLobby = useGameStore((s) => s.leaveLobby);

  if (screen === 'home') return null;
  if (connection === 'idle' || connection === 'connected') return null;

  return (
    <div className={`conn-banner conn-${connection}`} role="status">
      <span>
        {connection === 'connecting' && 'Connecting to lobby…'}
        {connection === 'reconnecting' && 'Connection hiccup — reconnecting…'}
        {connection === 'lost' && 'Connection lost.'}
      </span>
      {connection === 'lost' && (
        <div className="conn-actions">
          <button type="button" className="btn-mini" onClick={retryConnection}>
            Retry
          </button>
          <button type="button" className="btn-mini btn-mini-ghost" onClick={leaveLobby}>
            Leave
          </button>
        </div>
      )}
    </div>
  );
}
