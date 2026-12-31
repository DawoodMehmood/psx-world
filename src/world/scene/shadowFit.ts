/**
 * The shadow camera only needs to cover what is on screen, plus a margin for
 * tall things just outside it whose shadows fall in. With the whole city
 * under one fixed box, every lot is drawn into the shadow map even when you are
 * looking at a corner of the city.
 */

/** Where the sun stands relative to the point the camera looks at: far enough off that the whole city is in front of it. */
export const SUN_OFFSET: [number, number, number] = [115, 192, 70];

/** The ground seen at this isometric angle is stretched by about this much along the screen's vertical. */
const GROUND_STRETCH = 1.8;
/** Room for the shadows of tall buildings just off screen. */
export const SHADOW_MARGIN = 14;

/** Half-size of the shadow camera's box for a view of `width` × `height` pixels at camera zoom `zoom`, never more than `max`. */
export function shadowRadius(width: number, height: number, zoom: number, max: number): number {
  const r = 0.5 * Math.hypot(width / zoom, (height * GROUND_STRETCH) / zoom) * 1.1 + SHADOW_MARGIN;
  return Math.min(max, r);
}

/**
 * Where the shadow camera should look so that it only ever moves by whole texels of its map.
 * Following the view exactly makes every shadow edge crawl as the map is panned, which shows
 * as flicker on small things (a cow's patches). `sun` is the light's offset from the point it
 * looks at, `r` the half-size of its box, `mapSize` the shadow map's width in texels.
 */
export function snapShadowTarget(x: number, z: number, sun: [number, number, number], r: number, mapSize: number): [number, number, number] {
  const len = Math.hypot(sun[0], sun[1], sun[2]);
  const f = [sun[0] / len, sun[1] / len, sun[2] / len];
  // the shadow camera's own right and up, as lookAt builds them with y up
  const rl = Math.hypot(f[2], f[0]);
  const right = [f[2] / rl, 0, -f[0] / rl];
  const up = [f[1] * right[2] - f[2] * right[1], f[2] * right[0] - f[0] * right[2], f[0] * right[1] - f[1] * right[0]];
  const texel = (2 * r) / mapSize;
  const u = x * right[0] + z * right[2];
  const v = x * up[0] + z * up[2];
  const du = Math.round(u / texel) * texel - u;
  const dv = Math.round(v / texel) * texel - v;
  return [x + right[0] * du + up[0] * dv, up[1] * dv, z + right[2] * du + up[2] * dv];
}
