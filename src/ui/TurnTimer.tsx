import { useEffect, useRef, useState } from 'react';
import { playTurnTimerSfx } from '../audio/sfx';

interface TurnTimerProps {
  remainingMs: number;
  isMyTurn: boolean;
}

export function TurnTimer({ remainingMs, isMyTurn }: TurnTimerProps) {
  const [seconds, setSeconds] = useState(() => Math.ceil(remainingMs / 1000));
  const lastBeep = useRef(6);

  useEffect(() => {
    const deadline = performance.now() + remainingMs;
    let timeout: ReturnType<typeof setTimeout>;
    const tick = () => {
      const remaining = Math.max(0, deadline - performance.now());
      const next = Math.ceil(remaining / 1000);
      setSeconds(next);
      if (isMyTurn && next > 0 && next < lastBeep.current) {
        lastBeep.current = next;
        playTurnTimerSfx();
      }
      if (next > 0) {
        timeout = setTimeout(tick, remaining - (next - 1) * 1000 + 5);
      }
    };
    tick();
    return () => clearTimeout(timeout);
  }, [remainingMs, isMyTurn]);

  return (
    <span
      className={`turn-timer${seconds <= 5 && isMyTurn ? ' turn-timer-urgent' : ''}`}
      role="timer"
      aria-label="Time left"
    >
      {seconds}s
    </span>
  );
}
