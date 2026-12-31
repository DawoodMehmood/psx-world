/* Where things stand in every sector's park, from its middle. The camera looks from +x +z and never turns, so "behind" is toward -x -z. */

/** The paving under every landmark: how far it reaches from the middle, how far its upper step does, and how high that is. A landmark and everything beside it stay within `floor`. */
export const PLINTH = { r: 2.6, floor: 2.34, top: 0.28 };

/** The paving's stone, the same in every park: the lower step, then the upper one. */
export const STONE = { edge: '#c9bda4', top: '#eee5d2' };

/**
 * One lamp post beside each arm of the path cross, always on the left as you walk out from the middle, so that
 * none stands in front of the landmark or behind it. In order round the park: the bunting is strung between them.
 */
export const LAMPS: [number, number][] = [
  [-4.8, -0.85],
  [0.85, -4.8],
  [4.8, 0.85],
  [-0.85, 4.8],
];
export const LAMP_H = 2.2;

/** Bushes in three corners, and about how far each reaches from its middle. The corner behind the landmark stays empty. */
export const BUSH_R = 0.75;
export const BUSHES: [number, number][] = [
  [4.5, 4.5],
  [-4.5, 4.5],
  [4.5, -4.5],
];

/** Whether something about as wide as a bush or a small tree, standing here, is seen right behind a lamp post. */
export function behindLamp(x: number, z: number): boolean {
  return LAMPS.some(([lx, lz]) => {
    const aside = Math.abs(x - z - (lx - lz));
    const back = lx + lz - (x + z);
    // on the screen a post covers the ground behind it as far as its height reaches
    return aside < 1.3 && back > 0 && back < 2 * LAMP_H + 1.2;
  });
}

/** Whether something standing here is seen right behind the landmark, sticking out over its top. */
export const behindLandmark = (x: number, z: number): boolean => Math.abs(x - z) < 3.5 && x + z < 0 && x + z > -14;

/** Whether a tree standing here would hide part of a lamp post, show behind the landmark, or stand on a path. */
export function badForTree(x: number, z: number): boolean {
  const onPath = (across: number, along: number) => Math.abs(across) < 1.35 && Math.abs(along) < 7.2;
  if (onPath(x, z) || onPath(z, x) || behindLamp(x, z) || behindLandmark(x, z)) return true;
  return LAMPS.some(([lx, lz]) => {
    const front = x + z - (lx + lz);
    // a tree is up to 2.4 tall, and covers the ground behind it for twice that
    return Math.abs(x - z - (lx - lz)) < 1.3 && front >= 0 && front < 5;
  });
}
