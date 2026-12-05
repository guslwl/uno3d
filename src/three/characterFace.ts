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

  const iris = new Color(character.eyes).lerp(new Color('#34253f'), 0.27).getStyle();
  const irisLight = new Color(character.eyes).lerp(new Color('#e8b6ce'), 0.43).getStyle();
  const blush = new Color(character.skin).lerp(new Color('#e96886'), 0.4).getStyle();
  const smile = new Color(character.skin).lerp(new Color('#82394f'), 0.77).getStyle();

  const oval = (color: string, x: number, y: number, rx: number, ry: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = 64 + side * 10;
    oval(blush, x + side * 4, 57, 3.7, 2.1);

    if (blinking) {
      ctx.strokeStyle = iris;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x - 4, 47);
      ctx.quadraticCurveTo(x, 42, x + 4, 47);
      ctx.stroke();
    } else {
      // Colored dots keep the eyes readable at table scale without a bright white rim.
      oval(iris, x, 46, 4.7, 7.2);
      oval(irisLight, x + 0.6, 50, 2.1, 1.5);
      oval('#fff6ef', x - 1.25, 43, 1.55, 1.85);
    }
  }

  const smileWidth = character.outfitCut === 'pinafore' ? 3.8 : 2.7;
  ctx.strokeStyle = smile;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(64 - smileWidth, 61);
  ctx.quadraticCurveTo(64, 65, 64 + smileWidth, 61);
  ctx.stroke();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestMipmapLinearFilter;
  faces.set(key, texture);
  return texture;
}
