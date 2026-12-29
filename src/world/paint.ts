import { Color, MeshStandardMaterial, type Material } from 'three';

/**
 * Shared by everything that is drawn together: a part's color is baked into vertex (or instance) colors, and how much
 * it glows with that color into their fourth number (the material is solid, so three.js has no other use for it).
 */
export const VERTEX_COLOR_MATERIAL = new MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: true, vertexColors: true });
VERTEX_COLOR_MATERIAL.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vColor.rgb * vColor.a;');
};

/**
 * How much a kit-style material glows, when its color and that fixed glow are all there is to it: it can then be folded
 * into `VERTEX_COLOR_MATERIAL`. Null for any other, such as one whose glow changes or has a color of its own.
 */
export function plainGlow(m: Material): number | null {
  const s = m as MeshStandardMaterial;
  if (!s.isMeshStandardMaterial || s.map || !s.flatShading || s.vertexColors || s.transparent) return null;
  if (s.roughness !== VERTEX_COLOR_MATERIAL.roughness || s.metalness !== 0 || s.side !== VERTEX_COLOR_MATERIAL.side) return null;
  if (typeof s.userData.fixedGlow === 'number') return s.userData.fixedGlow;
  return s.emissive.getHex() === 0 ? 0 : null;
}

/** Writes a color and glow `n` times into `out`, starting at the `from`th. */
export function fillPaint(out: Float32Array, color: Color, glow: number, from: number, n: number) {
  for (let i = from; i < from + n; i++) {
    color.toArray(out, i * 4);
    out[i * 4 + 3] = glow;
  }
}
