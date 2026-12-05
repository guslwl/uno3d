import { CanvasTexture, NearestFilter, NearestMipmapLinearFilter, SRGBColorSpace } from 'three';
import type { Character } from '../game/characters';

const faces = new Map<string, CanvasTexture>();

export function getCharacterFace(character: Character): CanvasTexture {
  const cached = faces.get(character.id);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = character.skin;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Paint both eyes on the head texture, including the highlights and stepped lash lines.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(64 + side * 10, 47);
    ctx.scale(side, 1);

    const fill = (color: string, x: number, y: number, width: number, height: number) => {
      ctx.fillStyle = color;
      const top = Math.round(y * 1.23);
      ctx.fillRect(x, top, width, Math.round((y + height) * 1.23) - top);
    };
    fill('#fff5f7', -7, -4, 13, 10);
    fill('#fff5f7', -5, 6, 9, 2);
    fill(character.eyes, -3, -4, 7, 12);
    fill('#292138', -1, -4, 4, 9);
    fill('#e7bed8', -2, 6, 5, 1);
    fill('#fffafb', -4, -3, 3, 4);
    fill('#fffafb', 3, 3, 1, 2);

    fill('#302337', -6, -6, 10, 2);
    fill('#302337', 4, -5, 3, 3);
    fill('#302337', 6, -7, 2, 2);
    fill('#302337', 6, -2, 1, 5);
    fill('#302337', 5, 3, 1, 2);
    fill('#45313e', -4, -12, 8, 1);
    fill('#45313e', 4, -11, 2, 1);

    ctx.globalAlpha = 0.48;
    for (let i = 0; i < 3; i++) fill('#d8617e', 4 + i * 2, 10 - i, 1, 3);
    ctx.restore();
  }

  ctx.fillStyle = '#9c5460';
  ctx.fillRect(61, 65, 6, 1);
  ctx.fillRect(62, 66, 4, 1);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestMipmapLinearFilter;
  faces.set(character.id, texture);
  return texture;
}
