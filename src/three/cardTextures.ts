import * as THREE from 'three';
import { COLOR_META, colorsForSide } from '../game/colors';
import type { Card, Color, DeckId, Side, Value } from '../game/types';
import type { Theme } from '../themes/types';

export const CARD_TEX_W = 256;
export const CARD_TEX_H = 358;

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

function cornerSymbol(value: Value): string {
  switch (value) {
    case 'skip':
    case 'wildSkip':
      return '⊘';
    case 'skipAll':
      return '⊘⊘';
    case 'wildDoubleSkip':
      return '⊘⊘';
    case 'reverse':
    case 'wildReverse':
      return '⇄';
    case 'draw1':
      return '+1';
    case 'draw2':
    case 'wild2':
      return '+2';
    case 'draw4':
    case 'wild4':
      return '+4';
    case 'wildReverse4':
      return '⇄4';
    case 'draw5':
      return '+5';
    case 'wild6':
      return '+6';
    case 'wild10':
      return '+10';
    case 'flip':
      return '⟲';
    case 'discardAll':
      return '⌧';
    case 'wild':
      return 'W';
    case 'wildDrawColor':
      return '+C';
    case 'wildColorRoulette':
      return '?';
    case 'wildTargetDraw2':
      return '⇒+2';
    case 'wildSwap':
      return '⇄S';
    default:
      return value;
  }
}

function drawWildPie(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  side: Side
) {
  const cols = colorsForSide(side);
  const quads: [Color, number, number][] = [
    [cols[0]!, 0, Math.PI / 2],
    [cols[3]!, Math.PI / 2, Math.PI],
    [cols[1]!, Math.PI, (Math.PI * 3) / 2],
    [cols[2]!, (Math.PI * 3) / 2, Math.PI * 2],
  ];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  for (const [c, a0, a1] of quads) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rx, a0, a1);
    ctx.closePath();
    ctx.fillStyle = COLOR_META[c].hex;
    ctx.fill();
  }
  ctx.restore();
}

function drawRoulettePie(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  side: Side
) {
  const cols = colorsForSide(side);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const slices = 8;
  for (let i = 0; i < slices; i++) {
    const a0 = (i / slices) * Math.PI * 2;
    const a1 = ((i + 1) / slices) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, rx, a0, a1);
    ctx.closePath();
    ctx.fillStyle = COLOR_META[cols[i % cols.length]!].hex;
    ctx.fill();
  }
  ctx.restore();
}

function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  fill: string,
  stroke = '#111827',
  lineWidth = 7
) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawFlipEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, side: Side) {
  ctx.save();
  ctx.translate(cx, cy);

  // Split light/dark card emblem
  ctx.fillStyle = side === 'dark' ? '#f8fafc' : '#1e1b4b';
  roundRectPath(ctx, -34, -44, 42, 60, 8);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.fillStyle = side === 'dark' ? '#ec4899' : '#f4b400';
  roundRectPath(ctx, -8, -16, 42, 60, 8);
  ctx.fill();
  ctx.strokeStyle = side === 'dark' ? '#0f172a' : '#111827';
  ctx.stroke();

  drawOutlinedText(
    ctx,
    'FLIP',
    0,
    2,
    '900 28px "Trebuchet MS", "Arial Black", sans-serif',
    '#ffffff',
    '#111827',
    6
  );

  ctx.restore();
}

function drawDiscardAllEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, fg: string) {
  ctx.save();
  ctx.translate(cx, cy);

  const cards = [
    { x: -16, y: -6, rot: -0.22 },
    { x: 0, y: -12, rot: 0 },
    { x: 16, y: -6, rot: 0.22 },
  ];
  for (const spec of cards) {
    ctx.save();
    ctx.translate(spec.x, spec.y);
    ctx.rotate(spec.rot);
    roundRectPath(ctx, -17, -25, 34, 50, 6);
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }

  drawOutlinedText(
    ctx,
    'ALL',
    0,
    30,
    '900 24px "Trebuchet MS", "Arial Black", sans-serif',
    '#ffffff',
    '#111827',
    6
  );

  ctx.restore();
}

function drawSkipAllEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, fg: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.font = '900 72px "Trebuchet MS", "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillText('⊘', -14, -8);
  ctx.fillStyle = fg;
  ctx.fillText('⊘', -18, -12);

  drawOutlinedText(
    ctx,
    '⊘',
    18,
    12,
    '900 72px "Trebuchet MS", "Arial Black", sans-serif',
    fg,
    '#ffffff',
    6
  );
  drawOutlinedText(
    ctx,
    'ALL',
    0,
    52,
    '900 20px "Trebuchet MS", "Arial Black", sans-serif',
    '#ffffff',
    '#111827',
    5
  );
  ctx.restore();
}

function renderFrontTexture(card: Card, side: Side): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_TEX_W;
  canvas.height = CARD_TEX_H;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, CARD_TEX_W, CARD_TEX_H);

  const isDarkSide = side === 'dark';
  const frameColor = isDarkSide ? '#111827' : '#ffffff';
  const ovalColor = isDarkSide ? '#0f172a' : '#ffffff';

  // Outer card frame with rounded corners
  roundRectPath(ctx, 2, 2, CARD_TEX_W - 4, CARD_TEX_H - 4, 24);
  ctx.fillStyle = frameColor;
  ctx.fill();

  const pad = 12;
  ctx.save();
  roundRectPath(ctx, pad, pad, CARD_TEX_W - pad * 2, CARD_TEX_H - pad * 2, 16);
  ctx.clip();

  const bg = card.color ? COLOR_META[card.color].hex : isDarkSide ? '#1f1638' : '#1e293b';
  ctx.fillStyle = bg;
  ctx.fillRect(pad, pad, CARD_TEX_W - pad * 2, CARD_TEX_H - pad * 2);

  // Subtle metallic/neon accent stripe for ultra cards
  if (card.value === 'wild6' || card.value === 'wild10' || card.value === 'wildReverse4') {
    ctx.strokeStyle = card.value === 'wild10' ? '#ffd166' : '#f43f5e';
    ctx.lineWidth = 6;
    roundRectPath(ctx, pad + 4, pad + 4, CARD_TEX_W - (pad + 4) * 2, CARD_TEX_H - (pad + 4) * 2, 12);
    ctx.stroke();
  }

  // Tilted center oval
  ctx.save();
  ctx.translate(CARD_TEX_W / 2, CARD_TEX_H / 2);
  ctx.rotate(-0.42);
  ctx.fillStyle = ovalColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, CARD_TEX_W * 0.37, CARD_TEX_H * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isDarkSide) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.stroke();
  }
  ctx.restore();

  const cx = CARD_TEX_W / 2;
  const cy = CARD_TEX_H / 2;
  const centerInk = card.color ? COLOR_META[card.color].hex : '#f8fafc';

  switch (card.value) {
    case 'wild': {
      drawWildPie(ctx, cx, cy, 56, 72, side);
      ctx.lineWidth = 5;
      ctx.strokeStyle = ovalColor;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 56, 72, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'wild2':
    case 'wild4':
    case 'wild6':
    case 'wild10': {
      drawWildPie(ctx, cx, cy, 54, 70, side);
      const label =
        card.value === 'wild2'
          ? '+2'
          : card.value === 'wild4'
            ? '+4'
            : card.value === 'wild6'
              ? '+6'
              : '+10';
      const fontSize = card.value === 'wild10' ? 56 : 70;
      drawOutlinedText(
        ctx,
        label,
        cx,
        cy + 2,
        `900 ${fontSize}px "Trebuchet MS", "Arial Black", sans-serif`,
        card.value === 'wild10' ? '#ffd166' : '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'wildReverse4': {
      drawWildPie(ctx, cx, cy, 54, 70, side);
      drawOutlinedText(
        ctx,
        '⇄+4',
        cx,
        cy + 2,
        '900 50px "Trebuchet MS", "Arial Black", sans-serif',
        '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'wildDrawColor': {
      drawWildPie(ctx, cx, cy, 54, 70, side);
      drawOutlinedText(
        ctx,
        '+CLR',
        cx,
        cy + 2,
        '900 42px "Trebuchet MS", "Arial Black", sans-serif',
        '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'wildColorRoulette': {
      drawRoulettePie(ctx, cx, cy, 56, 72, side);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffd166';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 56, 72, 0, 0, Math.PI * 2);
      ctx.stroke();
      drawOutlinedText(
        ctx,
        '?',
        cx,
        cy + 2,
        '900 72px "Trebuchet MS", "Arial Black", sans-serif',
        '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'wildSkip': {
      drawWildPie(ctx, cx, cy, 54, 70, side);
      drawOutlinedText(
        ctx,
        '⊘',
        cx,
        cy + 2,
        '900 76px "Trebuchet MS", "Arial Black", sans-serif',
        '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'wildDoubleSkip': {
      drawWildPie(ctx, cx, cy, 54, 70, side);
      drawOutlinedText(
        ctx,
        '⊘⊘',
        cx,
        cy + 2,
        '900 54px "Trebuchet MS", "Arial Black", sans-serif',
        '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'wildReverse': {
      drawWildPie(ctx, cx, cy, 54, 70, side);
      drawOutlinedText(
        ctx,
        '⇄',
        cx,
        cy + 2,
        '900 76px "Trebuchet MS", "Arial Black", sans-serif',
        '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'wildTargetDraw2': {
      drawWildPie(ctx, cx, cy, 54, 70, side);
      // Crisp drawn target reticle
      ctx.save();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 42, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 52, cy);
      ctx.lineTo(cx - 32, cy);
      ctx.moveTo(cx + 32, cy);
      ctx.lineTo(cx + 52, cy);
      ctx.moveTo(cx, cy - 52);
      ctx.lineTo(cx, cy - 32);
      ctx.moveTo(cx, cy + 32);
      ctx.lineTo(cx, cy + 52);
      ctx.stroke();
      ctx.restore();
      drawOutlinedText(
        ctx,
        '+2',
        cx,
        cy + 2,
        '900 54px "Trebuchet MS", "Arial Black", sans-serif',
        '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'wildSwap': {
      drawWildPie(ctx, cx, cy, 54, 70, side);
      drawOutlinedText(
        ctx,
        'SWAP',
        cx,
        cy + 2,
        '900 38px "Trebuchet MS", "Arial Black", sans-serif',
        '#ffffff',
        '#111827',
        8
      );
      break;
    }
    case 'flip': {
      drawFlipEmblem(ctx, cx, cy, side);
      break;
    }
    case 'discardAll': {
      drawDiscardAllEmblem(ctx, cx, cy, centerInk);
      break;
    }
    case 'skipAll': {
      drawSkipAllEmblem(ctx, cx, cy, centerInk);
      break;
    }
    default: {
      const symbol = cornerSymbol(card.value);
      const fontSize = symbol.length > 1 ? 82 : 104;
      ctx.font = `900 ${fontSize}px "Trebuchet MS", "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Drop shadow
      ctx.fillStyle = isDarkSide ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.22)';
      ctx.fillText(symbol, cx + 4, cy + 6);

      ctx.fillStyle = centerInk;
      ctx.fillText(symbol, cx, cy + 2);

      if (card.value === '6' || card.value === '9') {
        ctx.fillRect(cx - 26, cy + 48, 52, 7);
      }
      break;
    }
  }

  // Corner symbols
  const cornerText = cornerSymbol(card.value);
  const cornerFontSize = cornerText.length >= 3 ? 25 : 31;
  ctx.font = `900 ${cornerFontSize}px "Trebuchet MS", "Arial Black", sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(cornerText, 22, 20);

  ctx.save();
  ctx.translate(CARD_TEX_W - 22, CARD_TEX_H - 20);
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

function drawStyledBack(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: {
    border: string;
    bgTop: string;
    bgBot: string;
    ovalFill: string;
    ovalStroke: string;
    title: string;
    subtitle?: string;
    titleColor: string;
    rainbow?: boolean;
  }
) {
  ctx.clearRect(0, 0, w, h);

  roundRectPath(ctx, 2, 2, w - 4, h - 4, 24);
  ctx.fillStyle = opts.border;
  ctx.fill();

  const pad = 12;
  ctx.save();
  roundRectPath(ctx, pad, pad, w - pad * 2, h - pad * 2, 16);
  ctx.clip();

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, opts.bgTop);
  grad.addColorStop(1, opts.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, w - pad * 2, h - pad * 2);

  if (opts.rainbow) {
    const stripes = ['#e63946', '#f4b400', '#2a9d8f', '#277da1'];
    ctx.globalAlpha = 0.25;
    stripes.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(pad, pad + (i * (h - pad * 2)) / 4, w - pad * 2, (h - pad * 2) / 4 + 2);
    });
    ctx.globalAlpha = 1;
  }

  ctx.translate(w / 2, h / 2);
  ctx.rotate(-0.42);
  ctx.fillStyle = opts.ovalFill;
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.37, h * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = opts.ovalStroke;
  ctx.stroke();

  ctx.rotate(0.18);
  drawOutlinedText(
    ctx,
    opts.title,
    0,
    opts.subtitle ? -14 : 0,
    '900 44px "Trebuchet MS", "Arial Black", sans-serif',
    opts.titleColor,
    '#111827',
    5
  );

  if (opts.subtitle) {
    drawOutlinedText(
      ctx,
      opts.subtitle,
      0,
      26,
      '900 22px "Trebuchet MS", "Arial Black", sans-serif',
      '#ffffff',
      '#111827',
      4
    );
  }

  ctx.restore();
}

function renderBackTexture(theme: Theme, deckId: DeckId, side: Side): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_TEX_W;
  canvas.height = CARD_TEX_H;
  const ctx = canvas.getContext('2d')!;

  if (deckId === 'flip') {
    if (side === 'light') {
      // Top of draw pile shows Dark Side preview
      drawStyledBack(ctx, CARD_TEX_W, CARD_TEX_H, {
        border: '#111827',
        bgTop: '#2e1065',
        bgBot: '#0f172a',
        ovalFill: '#ec4899',
        ovalStroke: '#06b6d4',
        title: 'UNO',
        subtitle: 'FLIP · DARK',
        titleColor: '#ffd166',
      });
    } else {
      // Dark side active: back shows Light Side preview
      drawStyledBack(ctx, CARD_TEX_W, CARD_TEX_H, {
        border: '#ffffff',
        bgTop: '#1d4ed8',
        bgBot: '#0f766e',
        ovalFill: '#e63946',
        ovalStroke: '#ffd166',
        title: 'UNO',
        subtitle: 'FLIP · LIGHT',
        titleColor: '#ffd166',
      });
    }
  } else if (deckId === 'noMercy') {
    drawStyledBack(ctx, CARD_TEX_W, CARD_TEX_H, {
      border: '#111827',
      bgTop: '#450a0a',
      bgBot: '#18181b',
      ovalFill: '#dc2626',
      ovalStroke: '#ffd166',
      title: 'UNO',
      subtitle: 'NO MERCY',
      titleColor: '#ffd166',
    });
  } else if (deckId === 'allWild') {
    drawStyledBack(ctx, CARD_TEX_W, CARD_TEX_H, {
      border: '#ffffff',
      bgTop: '#0f172a',
      bgBot: '#1e293b',
      ovalFill: '#0284c7',
      ovalStroke: '#ffd166',
      title: 'UNO',
      subtitle: 'ALL WILD!',
      titleColor: '#ffd166',
      rainbow: true,
    });
  } else if (deckId === 'chaos') {
    drawStyledBack(ctx, CARD_TEX_W, CARD_TEX_H, {
      border: '#ffffff',
      bgTop: '#78350f',
      bgBot: '#312e81',
      ovalFill: '#d97706',
      ovalStroke: '#fef08a',
      title: 'UNO',
      subtitle: 'CHAOS',
      titleColor: '#fef08a',
    });
  } else {
    theme.drawCardBack(ctx, CARD_TEX_W, CARD_TEX_H);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function getCardFrontTexture(card: Card, side: Side = 'light'): THREE.CanvasTexture {
  const key = `front:${side}:${card.color ?? 'wild'}:${card.value}`;
  let tex = textureCache.get(key);
  if (!tex) {
    tex = renderFrontTexture(card, side);
    textureCache.set(key, tex);
  }
  return tex;
}

export function getCardBackTexture(
  theme: Theme,
  deckId: DeckId = 'classic',
  side: Side = 'light'
): THREE.CanvasTexture {
  const key = `back:${theme.id}:${deckId}:${side}`;
  let tex = textureCache.get(key);
  if (!tex) {
    tex = renderBackTexture(theme, deckId, side);
    textureCache.set(key, tex);
  }
  return tex;
}
