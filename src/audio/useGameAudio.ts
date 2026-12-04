import { useEffect, useRef } from 'react';
import { startMusic, stopMusic } from '../audio/music';
import {
  playCardSfx,
  playCaughtSfx,
  playDrawSfx,
  playErrorSfx,
  playReverseSfx,
  playShuffleSfx,
  playSkipSfx,
  playUnoSfx,
  playWinSfx,
  playYourTurnSfx,
} from '../audio/sfx';
import { useGameStore } from '../state/store';
import {
  DRAW_FLIGHT_DURATION,
  computeSequentialDrawDelay,
  computeStaggerDelay,
} from '../three/animMath';

export function useGameAudio(): void {
  const screen = useGameStore((s) => s.screen);
  const myId = useGameStore((s) => s.myId);
  const hasView = useGameStore((s) => s.view !== null);
  const turnPlayerId = useGameStore((s) => s.view?.turnPlayerId ?? null);
  const pendingEvents = useGameStore((s) => s.pendingEvents);
  const error = useGameStore((s) => s.error);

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
    if (screen === 'lobby' || screen === 'game') {
      startMusic();
    } else {
      stopMusic();
    }
  }, [screen]);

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
        case 'play':
          playCardSfx();
          break;
        case 'draw': {
          const steps = Math.min(ev.count, 20);
          for (let i = 0; i < steps; i++) {
            const delayMs = computeSequentialDrawDelay(i, DRAW_FLIGHT_DURATION) * 1000;
            schedule(() => playDrawSfx(0.92 + (i % 6) * 0.03), delayMs);
          }
          break;
        }
        case 'reshuffle':
        case 'rotate':
          playShuffleSfx();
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
        case 'reverse':
        case 'swap':
          playReverseSfx();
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
