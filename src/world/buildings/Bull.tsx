import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, TubeGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Box, mat } from '../kit';
import { Static } from '../Static';

/*
 * The charging bull in front of the Exchange, shaped after photos of the one on
 * Wall Street: crouched on its haunches with a front leg thrust out to the
 * side, a deep chest, thick horns curving up, head low and swung
 * to one side, tail whipped up over its back. Dark bronze, worn
 * lighter on the head and brightest on the horns and hooves. It stands for the market and does
 * not change with it.
 *
 * It faces +x. Each part is a tube through rings, [x, y, z, half-width,
 * half-height], and all of one color is a single mesh.
 */
type Ring = [x: number, y: number, z: number, wide: number, tall: number];

const BRONZE = '#94602f';
const WORN = '#a56e37';
const POLISHED = '#c08d4b';
const DARK = '#33200f';

/** A flat-shaded tube through the rings, closed at both ends. One that bends from upright to level needs its own `across`, square to the bend, or it twists and pinches there. */
function tube(rings: Ring[], sides = 8, across?: Vector3): BufferGeometry {
  const at = rings.map((r) => new Vector3(r[0], r[1], r[2]));
  const loops = rings.map(([, , , wide, tall], i) => {
    const along = at[Math.min(i + 1, at.length - 1)].clone().sub(at[Math.max(i - 1, 0)]).normalize();
    // an upright part has no "up" of its own, so it takes the way the bull faces
    const up = across ?? (Math.abs(along.y) > 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0));
    const side = new Vector3().crossVectors(along, up).normalize();
    const top = new Vector3().crossVectors(side, along).normalize();
    return Array.from({ length: sides }, (_, k) => {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      return at[i].clone().addScaledVector(side, Math.cos(a) * wide).addScaledVector(top, Math.sin(a) * tall);
    });
  });
  const out: number[] = [];
  const tri = (...ps: Vector3[]) => ps.forEach((p) => out.push(p.x, p.y, p.z));
  for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides;
    for (let i = 0; i + 1 < loops.length; i++) {
      tri(loops[i][k], loops[i + 1][n], loops[i][n]);
      tri(loops[i][k], loops[i + 1][k], loops[i + 1][n]);
    }
    const last = loops.length - 1;
    tri(at[0], loops[0][k], loops[0][n]);
    tri(at[last], loops[last][n], loops[last][k]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

/** The way the lowered, turned head points, and what is sideways and up to it. */
const ALONG = new Vector3(0.71, -0.64, 0.28).normalize();
const SIDE = new Vector3(-ALONG.z, 0, ALONG.x).normalize();
const TOP = new Vector3().crossVectors(SIDE, ALONG);
/** A point on the head, from one on its middle line. */
const onHead = (x: number, y: number, z: number, side: number, top: number, along = 0): [number, number, number] => {
  const p = new Vector3(x, y, z).addScaledVector(SIDE, side).addScaledVector(TOP, top).addScaledVector(ALONG, along);
  return [p.x, p.y, p.z];
};

/** Legs from hip to hoof: one front leg thrust out to the side and the other under the chest, the back ones bent to push off. */
const LEGS: Ring[][] = [
  [[1.12, 1.65, 0.5, 0.42, 0.52], [1.26, 1.14, 0.92, 0.3, 0.34], [1.24, 0.65, 1.14, 0.2, 0.22], [1.24, 0.26, 1.22, 0.16, 0.17]],
  [[1.0, 1.6, -0.45, 0.42, 0.52], [0.98, 1.0, -0.64, 0.29, 0.33], [0.88, 0.6, -0.68, 0.19, 0.2], [0.84, 0.26, -0.68, 0.16, 0.17]],
  [[-1.25, 1.5, 0.42, 0.4, 0.6], [-1.15, 0.98, 0.66, 0.3, 0.42], [-1.72, 0.62, 0.72, 0.17, 0.2], [-1.75, 0.26, 0.74, 0.15, 0.17]],
  [[-1.1, 1.5, -0.42, 0.4, 0.6], [-0.75, 0.98, -0.62, 0.3, 0.42], [-1.2, 0.62, -0.66, 0.17, 0.2], [-1.2, 0.26, -0.66, 0.15, 0.17]],
];

const BODY = mergeGeometries([
  // haunches, a drawn-in waist, the great shoulders, then the neck
  tube([[-1.95, 1.5, 0, 0.2, 0.25], [-1.75, 1.54, 0, 0.55, 0.58], [-1.2, 1.58, 0, 0.72, 0.74], [-0.45, 1.58, 0, 0.62, 0.62], [0.3, 1.72, 0, 0.78, 0.85], [0.85, 1.92, 0, 0.92, 1.05], [1.35, 1.92, 0.04, 0.85, 1.0], [1.8, 1.8, 0.12, 0.62, 0.78], [2.1, 1.68, 0.2, 0.44, 0.5]], 10),
  // the deep chest, hanging between the front legs
  tube([[0.5, 1.0, 0, 0.2, 0.22], [1.2, 0.9, 0.02, 0.32, 0.36], [1.7, 1.08, 0.08, 0.3, 0.38], [1.98, 1.4, 0.15, 0.2, 0.22]], 7),
  ...[-1, 1].flatMap((s) => [
    // shoulder and haunch
    tube([[1.02, 2.6, s * 0.42, 0.12, 0.14], [1.12, 2.25, s * 0.72, 0.24, 0.4], [1.2, 1.75, s * 0.82, 0.27, 0.47], [1.2, 1.35, s * 0.7, 0.2, 0.34]], 7),
    tube([[-1.15, 2.12, s * 0.4, 0.1, 0.14], [-1.2, 1.78, s * 0.6, 0.24, 0.44], [-1.15, 1.35, s * 0.64, 0.24, 0.46], [-1.1, 1.0, s * 0.58, 0.15, 0.28]], 7),
  ]),
  // legs bend forward and back, so sideways is square to them all the way down
  ...LEGS.map((l) => tube(l.map(([x, y, z, wide, long]): Ring => [x, y, z, long, wide]), 8, new Vector3(0, 0, 1))),
  // the tail, up and whipped across over the back
  tube([[-1.8, 1.8, 0, 0.12, 0.12], [-2.08, 2.3, 0, 0.09, 0.09], [-2.05, 2.7, -0.08, 0.085, 0.085], [-1.88, 2.94, -0.28, 0.085, 0.085], [-1.6, 3.02, -0.56, 0.085, 0.085], [-1.3, 2.97, -0.86, 0.095, 0.095], [-1.05, 2.98, -1.13, 0.145, 0.145], [-0.78, 3.14, -1.46, 0.03, 0.03]], 7, new Vector3(0.75, 0, 0.66)),
])!;

/** The head, worn lighter than the body. */
const HEAD = mergeGeometries([
  // a wide forehead that narrows quickly to the muzzle
  tube([[1.98, 1.78, 0.14, 0.42, 0.42], [2.22, 1.64, 0.2, 0.54, 0.47], [2.48, 1.37, 0.3, 0.43, 0.38], [2.7, 1.15, 0.38, 0.3, 0.3], [2.88, 0.99, 0.45, 0.29, 0.26], [2.98, 0.89, 0.49, 0.22, 0.19]]),
  ...[-1, 1].flatMap((s) => [
    // small ears under them
    tube([[2.22 - s * 0.12, 1.62, 0.2 + s * 0.42, 0.06, 0.08], [2.18 - s * 0.2, 1.56, 0.2 + s * 0.68, 0.06, 0.14], [2.12 - s * 0.28, 1.44, 0.2 + s * 0.94, 0.015, 0.02]], 6),
    // the brow, folded down over each eye
    tube([[...onHead(2.36, 1.49, 0.25, s * 0.46, 0.2, -0.04), 0.04, 0.04], [...onHead(2.36, 1.49, 0.25, s * 0.31, 0.33, 0.04), 0.085, 0.075], [...onHead(2.36, 1.49, 0.25, s * 0.1, 0.37, 0.16), 0.05, 0.04]], 6),
    // the wings of the nostrils
    tube([[...onHead(2.86, 1.0, 0.44, s * 0.15, 0.1), 0.11, 0.1], [...onHead(2.86, 1.0, 0.44, s * 0.17, 0.27), 0.08, 0.07]], 6),
  ]),
])!;

const BRIGHT = mergeGeometries([
  // horns: straight out of the brow, then steeply up, the tips leaning in
  ...[-1, 1].map((s) => tube([[2.16 - s * 0.08, 1.9, 0.18 + s * 0.26, 0.2, 0.2], [2.16 - s * 0.18, 2.02, 0.18 + s * 0.56, 0.19, 0.19], [2.2 - s * 0.27, 2.28, 0.18 + s * 0.82, 0.16, 0.16], [2.28 - s * 0.3, 2.68, 0.18 + s * 0.9, 0.11, 0.11], [2.4 - s * 0.26, 3.12, 0.18 + s * 0.78, 0.02, 0.02]], 7)),
  // hooves like bells
  ...LEGS.map((l) => {
    const [x, , z] = l[l.length - 1];
    return tube([[x, 0.36, z, 0.17, 0.18], [x + 0.02, 0.27, z, 0.23, 0.24], [x + 0.06, 0, z, 0.27, 0.31]], 8);
  }),
])!;

/** Eyes and nostrils. */
const HOLES = mergeGeometries([-1, 1].flatMap((s) => [
  tube([[...onHead(2.48, 1.37, 0.3, s * 0.24, 0.2, 0.05), 0.08, 0.06], [...onHead(2.48, 1.37, 0.3, s * 0.29, 0.27, 0.05), 0.06, 0.04]], 6),
  tube([[...onHead(2.86, 1.0, 0.44, s * 0.17, 0.2, 0.02), 0.05, 0.035], [...onHead(2.86, 1.0, 0.44, s * 0.175, 0.285, 0.02), 0.045, 0.03]], 5),
]))!;

/**
 * A gold ring through the nose: each end goes into a nostril, and it hangs down
 * in front of the muzzle. The real one has none; the user asked for it.
 */
const RING = (() => {
  // how far to the side, how far forward and how far down from between the nostrils
  const half = [[0.15, -0.05, 0.05], [0.178, 0.05, -0.03], [0.215, 0.16, 0.04], [0.21, 0.22, 0.17], [0.13, 0.245, 0.29]];
  const at = (side: number, forward: number, down: number) => {
    const [x, y, z] = onHead(2.86, 1.0, 0.44, side, 0.285, 0.02);
    return new Vector3(x + ALONG.x * 1.3 * forward, y - down, z + ALONG.z * 1.3 * forward);
  };
  const curve = new CatmullRomCurve3([...half.map(([x, f, d]) => at(-x, f, d)), at(0, 0.25, 0.33), ...half.map(([x, f, d]) => at(x, f, d)).reverse()]);
  const g = new TubeGeometry(curve, 22, 0.033, 6).toNonIndexed();
  g.computeVertexNormals();
  return g;
})();

const SCALE = 1.35;
const PLINTH = 0.95;
/** Turned a little clockwise from square, plinth and all, so it faces the camera more. */
const TURN = -0.3;

export function ChargingBull({ at: [x, y, z] }: { at: [number, number, number] }) {
  return (
    <group position={[x, y, z]} rotation={[0, TURN, 0]}>
      <Static>
        <Box size={[6.6, 0.2, 4.4]} color="#bfb59d" />
        <Box size={[6, PLINTH - 0.35, 3.8]} at={[0, 0.2, 0]} color="#8d8676" />
        <Box size={[6.3, 0.15, 4.1]} at={[0, PLINTH - 0.15, 0]} color="#d9cfb8" />
      </Static>
      {/* moved back a little, so the hooves are in the middle and the head reaches past the edge */}
      <group position={[0.35, PLINTH, 0]} scale={SCALE}>
        <mesh geometry={BODY} material={mat(BRONZE)} castShadow receiveShadow />
        <mesh geometry={HEAD} material={mat(WORN)} castShadow receiveShadow />
        <mesh geometry={BRIGHT} material={mat(POLISHED)} castShadow receiveShadow />
        <mesh geometry={HOLES} material={mat(DARK)} />
        <mesh geometry={RING} material={mat('#f5c832')} castShadow />
      </group>
    </group>
  );
}
