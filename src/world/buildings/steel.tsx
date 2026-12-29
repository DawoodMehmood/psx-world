import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import type { Steel } from '../../config/companies';
import { GEO, mat, type Vec3 } from '../kit';

/*
 * What a steel mill makes: coils of sheet, bundles of bars, pipes and beams.
 * The same pieces come off the rolling line, lie in the yard and ride on the
 * trucks. Drawn as ordinary shapes where they stand still, and as one shape
 * (`pieceShape`) where many of them move.
 */

/** One shape: size, middle, turn, color. Cylinders take [radius, length, radius]. */
type Part = [shape: 'box' | 'cyl' | 'cylLow', size: Vec3, at: Vec3, rot: Vec3, color: string];

const GREY = '#aeb9c2';
const GREY_DARK = '#8a96a0';
const HOLE = '#2f363c';
const RUST = '#a8643c';
const RUST_DARK = '#8a4f30';

/** Lying along x, and along z. */
const ALONG_X: Vec3 = [0, 0, Math.PI / 2];
const ALONG_Z: Vec3 = [Math.PI / 2, 0, 0];

/** One piece of each, standing on the origin and about 0.95 long along x (a coil is 0.42 deep along z). */
const PIECE: Record<Steel, (accent: string, rusty: boolean) => Part[]> = {
  coils: (a, rusty) => [
    ['cyl', [0.24, 0.42, 0.24], [0, 0.24, 0], ALONG_Z, rusty ? RUST : GREY],
    ['cyl', [0.246, 0.07, 0.246], [0, 0.24, 0], ALONG_Z, rusty ? RUST_DARK : a],
    ['cylLow', [0.1, 0.43, 0.1], [0, 0.24, 0], ALONG_Z, HOLE],
  ],
  bars: (a, rusty) => [
    ...[0, 1, 2].flatMap((row) =>
      [-1, 0, 1].map((k): Part => ['box', [0.95 - ((row + k + 1) % 3) * 0.04, 0.05, 0.055], [((row * 2 + k) % 3) * 0.012, 0.03 + row * 0.058, k * 0.068], [0, 0, 0], rusty ? ((row + k) % 2 ? RUST : RUST_DARK) : (row + k) % 2 ? GREY : GREY_DARK]),
    ),
    ...[-0.28, 0.28].map((x): Part => ['box', [0.06, 0.185, 0.215], [x, 0.088, 0], [0, 0, 0], rusty ? RUST_DARK : a]),
  ],
  pipes: (a, rusty) => [
    ['cylLow', [0.13, 0.95, 0.13], [0, 0.125, 0], ALONG_X, rusty ? RUST : GREY],
    ['cylLow', [0.136, 0.08, 0.136], [0.36, 0.125, 0], ALONG_X, rusty ? RUST_DARK : a],
    ['cylLow', [0.095, 0.96, 0.095], [0, 0.125, 0], ALONG_X, HOLE],
  ],
  beams: (a, rusty) => [
    ['box', [0.95, 0.045, 0.21], [0, 0.0225, 0], [0, 0, 0], rusty ? RUST : a],
    ['box', [0.95, 0.13, 0.05], [0, 0.105, 0], [0, 0, 0], rusty ? RUST_DARK : a],
    ['box', [0.95, 0.045, 0.21], [0, 0.1875, 0], [0, 0, 0], rusty ? RUST : a],
  ],
};

/** Where the pieces of one pile lie. */
const PILE: Record<Steel, Vec3[]> = {
  coils: [
    [-0.25, 0, -0.23], [0.25, 0, -0.23], [0, 0.41, -0.23],
    [-0.25, 0, 0.23], [0.25, 0, 0.23],
  ],
  bars: [[0, 0, -0.27], [0, 0, 0], [0, 0, 0.27], [0, 0.19, -0.13], [0, 0.19, 0.13]],
  pipes: [[0, 0, -0.27], [0, 0, 0], [0, 0, 0.27], [0, 0.23, -0.135], [0, 0.23, 0.135], [0, 0.46, 0]],
  beams: [[0, 0, -0.27], [0, 0, 0], [0, 0, 0.27], [0, 0.21, -0.13], [0, 0.21, 0.13]],
};

/** A pile of finished steel standing on `at`, about 1 × 0.8. Put it inside a `Static`. */
export function SteelPile({ kind, accent, rusty = false, at = [0, 0, 0], size = 1, long = 1 }: { kind: Steel; accent: string; rusty?: boolean; at?: Vec3; size?: number; long?: number }) {
  return (
    <group position={at} scale={[size * long, size, size]}>
      {PILE[kind].map((p, i) => (
        <group key={i} position={p}>
          {PIECE[kind](accent, rusty).map(([shape, scale, position, rotation, color], k) => (
            <mesh key={k} geometry={GEO[shape]} material={mat(color)} position={position} rotation={rotation} scale={scale} castShadow={k === 0} receiveShadow />
          ))}
        </group>
      ))}
    </group>
  );
}

/** One piece as a single shape with its colors in it (use PACK_PAINT). Dispose of it when done. */
export function pieceShape(kind: Steel, accent: string): BufferGeometry {
  const c = new Color();
  const parts = PIECE[kind](accent, false).map(([shape, scale, position, rotation, color]) => {
    const g = GEO[shape].toNonIndexed();
    g.deleteAttribute('uv');
    g.applyMatrix4(new Matrix4().compose(new Vector3(...position), new Quaternion().setFromEuler(new Euler(...rotation)), new Vector3(...scale)));
    c.set(color);
    g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat()), 3));
    return g;
  });
  const shape = mergeBufferGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return shape;
}
