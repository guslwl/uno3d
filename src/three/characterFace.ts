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

  const ink = new Color(character.eyes).lerp(new Color('#211328'), 0.83).getStyle();
  const lightIris = new Color(character.eyes).lerp(new Color('#ffb8d1'), 0.64).getStyle();
  const darkIris = new Color(character.eyes).lerp(new Color('#211328'), 0.39).getStyle();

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

    polygon(darkIris, [[-6, -15], [0, -16], [5, -15], [7, -13], [0, -14], [-6, -13]]);
    if (blinking) {
      polygon(ink, [[-8, 1], [-4, -3], [4, -4], [8, -1], [10, -3], [7, 2], [3, -2], [-3, -1]]);
    } else {
      polygon('#fff8fa', [[-8, -5], [-4, -9], [4, -9], [8, -5], [8, 5], [5, 10], [-4, 10], [-8, 5]]);
      polygon(darkIris, [[-5, -7], [3, -8], [6, -5], [6, 6], [3, 10], [-4, 10], [-6, 6], [-6, -4]]);
      polygon(character.eyes, [[-6, 0], [6, 0], [5, 6], [3, 9], [-4, 9], [-6, 6]]);
      polygon(lightIris, [[-5, 6], [5, 5], [3, 9], [-3, 9]]);
      fill(ink, -3, -6, 5, 11);
      fill('#ffffff', -5, -5, 4, 5);
      fill('#ffffff', -4, 0, 2, 1);
      fill('#fff4fc', 3, 4, 2, 2);
      polygon(ink, [[-9, -5], [-5, -10], [3, -11], [7, -9], [10, -11], [8, -6], [8, -3], [5, -7], [-4, -7]]);
      fill(darkIris, 5, 8, 2, 1);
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
  polygon('#804451', [[59, 64], [62, 65], [66, 65], [69, 63], [67, 68], [62, 69]]);
  fill('#f1a1ad', 63, 67, 4, 1);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestMipmapLinearFilter;
  faces.set(key, texture);
  return texture;
}
