import { getAudioEngine } from './audio';

let lastHoverAt = 0;

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function playSwish(duration: number, startFreq: number, endFreq: number, peakGain: number) {
  const eng = getAudioEngine();
  if (!eng || eng.ctx.state !== 'running') return;
  const { ctx, sfxGain } = eng;
  const now = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, duration);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(1.5, now);
  filter.frequency.setValueAtTime(startFreq, now);
  filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + duration * 0.25);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(sfxGain);
  src.start(now);
  src.stop(now + duration);
}

function playTone(
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  peakGain: number,
  endFreq?: number
) {
  const eng = getAudioEngine();
  if (!eng || eng.ctx.state !== 'running') return;
  const { ctx, sfxGain } = eng;
  const t0 = ctx.currentTime + startOffset;

  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, t0);
  gain.gain.exponentialRampToValueAtTime(peakGain, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

  osc.connect(gain);
  gain.connect(sfxGain);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playCardSfx(): void {
  playSwish(0.11, 1400, 3200, 0.28);
  playTone(150, 0.03, 0.09, 'sine', 0.22, 65);
}

export function playDrawSfx(pitchScale = 1): void {
  const s = Math.max(0.7, Math.min(1.5, pitchScale));
  playSwish(0.1, 1800 * s, 2600 * s, 0.16);
}

export function playHoverSfx(): void {
  const now = performance.now();
  if (now - lastHoverAt < 55) return;
  lastHoverAt = now;
  playSwish(0.035, 2400, 3300, 0.05);
}

export function playShuffleSfx(): void {
  const eng = getAudioEngine();
  if (!eng || eng.ctx.state !== 'running') return;
  for (let i = 0; i < 4; i++) {
    setTimeout(() => playSwish(0.06, 1200 + i * 300, 2800, 0.15), i * 55);
  }
}

export function playYourTurnSfx(): void {
  playTone(523.25, 0, 0.14, 'triangle', 0.18);
  playTone(659.25, 0.09, 0.22, 'triangle', 0.2);
}

export function playTurnTimerSfx(): void {
  playTone(880, 0, 0.12, 'triangle', 0.22);
}

export function playUnoSfx(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => playTone(n, i * 0.065, 0.2, 'triangle', 0.22));
}

export function playCaughtSfx(): void {
  playTone(320, 0, 0.16, 'sawtooth', 0.14, 210);
  playTone(210, 0.13, 0.26, 'sawtooth', 0.14, 130);
}

export function playSkipSfx(): void {
  playTone(440, 0, 0.12, 'sine', 0.18, 220);
}

export function playReverseSfx(): void {
  playTone(340, 0, 0.1, 'sine', 0.16, 620);
  playTone(620, 0.09, 0.12, 'sine', 0.14, 380);
}

export function playWinSfx(): void {
  const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  fanfare.forEach((n, i) =>
    playTone(n, i * 0.09, i === fanfare.length - 1 ? 0.5 : 0.22, 'triangle', 0.24)
  );
}

export function playErrorSfx(): void {
  playTone(170, 0, 0.18, 'square', 0.12, 120);
}

export function playFlipSfx(): void {
  playSwish(0.14, 900, 3400, 0.22);
  setTimeout(() => playSwish(0.14, 3200, 1100, 0.2), 110);
  playTone(392, 0, 0.16, 'triangle', 0.16, 587.33);
  playTone(587.33, 0.11, 0.22, 'triangle', 0.18, 783.99);
}

export function playEliminatedSfx(): void {
  playTone(220, 0, 0.24, 'sawtooth', 0.16, 95);
  playTone(146.83, 0.15, 0.34, 'sine', 0.22, 65);
}

export function playBigPenaltySfx(): void {
  playTone(196, 0, 0.15, 'triangle', 0.22, 110);
  playTone(440, 0.06, 0.18, 'sawtooth', 0.11, 311.13);
}

export function playHeavySlamSfx(tier: 'medium' | 'heavy' | 'mega'): void {
  if (tier === 'mega') {
    playSwish(0.18, 800, 320, 0.34);
    playTone(130, 0, 0.28, 'sine', 0.32, 42);
    playTone(196, 0.02, 0.22, 'sawtooth', 0.16, 98);
    playTone(587.33, 0.05, 0.28, 'triangle', 0.2);
  } else if (tier === 'heavy') {
    playSwish(0.15, 950, 420, 0.28);
    playTone(150, 0, 0.22, 'sine', 0.26, 52);
    playTone(493.88, 0.04, 0.2, 'triangle', 0.16);
  } else {
    playSwish(0.12, 1100, 520, 0.22);
    playTone(165, 0, 0.16, 'sine', 0.22, 60);
  }
}

export function playTargetHitSfx(): void {
  playTone(740, 0, 0.08, 'triangle', 0.16, 980);
  playTone(220, 0.18, 0.16, 'sawtooth', 0.14, 110);
}

export function playRouletteSpinSfx(): void {
  const ticks = [0, 0.055, 0.12, 0.195, 0.28, 0.38];
  ticks.forEach((delay, idx) => {
    playTone(620 + idx * 45, delay, 0.04, 'triangle', 0.12);
  });
}

export function playRouletteLockSfx(): void {
  playTone(523.25, 0, 0.1, 'triangle', 0.18);
  playTone(783.99, 0.07, 0.22, 'triangle', 0.22);
}

export function playSkipAllSfx(): void {
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    playTone(freq, i * 0.055, 0.14, 'sine', 0.16, freq * 0.65);
  });
}

export function playDiscardCascadeSfx(count: number): void {
  const steps = Math.min(8, Math.max(1, count));
  for (let i = 0; i < steps; i++) {
    setTimeout(() => {
      playSwish(0.08, 1500 + i * 190, 3200, 0.18);
    }, i * 62);
  }
  setTimeout(() => {
    playTone(170, 0, 0.14, 'sine', 0.22, 70);
  }, steps * 62);
}
