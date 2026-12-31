import { BufferGeometry, Float32BufferAttribute } from 'three';

/** Bark: its ridges, and the furrows between them. */
export const BARK = ['#7d5434', '#8a5f3c', '#74492c'];
export const FURROW = '#684327';
/** Cut wood. */
export const WOOD = ['#dcb07a', '#d5a870'];

/** A number between 0 and 1 that is always the same for the same `n`. */
export const some = (n: number) => Math.abs((Math.sin(n * 127.1) * 43758.5453) % 1);

/** A shape from the corners of its triangles, three numbers each. */
export function shape(corners: number[]) {
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3));
  geo.computeVertexNormals();
  return geo;
}
