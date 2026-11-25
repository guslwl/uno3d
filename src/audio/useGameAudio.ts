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

export function useGameAudio(): void {
  const screen = useGameStore((s) => s.screen);
  const myId = useGameStore((s) => s.myId);
  const turnPlayerId = useGameStore((s) => s.view?.turnPlayerId ?? null);
  const pendingEvents = useGameStore((s) => s.pendingEvents);
  const error = useGameStore((s) => s.error);

  const lastSeqRef = useRef(0);
  const prevTurnRef = useRef<string | null>(null);
  const prevErrorRef = useRef<string | null>(null);

  useEffect(() => {
    if (screen === 'lobby' || screen === 'game') {
      startMusic();
    } else {
      stopMusic();
    }
  }, [screen]);

  useEffect(() => {
    for (const item of pendingEvents) {
      if (item.seq <= lastSeqRef.current) continue;
      lastSeqRef.current = item.seq;

      const ev = item.event;
      switch (ev.type) {
        case 'play':
          playCardSfx();
          break;
        case 'draw':
          playDrawSfx();
          break;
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
