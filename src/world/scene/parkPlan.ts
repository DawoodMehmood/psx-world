/* Where things stand in every sector's park, from its middle. The camera looks from +x +z and never turns, so "behind" is toward -x -z. */

/** Lamp posts on the four diagonals of the park circle; the bunting is strung between them. */
export const LAMPS: [number, number][] = [
  [-2.2, -2.2],
  [2.2, -2.2],
  [2.2, 2.2],
  [-2.2, 2.2],
];
export const LAMP_H = 2.2;

/** Round bushes in the four corners. The one at the back stands to the side, or the back lamp's globe would sit right in front of it. */
export const BUSH_R = 0.55;
export const BUSHES: [number, number][] = [
  [-5.7, -3.2],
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
