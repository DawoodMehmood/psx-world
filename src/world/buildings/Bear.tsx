import { Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mat } from '../kit';
import { BRONZE, DARK, Plinth, PLINTH, POLISHED, STATUE_SCALE, tube, WORN, type Ring } from './bronze';

/*
 * The bear by the Exchange's left-hand door, the bull's opposite number, shaped
 * after photos of the one outside the Frankfurt exchange: a heavy round rump, a
 * hump over the shoulders, the back falling away to a low head with a long
 * muzzle and small round ears, thick legs and flat paws. Same bronze as the
 * bull and, like it, a landmark: it does not change with the market.
 *
 * It faces +x, its head turned toward -z, the camera's side once it is in place.
 */

const ALONG = new Vector3(0.8, -0.4, -0.45).normalize();
const SIDE = new Vector3(-ALONG.z, 0, ALONG.x).normalize();
const TOP = new Vector3().crossVectors(SIDE, ALONG);
/** A point on the head: how far along it from the neck, to the side, and up. */
const onHead = (along: number, side: number, top: number): [number, number, number] => {
  const p = new Vector3(1.5, 1.52, -0.12).addScaledVector(ALONG, along).addScaledVector(SIDE, side).addScaledVector(TOP, top);
  return [p.x, p.y, p.z];
};

/** Legs from hip to ankle, thick all the way down; one front leg and one back leg a step ahead. */
const LEGS: Ring[][] = [
  [[0.8, 1.5, 0.48, 0.42, 0.55], [0.85, 0.95, 0.58, 0.34, 0.38], [0.86, 0.45, 0.6, 0.28, 0.29], [0.86, 0.16, 0.6, 0.27, 0.28]],
  [[0.75, 1.5, -0.48, 0.42, 0.55], [1.0, 0.95, -0.58, 0.34, 0.38], [1.16, 0.45, -0.6, 0.28, 0.29], [1.2, 0.16, -0.6, 0.27, 0.28]],
  [[-1.2, 1.4, 0.42, 0.45, 0.66], [-1.08, 0.9, 0.54, 0.36, 0.46], [-1.12, 0.45, 0.56, 0.27, 0.3], [-1.1, 0.16, 0.56, 0.27, 0.29]],
  [[-1.25, 1.4, -0.42, 0.45, 0.66], [-1.3, 0.9, -0.54, 0.36, 0.46], [-1.52, 0.45, -0.56, 0.27, 0.3], [-1.5, 0.16, -0.56, 0.27, 0.29]],
];
const PAWS = LEGS.map((l) => l[l.length - 1]);

const BODY = mergeGeometries([
  // the round rump, the barrel of the belly, up over the hump, then down the neck
  tube([[-2.0, 1.45, 0, 0.25, 0.32], [-1.82, 1.5, 0, 0.6, 0.72], [-1.35, 1.58, 0, 0.84, 0.92], [-0.6, 1.58, 0, 0.88, 0.88], [0.1, 1.68, 0, 0.88, 0.94], [0.62, 1.82, 0, 0.84, 1.02], [1.05, 1.7, -0.02, 0.7, 0.86], [1.4, 1.56, -0.08, 0.55, 0.64], [1.62, 1.48, -0.16, 0.44, 0.48]], 10),
  ...[-1, 1].map((s) => tube([[0.5, 2.5, s * 0.38, 0.12, 0.14], [0.62, 2.1, s * 0.66, 0.26, 0.42], [0.78, 1.6, s * 0.72, 0.28, 0.46], [0.85, 1.2, s * 0.62, 0.2, 0.34]], 7)),
  ...LEGS.map((l) => tube(l.map(([x, y, z, wide, long]): Ring => [x, y, z, long, wide]), 8, new Vector3(0, 0, 1))),
  // flat paws
  ...PAWS.map(([x, , z]) => tube([[x - 0.3, 0.13, z, 0.18, 0.12], [x, 0.16, z, 0.31, 0.16], [x + 0.38, 0.13, z, 0.3, 0.13], [x + 0.52, 0.1, z, 0.22, 0.08]], 7)),
])!;

/** The head, worn lighter like the bull's. */
const HEAD = mergeGeometries([
  tube([[...onHead(-0.05, 0, 0), 0.42, 0.42], [...onHead(0.22, 0, 0.04), 0.52, 0.47], [...onHead(0.5, 0, 0), 0.44, 0.4], [...onHead(0.7, 0, -0.07), 0.27, 0.27]], 9),
  ...[-1, 1].map((s) => tube([[...onHead(0.12, s * 0.33, 0.32), 0.12, 0.12], [...onHead(0.1, s * 0.4, 0.5), 0.17, 0.12], [...onHead(0.08, s * 0.44, 0.64), 0.12, 0.08]], 7)),
])!;

const BRIGHT = mergeGeometries([
  // the muzzle, rubbed bright
  tube([[...onHead(0.62, 0, -0.08), 0.26, 0.24], [...onHead(0.95, 0, -0.1), 0.23, 0.2], [...onHead(1.12, 0, -0.1), 0.15, 0.14]], 8),
  // four claws on each paw
  ...PAWS.flatMap(([x, , z]) => [-0.19, -0.065, 0.065, 0.19].map((d) => tube([[x + 0.42, 0.13, z + d, 0.045, 0.05], [x + 0.66, 0.04, z + d * 1.15, 0.015, 0.015]], 4))),
])!;

/** Eyes and the tip of the nose. */
const HOLES = mergeGeometries([
  ...[-1, 1].map((s) => tube([[...onHead(0.56, s * 0.2, 0.22), 0.07, 0.07], [...onHead(0.62, s * 0.25, 0.27), 0.045, 0.045]], 6)),
  tube([[...onHead(1.02, 0, 0.0), 0.12, 0.08], [...onHead(1.17, 0, -0.03), 0.09, 0.07]], 6),
])!;

/** Turned toward the camera as much as the bull is, from the other side: it faces +z, a little toward +x. */
const TURN = 0.3 - Math.PI / 2;

export function StandingBear({ at: [x, y, z] }: { at: [number, number, number] }) {
  return (
    <group position={[x, y, z]} rotation={[0, TURN, 0]}>
      <Plinth />
      <group position={[0.05, PLINTH, 0]} scale={STATUE_SCALE}>
        <mesh geometry={BODY} material={mat(BRONZE)} castShadow receiveShadow />
        <mesh geometry={HEAD} material={mat(WORN)} castShadow receiveShadow />
        <mesh geometry={BRIGHT} material={mat(POLISHED)} castShadow receiveShadow />
        <mesh geometry={HOLES} material={mat(DARK)} />
      </group>
    </group>
  );
}
