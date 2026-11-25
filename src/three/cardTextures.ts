import * as THREE from 'three';
import type { Card, Color, Value } from '../game/types';
import type { Theme } from '../themes/types';

export const CARD_TEX_W = 256;
export const CARD_TEX_H = 358;

const COLOR_MAP: Record<Color, string> = {
  red: '#e63946',
  yellow: '#f4b400',
  green: '#2a9d8f',
  blue: '#277da1',
};

const textureCache = new Map<string, THREE.CanvasTexture>();

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function displaySymbol(value: Value): string {
  switch (value) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
    default:
      return value;
  }
}

function drawWildPie(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  const quads: [Color, number, number][] = [
    ['red', 0, Math.PI / 2],
    ['blue', Math.PI / 2, Math.PI],
    ['yellow', Math.PI, (Math.PI * 3) / 2],
    ['green', (Math.PI * 3) / 2, Math.PI * 2],
  ];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  for (const [c, a0, a1] of quads) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rx, a0, a1);
    ctx.closePath();
    ctx.fillStyle = COLOR_MAP[c];
    ctx.fill();
  }
  ctx.restore();
}

function renderFrontTexture(card: Card): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_TEX_W;
  canvas.height = CARD_TEX_H;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, CARD_TEX_W, CARD_TEX_H);

  // Outer white card with rounded corners
  roundRectPath(ctx, 2, 2, CARD_TEX_W - 4, CARD_TEX_H - 4, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  const pad = 12;
  ctx.save();
  roundRectPath(ctx, pad, pad, CARD_TEX_W - pad * 2, CARD_TEX_H - pad * 2, 16);
  ctx.clip();

  const bg = card.color ? COLOR_MAP[card.color] : '#1e293b';
  ctx.fillStyle = bg;
  ctx.fillRect(pad, pad, CARD_TEX_W - pad * 2, CARD_TEX_H - pad * 2);

  // Tilted white oval
  ctx.save();
  ctx.translate(CARD_TEX_W / 2, CARD_TEX_H / 2);
  ctx.rotate(-0.42);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(0, 0, CARD_TEX_W * 0.37, CARD_TEX_H * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Center symbol
  if (card.value === 'wild') {
    drawWildPie(ctx, CARD_TEX_W / 2, CARD_TEX_H / 2, 56, 72);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(CARD_TEX_W / 2, CARD_TEX_H / 2, 56, 72, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (card.value === 'wild4') {
    drawWildPie(ctx, CARD_TEX_W / 2, CARD_TEX_H / 2, 54, 70);
    ctx.font = '900 72px "Trebuchet MS", "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#1e293b';
    ctx.strokeText('+4', CARD_TEX_W / 2, CARD_TEX_H / 2 + 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('+4', CARD_TEX_W / 2, CARD_TEX_H / 2 + 2);
  } else {
    const symbol = displaySymbol(card.value);
    const fontSize = symbol.length > 1 ? 82 : 104;
    ctx.font = `900 ${fontSize}px "Trebuchet MS", "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillText(symbol, CARD_TEX_W / 2 + 4, CARD_TEX_H / 2 + 6);

    ctx.fillStyle = bg;
    ctx.fillText(symbol, CARD_TEX_W / 2, CARD_TEX_H / 2 + 2);

    if (card.value === '6' || card.value === '9') {
      ctx.fillRect(CARD_TEX_W / 2 - 26, CARD_TEX_H / 2 + 48, 52, 7);
    }
  }

  // Corner symbols
  const cornerText = displaySymbol(card.value);
  ctx.font = '900 32px "Trebuchet MS", "Arial Black", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(cornerText, 24, 22);

  ctx.save();
  ctx.translate(CARD_TEX_W - 24, CARD_TEX_H - 22);
  ctx.rotate(Math.PI);
  ctx.fillText(cornerText, 0, 0);
  ctx.restore();

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function renderBackTexture(theme: Theme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_TEX_W;
  canvas.height = CARD_TEX_H;
  const ctx = canvas.getContext('2d')!;
  theme.drawCardBack(ctx, CARD_TEX_W, CARD_TEX_H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function getCardFrontTexture(card: Card): THREE.CanvasTexture {
  const key = `front:${card.color ?? 'wild'}:${card.value}`;
  let tex = textureCache.get(key);
  if (!tex) {
    tex = renderFrontTexture(card);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getCardBackTexture(theme: Theme): THREE.CanvasTexture {
  const key = `back:${theme.id}`;
  let tex = textureCache.get(key);
  if (!tex) {
    tex = renderBackTexture(theme);
    textureCache.set(key, tex);
  }
  return tex;
}
