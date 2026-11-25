import { useEffect, useState } from 'react';
import { useGameAudio } from './audio/useGameAudio';
import { useGameStore } from './state/store';
import { GameScene } from './three/GameScene';
import { ConnectionBanner } from './ui/ConnectionBanner';
import { GameHUD } from './ui/GameHUD';
import { Home } from './ui/Home';
import { Lobby } from './ui/Lobby';
import { Settings } from './ui/Settings';

export function App() {
  const screen = useGameStore((s) => s.screen);
  const autoResume = useGameStore((s) => s.autoResume);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useGameAudio();

  useEffect(() => {
    autoResume();
  }, [autoResume]);

  return (
    <div className="app-root">
      <GameScene />
      <ConnectionBanner />

      {screen === 'home' && <Home onOpenSettings={() => setSettingsOpen(true)} />}
      {screen === 'lobby' && <Lobby onOpenSettings={() => setSettingsOpen(true)} />}
      {screen === 'game' && <GameHUD onOpenSettings={() => setSettingsOpen(true)} />}

      <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
