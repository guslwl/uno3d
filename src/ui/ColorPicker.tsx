import { useCallback, useEffect, useState } from 'react';
import { COLOR_META, colorsForSide } from '../game/colors';
import type { Color } from '../game/types';
import { useGameStore } from '../state/store';

const WEDGE_ANGLES: Array<[number, number]> = [
  [Math.PI, Math.PI * 1.5], // Top-Left
  [Math.PI * 1.5, Math.PI * 2], // Top-Right
  [0, Math.PI * 0.5], // Bottom-Right
  [Math.PI * 0.5, Math.PI], // Bottom-Left
];

function wedgePath(cx: number, cy: number, rIn: number, rOut: number, a0: number, a1: number): string {
  const gap = 0.045;
  const s = a0 + gap;
  const e = a1 - gap;
  const x1 = cx + rOut * Math.cos(s);
  const y1 = cy + rOut * Math.sin(s);
  const x2 = cx + rOut * Math.cos(e);
  const y2 = cy + rOut * Math.sin(e);
  const x3 = cx + rIn * Math.cos(e);
  const y3 = cy + rIn * Math.sin(e);
  const x4 = cx + rIn * Math.cos(s);
  const y4 = cy + rIn * Math.sin(s);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${rOut} ${rOut} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${rIn} ${rIn} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z`;
}

export function ColorPicker() {
  const pendingPlay = useGameStore((s) => s.pendingPlay);
  const view = useGameStore((s) => s.view);
  const myId = useGameStore((s) => s.myId);
  const resolvePendingColor = useGameStore((s) => s.resolvePendingColor);
  const cancelPendingPlay = useGameStore((s) => s.cancelPendingPlay);
  const sendAction = useGameStore((s) => s.sendAction);

  const [hoveredColor, setHoveredColor] = useState<Color | null>(null);

  const isRoulette = Boolean(
    view && myId && view.pendingRoulette && view.pendingRoulette.targetPlayerId === myId
  );
  const isSwapColor = Boolean(myId && view?.pendingSwapColor?.playerId === myId);
  const isNormalWild = Boolean(pendingPlay && pendingPlay.needsColor && !pendingPlay.chosenColor);
  const isOpen = isRoulette || isSwapColor || isNormalWild;

  const side = view?.activeSide ?? 'light';
  const colors = colorsForSide(side);

  const pickColor = useCallback(
    (c: Color) => {
      setHoveredColor(null);
      if (isRoulette) {
        sendAction({ type: 'chooseRouletteColor', color: c });
      } else if (isSwapColor) {
        sendAction({ type: 'chooseSwapColor', color: c });
      } else {
        resolvePendingColor(c);
      }
    },
    [isRoulette, isSwapColor, resolvePendingColor, sendAction]
  );

  useEffect(() => {
    if (!isOpen) {
      setHoveredColor(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' && colors[0]) pickColor(colors[0]);
      else if (e.key === '2' && colors[1]) pickColor(colors[1]);
      else if (e.key === '3' && colors[2]) pickColor(colors[2]);
      else if (e.key === '4' && colors[3]) pickColor(colors[3]);
      else if (e.key === 'Escape' && isNormalWild) {
        cancelPendingPlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isNormalWild, colors, pickColor, cancelPendingPlay]);

  if (!isOpen) return null;

  const hoveredMeta = hoveredColor ? COLOR_META[hoveredColor] : null;

  return (
    <div
      className={isSwapColor ? 'modal-overlay swap-color-overlay' : 'modal-overlay'}
      role="dialog"
      aria-modal="true"
      aria-label={isRoulette ? 'Color Roulette' : 'Choose wild color'}
    >
      <div className="color-wheel-modal">
        <div className="color-wheel-header">
          <h2 className="color-wheel-title">
            {isRoulette ? 'Color Roulette!' : 'Choose a Color'}
          </h2>
          {isRoulette && (
            <p className="color-wheel-sub">Draw cards until you hit your chosen color</p>
          )}
        </div>

        <div className="color-wheel-wrap">
          <svg
            className="color-wheel-svg"
            viewBox="0 0 280 280"
            role="group"
            aria-label="Color wheel options"
          >
            {colors.map((c, idx) => {
              const meta = COLOR_META[c];
              const [a0, a1] = WEDGE_ANGLES[idx]!;
              const mid = (a0 + a1) / 2;
              const lx = 140 + 91 * Math.cos(mid);
              const ly = 140 + 91 * Math.sin(mid);
              const isHovered = hoveredColor === c;

              return (
                <g
                  key={c}
                  className={`color-wedge-group ${isHovered ? 'color-wedge-active' : ''}`}
                  role="button"
                  tabIndex={0}
                  aria-label={meta.label}
                  onMouseEnter={() => setHoveredColor(c)}
                  onMouseLeave={() => setHoveredColor((prev) => (prev === c ? null : prev))}
                  onFocus={() => setHoveredColor(c)}
                  onBlur={() => setHoveredColor((prev) => (prev === c ? null : prev))}
                  onClick={() => pickColor(c)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      pickColor(c);
                    }
                  }}
                >
                  <path
                    d={wedgePath(140, 140, 56, 128, a0, a1)}
                    fill={meta.hex}
                    stroke="#ffffff"
                    strokeWidth={3.5}
                    className="color-wedge-path"
                  />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="color-wedge-label"
                  >
                    {meta.label.toUpperCase()}
                  </text>
                </g>
              );
            })}
          </svg>

          <div
            className="color-wheel-hub"
            style={
              hoveredMeta
                ? { borderColor: hoveredMeta.hex, boxShadow: `0 0 24px ${hoveredMeta.hex}88` }
                : undefined
            }
          >
            <span className="color-wheel-hub-label">
              {hoveredMeta ? hoveredMeta.label : isRoulette ? 'SPIN' : 'WILD'}
            </span>
            <span className="color-wheel-hub-hint">
              {hoveredMeta ? 'Click to lock' : '1–4 or click'}
            </span>
          </div>
        </div>

        {isNormalWild && (
          <button
            type="button"
            className="btn btn-ghost color-wheel-cancel"
            onClick={cancelPendingPlay}
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
