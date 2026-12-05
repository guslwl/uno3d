import { BufferGeometry, Float32BufferAttribute, Shape, ShapeGeometry } from 'three';

export type Point = [number, number, number];
type Ring = [height: number, width: number, front: number, back: number];

function buildRings(
  segments: number,
  rows: number,
  getPoint: (row: number, segment: number) => Point,
  getV: (row: number) => number
): BufferGeometry {
  const positions: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i <= segments; i++) {
      positions.push(...getPoint(row, i));
      uv.push(i / segments, getV(row));
      if (row === 0 || i === segments) continue;
      const a = (row - 1) * (segments + 1) + i;
      const b = a + segments + 1;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new Float32BufferAttribute(positions, 3));
  mesh.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

export function ringGeometry(rings: Ring[], segments: number, pleat = 0, flatFront = false): BufferGeometry {
  const bottom = rings[0]![0];
  const height = rings.at(-1)![0] - bottom;

  return buildRings(segments, rings.length, (row, i) => {
    const [y, width, front, back] = rings[row]!;
    const angle = (i / segments - 0.5) * Math.PI * 2;
    const cosine = Math.cos(angle);
    const depth = flatFront && cosine > 0 ? Math.sqrt(cosine) : cosine;
    const radius = i % 2 === 0 ? 1 : 1 - pleat;
    return [
      Math.sin(angle) * width * radius,
      y,
      (front + back) / 2 + depth * (front - back) / 2 * radius,
    ];
  }, (row) => (rings[row]![0] - bottom) / height);
}

export const faceGeometry = ringGeometry([
  [1.024, 0.071, 0.154, 0.006],
  [1.040, 0.174, 0.213, -0.093],
  [1.070, 0.241, 0.253, -0.155],
  [1.117, 0.289, 0.283, -0.199],
  [1.191, 0.315, 0.302, -0.225],
  [1.259, 0.325, 0.307, -0.233],
  [1.328, 0.317, 0.296, -0.234],
  [1.43, 0.271, 0.231, -0.197],
  [1.519, 0.142, 0.14, -0.098],
  [1.54, 0, 0.017, 0.017],
], 24, 0, true);

export const capGeometry = buildRings(16, 4, (row, i) => {
  const angle = (i / 16 - 0.5) * Math.PI * 2;
  const front = (Math.cos(angle) + 1) / 2;
  const width = [0.328, 0.355, 0.273, 0][row]!;
  const depth = [0.27, 0.313, 0.23, 0][row]!;
  const y = [1.14 + 0.265 * front ** 2, 1.32 + 0.105 * front, 1.53, 1.616][row]!;
  return [Math.sin(angle) * width, y, -0.037 + Math.cos(angle) * depth];
}, (row) => row / 3);

// Tapered locks have four broad facets and a distinct ridge along the front.
export const lockGeometry = ringGeometry([
  [-1, 0, 0.16, 0.16],
  [-0.41, 0.55, 0.68, -0.47],
  [0.30, 1, 1, -0.81],
  [0.80, 0.71, 0.60, -0.65],
  [1, 0, -0.16, -0.16],
], 6);

export function emblemGeometry(points: number, innerRadius: number): ShapeGeometry {
  const shape = new Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI / 2 + i * Math.PI / points;
    const radius = i % 2 === 0 ? 1 : innerRadius;
    if (i === 0) shape.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
    else shape.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
  }
  shape.closePath();
  return new ShapeGeometry(shape);
}
