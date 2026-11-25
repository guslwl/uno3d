interface AudioSettings {
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
}

interface AudioEngine {
  ctx: AudioContext;
  masterGain: GainNode;
  sfxGain: GainNode;
  musicGain: GainNode;
}

let engine: AudioEngine | null = null;
let currentSettings: AudioSettings = {
  musicVolume: 0.35,
  sfxVolume: 0.65,
  muted: false,
};

function applyGains() {
  if (!engine) return;
  const now = engine.ctx.currentTime;
  engine.masterGain.gain.setTargetAtTime(currentSettings.muted ? 0 : 1, now, 0.03);
  engine.sfxGain.gain.setTargetAtTime(currentSettings.sfxVolume, now, 0.03);
  engine.musicGain.gain.setTargetAtTime(currentSettings.musicVolume * 0.45, now, 0.05);
}

export function unlockAudio(): AudioEngine | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!engine) {
    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    const sfxGain = ctx.createGain();
    const musicGain = ctx.createGain();
    sfxGain.connect(masterGain);
    musicGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    engine = { ctx, masterGain, sfxGain, musicGain };
    applyGains();
  }

  if (engine.ctx.state === 'suspended') {
    void engine.ctx.resume().catch(() => {});
  }

  return engine;
}

export function getAudioEngine(): AudioEngine | null {
  return engine;
}

export function setAudioSettings(settings: AudioSettings): void {
  currentSettings = { ...settings };
  applyGains();
}
