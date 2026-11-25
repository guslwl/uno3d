import { getAudioEngine } from './audio';

// Gentle 4-chord lo-fi progression (Fmaj7 - Em7 - Dm7 - Cmaj7)
const CHORDS: number[][] = [
  [174.61, 220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94, 293.66],
  [146.83, 174.61, 220.0, 261.63],
  [130.81, 164.81, 196.0, 246.94],
];

const ARP_OFFSETS = [0, 1, 2, 3, 2, 1, 3, 2];
const STEP_SEC = 0.48;
const LOOKAHEAD_SEC = 0.25;

let timer: ReturnType<typeof setInterval> | null = null;
let nextNoteTime = 0;
let stepIndex = 0;

function scheduleStep(time: number, step: number) {
  const eng = getAudioEngine();
  if (!eng || eng.ctx.state !== 'running') return;
  const { ctx, musicGain } = eng;

  const chordIdx = Math.floor(step / 8) % CHORDS.length;
  const beatInBar = step % 8;
  const chord = CHORDS[chordIdx]!;

  // Soft pad on the downbeat of each 8-step bar
  if (beatInBar === 0) {
    const padDur = STEP_SEC * 7.6;
    for (const freq of chord) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.09, time + 0.5);
      gain.gain.setValueAtTime(0.075, time + padDur - 0.6);
      gain.gain.exponentialRampToValueAtTime(0.001, time + padDur);

      osc.connect(gain);
      gain.connect(musicGain);
      osc.start(time);
      osc.stop(time + padDur + 0.05);
    }
  }

  // Soft pentatonic pluck arpeggio
  const arpNoteIdx = ARP_OFFSETS[beatInBar]!;
  const noteFreq = chord[arpNoteIdx]! * 2;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(noteFreq, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1400, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.075, time + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, time + STEP_SEC * 0.9);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(musicGain);
  osc.start(time);
  osc.stop(time + STEP_SEC);
}

export function startMusic(): void {
  const eng = getAudioEngine();
  if (!eng) return;
  if (timer !== null) return;

  nextNoteTime = eng.ctx.currentTime + 0.08;
  timer = setInterval(() => {
    const active = getAudioEngine();
    if (!active || active.ctx.state !== 'running') return;
    while (nextNoteTime < active.ctx.currentTime + LOOKAHEAD_SEC) {
      scheduleStep(nextNoteTime, stepIndex);
      nextNoteTime += STEP_SEC;
      stepIndex++;
    }
  }, 80);
}

export function stopMusic(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}
