import { CanvasTexture, Color, NearestFilter, NearestMipmapLinearFilter, SRGBColorSpace } from 'three';
import type { Character } from '../game/characters';

const faces = new Map<string, CanvasTexture>();

export function getCharacterFace(character: Character, blinking = false): CanvasTexture {
  const key = `${character.id}:${blinking ? 'closed' : 'open'}`;
  const cached = faces.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = character.skin;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const ink = new Color(character.eyes).lerp(new Color('#36263d'), 0.72).getStyle();
  const lightIris = new Color(character.eyes).lerp(new Color('#ffb8d1'), 0.38).getStyle();
  const darkIris = new Color(character.eyes).lerp(new Color('#211328'), 0.31).getStyle();
  const brow = new Color(character.hair).lerp(new Color(character.skin), 0.39).getStyle();
  const brightSmile = character.outfitCut === 'pinafore';
  const softSmile = character.outfitCut === 'jacket';

  const fill = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };

  const polygon = (color: string, points: [number, number][]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(...points[0]!);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fill();
  };

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(64 + side * 11, 47);
    ctx.scale(side, 1);

    const browPeak = brightSmile ? -17 : -15;
    polygon(brow, [[-5, -14], [1, browPeak], [5, -14], [7, -12], [1, browPeak + 2]]);
    if (blinking) {
      polygon(ink, [[-8, 1], [-4, -3], [4, -4], [8, -1], [10, -3], [7, 2], [3, -2], [-3, -1]]);
    } else {
      polygon('#f9ecec', [[-8, -4], [-4, -8], [4, -8], [8, -4], [8, 5], [5, 9], [-4, 9], [-8, 5]]);
      polygon(darkIris, [[-5, -7], [3, -8], [6, -5], [6, 6], [3, 10], [-4, 10], [-6, 6], [-6, -4]]);
      polygon(character.eyes, [[-6, 0], [6, 0], [5, 6], [3, 9], [-4, 9], [-6, 6]]);
      polygon(lightIris, [[-5, 6], [5, 5], [3, 9], [-3, 9]]);
      fill(ink, -3, -6, 5, 10);
      fill('#fff8f6', side === -1 ? 2 : -4, -5, 3, 3);
      polygon(ink, [[-8, -4], [-5, -8], [-1, -10], [4, -10], [8, -7], [9, -8], [8, -4], [4, -7], [-1, -8], [-5, -7]]);
    }

    ctx.globalAlpha = 0.52;
    fill('#ea6789', 3, 13, 8, 2);
    ctx.globalAlpha = 0.8;
    for (let i = 0; i < 3; i++) fill('#f1869c', 4 + i * 2, 12 + (i % 2), 1, 4);
    ctx.restore();
  }

  ctx.globalAlpha = 0.52;
  fill('#b36870', 63, 59, 2, 1);
  ctx.globalAlpha = 1;
  const mouthEdge = softSmile ? 61 : 59;
  polygon('#995461', [[mouthEdge, 64], [64, 65], [128 - mouthEdge, 64], [66, 67 + Number(brightSmile)], [62, 67 + Number(brightSmile)]]);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestMipmapLinearFilter;
  faces.set(key, texture);
  return texture;
}
