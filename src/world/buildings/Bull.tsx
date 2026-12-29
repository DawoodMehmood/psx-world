import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Box, mat } from '../kit';
import { Static } from '../Static';

/*
 * The charging bull in front of the Exchange, after the one on Wall Street:
 * weight on the shoulders, head low and swung to one side, tail whipped up. It
 * stands for the market and does not change with it.
 *
 * It faces +x. Each part is a tube through rings, [x, y, z, half-width,
 * half-height], and all of one color is a single mesh.
 */
type Ring = [x: number, y: number, z: number, wide: number, tall: number];

const BRONZE = '#a9682a';
const HORN = '#e9d6a6';
const HOOF = '#4a2d14';

/** A flat-shaded tube through the rings, closed at both ends. */
function tube(rings: Ring[], sides = 8): BufferGeometry {
  const at = rings.map((r) => new Vector3(r[0], r[1], r[2]));
  const loops = rings.map(([, , , wide, tall], i) => {
    const along = at[Math.min(i + 1, at.length - 1)].clone().sub(at[Math.max(i - 1, 0)]).normalize();
    // an upright part has no "up" of its own, so it takes the way the bull faces
    const up = Math.abs(along.y) > 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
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

/** Legs from hip to hoof: the two in front braced, the back ones pushing off. */
const LEGS: Ring[][] = [
  [[1.1, 1.6, 0.42, 0.38, 0.48], [1.4, 0.98, 0.55, 0.25, 0.3], [1.42, 0.58, 0.57, 0.17, 0.18], [1.32, 0.2, 0.57, 0.16, 0.17]],
  [[1.0, 1.6, -0.42, 0.38, 0.48], [0.95, 0.98, -0.57, 0.25, 0.3], [0.78, 0.58, -0.59, 0.17, 0.18], [0.66, 0.2, -0.59, 0.16, 0.17]],
  [[-1.2, 1.6, 0.36, 0.38, 0.56], [-1.35, 1.02, 0.5, 0.29, 0.4], [-1.85, 0.58, 0.52, 0.16, 0.19], [-1.95, 0.2, 0.52, 0.15, 0.17]],
  [[-1.05, 1.6, -0.36, 0.38, 0.56], [-0.85, 1.02, -0.5, 0.29, 0.4], [-1.25, 0.58, -0.52, 0.16, 0.19], [-1.25, 0.2, -0.52, 0.15, 0.17]],
];

const BODY = mergeGeometries([
  // rump, belly, the big shoulders, then the neck dropping away
  tube([[-1.85, 1.7, 0, 0.22, 0.24], [-1.65, 1.7, 0, 0.55, 0.54], [-1.1, 1.7, 0, 0.68, 0.7], [-0.3, 1.6, 0, 0.66, 0.66], [0.45, 1.75, 0, 0.8, 0.88], [1.0, 1.95, 0, 0.84, 1.04], [1.5, 1.86, 0.04, 0.68, 0.88], [1.95, 1.68, 0.12, 0.5, 0.62], [2.25, 1.52, 0.2, 0.34, 0.42]], 10),
  // the head: a broad brow, a short face and a square muzzle
  tube([[1.95, 1.72, 0.12, 0.3, 0.34], [2.25, 1.55, 0.2, 0.45, 0.42], [2.55, 1.28, 0.32, 0.4, 0.36], [2.78, 1.05, 0.42, 0.28, 0.27], [2.95, 0.9, 0.5, 0.27, 0.25], [3.05, 0.82, 0.55, 0.2, 0.18]]),
  // ears
  ...[-1, 1].map((s) => tube([[2.2, 1.55, 0.2 + s * 0.34, 0.08, 0.1], [2.1, 1.5, 0.2 + s * 0.58, 0.05, 0.13], [2.0, 1.42, 0.2 + s * 0.74, 0.02, 0.03]], 5)),
  ...LEGS.map((l) => tube(l)),
  // the tail, up and over
  tube([[-1.75, 1.95, 0, 0.1, 0.1], [-2.2, 2.4, 0.05, 0.07, 0.07], [-2.35, 2.85, 0.15, 0.06, 0.06], [-2.05, 3.2, 0.3, 0.06, 0.06], [-1.75, 3.25, 0.42, 0.15, 0.15], [-1.4, 3.05, 0.5, 0.03, 0.03]], 6),
])!;

const HORNS = mergeGeometries([-1, 1].map((s) => tube([[2.2, 1.85, 0.2 + s * 0.26, 0.16, 0.16], [2.24, 1.98, 0.2 + s * 0.7, 0.14, 0.14], [2.34, 2.35, 0.2 + s * 1.02, 0.1, 0.1], [2.52, 2.85, 0.2 + s * 0.98, 0.02, 0.02]], 6)))!;

/** Hooves, eyes and nostrils. */
const DARK = mergeGeometries([...LEGS.map((l) => {
  const [x, , z] = l[l.length - 1];
  return tube([[x, 0.24, z, 0.17, 0.18], [x + 0.06, 0, z, 0.21, 0.25]], 6);
}),
  ...[-1, 1].map((s) => tube([[2.46, 1.44, 0.3 + s * 0.34, 0.09, 0.09], [2.48, 1.46, 0.3 + s * 0.45, 0.06, 0.06]], 6)),
  ...[-1, 1].map((s) => tube([[3.0, 0.9, 0.53 + s * 0.12, 0.06, 0.06], [3.09, 0.88, 0.57 + s * 0.12, 0.04, 0.04]], 5)),
])!;

const SCALE = 1.35;
const PLINTH = 0.95;
/** Turned a little clockwise from square, plinth and all, so it faces the camera more. */
const TURN = -0.3;

export function ChargingBull({ at: [x, y, z] }: { at: [number, number, number] }) {
  return (
    <group position={[x, y, z]} rotation={[0, TURN, 0]}>
      <Static>
        <Box size={[6.6, 0.2, 3]} color="#bfb59d" />
        <Box size={[6, PLINTH - 0.35, 2.4]} at={[0, 0.2, 0]} color="#8d8676" />
        <Box size={[6.3, 0.15, 2.7]} at={[0, PLINTH - 0.15, 0]} color="#d9cfb8" />
      </Static>
      {/* moved back a little, so the hooves are in the middle and the head reaches past the edge */}
      <group position={[0.35, PLINTH, 0]} scale={SCALE}>
        <mesh geometry={BODY} material={mat(BRONZE)} castShadow receiveShadow />
        <mesh geometry={HORNS} material={mat(HORN)} castShadow />
        <mesh geometry={DARK} material={mat(HOOF)} />
      </group>
    </group>
  );
}
