import { useGameStore } from '../state/store';
import { THEMES } from '../themes';

interface SettingsProps {
  open: boolean;
  onClose: () => void;
}

export function Settings({ open, onClose }: SettingsProps) {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);

  if (!open) return null;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="card-panel modal-panel settings-panel">
        <h2 className="modal-title">Settings</h2>

        <label className="setting-row">
          <span>Mute All</span>
          <input
            type="checkbox"
            checked={settings.muted}
            onChange={(e) => updateSettings({ muted: e.target.checked })}
          />
        </label>

        <label className="setting-row">
          <span>Dark Mode</span>
          <input
            type="checkbox"
            checked={settings.darkMode}
            onChange={(e) => updateSettings({ darkMode: e.target.checked })}
          />
        </label>

        <label className="setting-slider">
          <div className="setting-slider-head">
            <span>Music Volume</span>
            <span>{Math.round(settings.musicVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.musicVolume}
            onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })}
          />
        </label>

        <label className="setting-slider">
          <div className="setting-slider-head">
            <span>SFX Volume</span>
            <span>{Math.round(settings.sfxVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.sfxVolume}
            onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
          />
        </label>

        <label className="setting-slider">
          <div className="setting-slider-head">
            <span>Atmosphere</span>
          </div>
          <select
            className="text-input"
            value={settings.themeId}
            onChange={(e) => updateSettings({ themeId: e.target.value })}
          >
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>

        <button type="button" className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
