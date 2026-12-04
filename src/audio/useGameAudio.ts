import { useEffect, useRef } from 'react';
import { startMusic, stopMusic } from '../audio/music';
import {
  playBigPenaltySfx,
  playCardSfx,
  playCaughtSfx,
  playDiscardCascadeSfx,
  playDrawSfx,
  playEliminatedSfx,
  playErrorSfx,
  playFlipSfx,
  playHeavySlamSfx,
  playReverseSfx,
  playRouletteLockSfx,
  playRouletteSpinSfx,
  playShuffleSfx,
  playSkipAllSfx,
  playSkipSfx,
  playTargetHitSfx,
  playUnoSfx,
  playWinSfx,
  playYourTurnSfx,
} from '../audio/sfx';
import { useGameStore } from '../state/store';
import { computeAdaptiveDrawDelay, computeStaggerDelay } from '../three/animMath';

export function useGameAudio(): void {
  const screen = useGameStore((s) => s.screen);
  const myId = useGameStore((s) => s.myId);
  const hasView = useGameStore((s) => s.view !== null);
  const turnPlayerId = useGameStore((s) => s.view?.turnPlayerId ?? null);
  const pendingEvents = useGameStore((s) => s.pendingEvents);
  const error = useGameStore((s) => s.error);
  const musicVolume = useGameStore((s) => s.settings.musicVolume);
  const muted = useGameStore((s) => s.settings.muted);

  const lastSeqRef = useRef(0);
  const prevTurnRef = useRef<string | null>(null);
  const prevErrorRef = useRef<string | null>(null);
  const prevHasViewRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const schedule = (fn: () => void, delayMs: number) => {
    if (delayMs <= 0) {
      fn();
      return;
    }
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
  };

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if ((screen === 'lobby' || screen === 'game') && musicVolume > 0 && !muted) {
      startMusic();
    } else {
      stopMusic();
    }
  }, [screen, musicVolume, muted]);

  // Initial deal riffle when entering a match
  useEffect(() => {
    if (hasView && !prevHasViewRef.current) {
      for (let i = 0; i < 5; i++) {
        const delayMs = computeStaggerDelay(i, 5, 0.075, 0.35) * 1000;
        schedule(() => playDrawSfx(0.9 + i * 0.04), delayMs);
      }
    }
    prevHasViewRef.current = hasView;
  }, [hasView]);

  useEffect(() => {
    for (const item of pendingEvents) {
      if (item.seq <= lastSeqRef.current) continue;
      lastSeqRef.current = item.seq;

      const ev = item.event;
      switch (ev.type) {
        case 'play': {
          playCardSfx();
          const val = ev.card.value;
          if (val === 'wild10') {
            schedule(() => playHeavySlamSfx('mega'), 380);
          } else if (val === 'wild6') {
            schedule(() => playHeavySlamSfx('heavy'), 350);
          } else if (
            val === 'wildReverse4' ||
            val === 'draw5' ||
            val === 'draw4' ||
            val === 'wild4'
          ) {
            schedule(() => playHeavySlamSfx('medium'), 310);
          } else if (val === 'wildDrawColor') {
            playBigPenaltySfx();
          }
          break;
        }
        case 'draw': {
          const steps = Math.min(ev.count, 20);
          for (let i = 0; i < steps; i++) {
            const delayMs = computeAdaptiveDrawDelay(i, steps) * 1000;
            schedule(() => playDrawSfx(0.92 + (i % 6) * 0.03), delayMs);
          }
          break;
        }
        case 'reshuffle':
        case 'rotate':
          playShuffleSfx();
          break;
        case 'discardAll':
          playDiscardCascadeSfx(ev.count);
          break;
        case 'flip':
          playFlipSfx();
          break;
        case 'eliminated':
          playEliminatedSfx();
          break;
        case 'uno':
          playUnoSfx();
          break;
        case 'caught':
          playCaughtSfx();
          break;
        case 'skip':
        case 'stack':
          playSkipSfx();
          break;
        case 'skipAll':
          playSkipAllSfx();
          break;
        case 'reverse':
        case 'swap':
          playReverseSfx();
          break;
        case 'rouletteStart':
          playRouletteSpinSfx();
          break;
        case 'rouletteResult':
          playRouletteLockSfx();
          break;
        case 'targetDraw':
          playTargetHitSfx();
          break;
        case 'win':
          playWinSfx();
          break;
      }
    }
  }, [pendingEvents]);

  useEffect(() => {
    if (turnPlayerId && myId && turnPlayerId === myId && prevTurnRef.current !== turnPlayerId) {
      playYourTurnSfx();
    }
    prevTurnRef.current = turnPlayerId;
  }, [turnPlayerId, myId]);

  useEffect(() => {
    if (error && error !== prevErrorRef.current) {
      playErrorSfx();
    }
    prevErrorRef.current = error;
  }, [error]);
}
