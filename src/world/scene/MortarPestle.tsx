import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Object3D, SplineCurve, Vector2, Vector3, type Group } from 'three';
import { Ball, Box, Cyl, mat, type Vec3 } from '../kit';
import { CROSS_GREEN } from '../buildings/packs';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { GroundShadow } from './GroundShadow';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;

const points = (list: [number, number][]) => list.map(([r, y]) => new Vector2(r, y));
/** A number between 0 and 1 that is always the same for the same `n`. */
const some = (n: number) => Math.abs((Math.sin(n * 127.1) * 43758.5453) % 1);
function shape(corners: number[]) {
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(corners, 3));
  geo.computeVertexNormals();
  return geo;
}

/** The side of the bowl from its waist up to its lip, [radius, height]. */
const SIDE = new SplineCurve(points([[0.6, 0.66], [0.72, 0.8], [1.02, 1.0], [1.27, 1.28], [1.43, 1.64], [1.51, 2.0], [1.54, 2.34]])).getPoints(20);
const BOWL = new LatheGeometry([...points([[0, 0.28], [0.93, 0.28], [0.99, 0.33], [0.99, 0.43], [0.93, 0.49], [0.72, 0.55], [0.62, 0.6]]), ...SIDE], 72);
const LIP = new LatheGeometry(points([[1.52, 2.3], [1.6, 2.32], [1.65, 2.38], [1.65, 2.46], [1.6, 2.52], [1.45, 2.54], [1.39, 2.5], [1.36, 2.42], [1.33, 2.2]]), 72);
/** How far out the bowl is at a height. */
const bowlAt = (y: number) => {
  const k = Math.max(1, SIDE.findIndex((p) => p.y >= y));
  const [a, b] = [SIDE[k - 1], SIDE[k]];
  return a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
};
/** The two bars of the cross, bent round the bowl; its middle faces +z. The upright one stands a hair further out. */
const CROSS = (
  [
    [0.35, 0.115, 0.02],
    [0.115, 0.35, 0.024],
  ] as const
).map(([halfWide, halfHigh, out]) => {
  const [cols, rows, middle] = [10, 10, 1.76];
  const at = (i: number, j: number) => {
    const y = middle + halfHigh * ((2 * j) / rows - 1);
    const r = bowlAt(y) + out;
    const a = (halfWide * ((2 * i) / cols - 1)) / r;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const corners: number[] = [];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      corners.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  return shape(corners);
});

/** The herbs' surface from the edge in: a bank round the side, hollowed out where the pestle goes round. */
const BANK = points([[1.37, 2.32], [1.2, 2.41], [0.98, 2.41], [0.72, 2.3], [0.46, 2.21], [0.2, 2.22], [0, 2.25]]);
const HEAP = new LatheGeometry(BANK, 40);
const bankAt = (r: number) => {
  const k = Math.max(1, BANK.findIndex((p) => p.x <= r));
  const [a, b] = [BANK[k - 1], BANK[k]];
  return a.y + ((b.y - a.y) * (r - a.x)) / (b.x - a.x);
};
/** A leaf along x, one unit long, folded a little along its middle. */
const LEAF = (() => {
  const edge: [number, number][] = [[-0.5, 0], [-0.28, 0.17], [0, 0.24], [0.26, 0.16], [0.5, 0]];
  const corners: number[] = [];
  for (let k = 1; k < edge.length; k++) {
    const [[x0, z0], [x1, z1]] = [edge[k - 1], edge[k]];
    const [m0, m1] = [[x0, 0, 0], [x1, 0, 0]];
    corners.push(...m0, ...[x0, z0 * 0.4, z0], ...[x1, z1 * 0.4, z1], ...m0, ...[x1, z1 * 0.4, z1], ...m1);
    corners.push(...m0, ...[x1, z1 * 0.4, -z1], ...[x0, z0 * 0.4, -z0], ...m0, ...m1, ...[x1, z1 * 0.4, -z1]);
  }
  return shape(corners);
})();
/** The crushed bits lying on the heap, as one shape per green. */
const CRUSHED = ['#6b9a45', '#86b556', '#3f6a2d', '#a3c96b'].map((color, shade) => {
  const [at, p, corners]: [Object3D, Vector3, number[]] = [new Object3D(), new Vector3(), []];
  const leaf = LEAF.attributes.position;
  for (let i = 0; i < 380; i++) {
    if (Math.floor(some(i + 0.7) * 4) !== shade) continue;
    const r = Math.sqrt((i + 0.5) / 380) * 1.3;
    const a = i * 2.39996;
    at.position.set(Math.cos(a) * r, bankAt(r) + 0.02, Math.sin(a) * r);
    at.rotation.set((some(i + 1.7) - 0.5) * 0.7, some(i) * Math.PI * 2, (some(i + 2.9) - 0.5) * 0.7);
    at.scale.setScalar(0.11 + some(i + 5.1) * 0.08);
    at.updateMatrix();
    for (let v = 0; v < leaf.count; v++) corners.push(...p.fromBufferAttribute(leaf, v).applyMatrix4(at.matrix).toArray());
  }
  return { color, geo: shape(corners) };
});
/** Whole leaves and petals not crushed yet, on the bank out of the pestle's way. */
const WHOLE = Array.from({ length: 15 }, (_, i) => {
  const a = i * 2.4 + 0.3;
  const r = 1.0 + some(i + 3.3) * 0.18;
  return {
    at: [Math.cos(a) * r, bankAt(r) + 0.07, Math.sin(a) * r] as Vec3,
    rot: [(some(i) - 0.5) * 0.5, some(i + 8) * 6, 0.12] as Vec3,
    size: i % 3 === 2 ? 0.26 : 0.4,
    ink: ['#4fa35a', '#8fd07a', '#f3a9c4', '#3f8f56', '#7cc85e', '#f7d04a'][i % 6],
  };
});

/** The pestle standing on its fat end, along y. */
const PESTLE = new LatheGeometry(
  [...new SplineCurve(points([[0, -0.24], [0.21, -0.18], [0.33, -0.02], [0.36, 0.14], [0.31, 0.34], [0.23, 0.6], [0.2, 0.95], [0.2, 1.5], [0.23, 1.78], [0.31, 1.98], [0.34, 2.14], [0.29, 2.32], [0.15, 2.42], [0, 2.44]])).getPoints(40)].map((p) => new Vector2(Math.max(0, p.x), p.y)),
  40,
);

/** Pharmaceuticals: a giant stone mortar on a round plinth, with herbs in it. The pestle leans over and grinds round, faster when the district is busy. */
export function MortarPestle({ color }: { color: string }) {
  const motion = useMotion();
  const pestle = useRef<Group>(null);
  useFrame(() => {
    if (pestle.current) pestle.current.rotation.y = 0.6 + motion.t * 0.8;
  });
  const stone = '#f1f3ef';
  return (
    <group>
      <Static>
        {/* a foot, a waist and a round bowl in one piece of stone, and a thick lip */}
        <mesh geometry={BOWL} material={mat(stone)} castShadow receiveShadow />
        <mesh geometry={LIP} material={mat(color)} castShadow receiveShadow />
        {/* one green cross, painted on the bowl below the lip */}
        {CROSS.map((bar, i) => (
          <mesh key={i} geometry={bar} material={mat(CROSS_GREEN)} rotation={[0, FACING, 0]} receiveShadow />
        ))}
        {/* herbs crushed to a coarse green heap, hollow where the pestle goes round, with whole leaves and petals still round the edge */}
        <mesh geometry={HEAP} material={mat('#527a35')} receiveShadow />
        {CRUSHED.map(({ color: ink, geo }) => (
          <mesh key={ink} geometry={geo} material={mat(ink)} receiveShadow />
        ))}
        {WHOLE.map(({ at, rot, size, ink }, i) => (
          <mesh key={i} geometry={LEAF} material={mat(ink)} position={at} rotation={rot} scale={size} receiveShadow />
        ))}
        {/* two capsules and a few tablets, as if dropped: the capsules together on the right, two tablets on the left; clear of the lamp post in front */}
        {[
          [-0.1, 1.37, 1.45, 0.46, color],
          [0.46, 1.48, 0.6, 0.46, '#f0629a'],
        ].map(([a, r, turn, y, c]) => (
          <group key={a as number} position={[Math.cos(a as number) * (r as number), y as number, Math.sin(a as number) * (r as number)]} rotation={[0, turn as number, 0]}>
            <Cyl r={0.18} h={0.25} at={[0.125, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#ffffff" center />
            <Ball r={0.18} at={[0.25, 0, 0]} color="#ffffff" />
            <Cyl r={0.18} h={0.25} at={[-0.125, 0, 0]} rot={[0, 0, Math.PI / 2]} color={c as string} center />
            <Ball r={0.18} at={[-0.25, 0, 0]} color={c as string} />
          </group>
        ))}
        {[
          [1.42, 1.88, 0.28, 0.5, '#f7d04a', '#b08a1c'],
          [1.66, 1.45, 0.28, 1.5, '#9adbe4', '#5a9fab'],
          [0.12, 1.88, 0.28, 0.1, '#ffffff', '#a3aaa9'],
        ].map(([a, r, y, turn, c, line], i) => (
          <group key={a as number} position={[Math.cos(a as number) * (r as number), y as number, Math.sin(a as number) * (r as number)]} rotation={[0, turn as number, 0]}>
            <Cyl r={0.2} h={0.1} color={c as string} />
            {/* the line it is snapped in half along; the first has a cross, for quarters */}
            <Box size={[0.385, 0.012, 0.032]} at={[0, 0.094, 0]} color={line as string} shadow={false} />
            {i === 0 && <Box size={[0.032, 0.012, 0.385]} at={[0, 0.0935, 0]} color={line as string} shadow={false} />}
          </group>
        ))}
      </Static>
      {/* or light shows between the bowl and its foot */}
      <GroundShadow geometry={BOWL} at={[0, 0, 0]} />
      <group ref={pestle} position={[0, 2.35, 0]}>
        <Static moving>
          <group position={[0.42, 0, 0]} rotation={[0, 0, -0.5]}>
            <mesh geometry={PESTLE} material={mat(stone)} castShadow receiveShadow />
            <Cyl round r={0.215} h={0.16} at={[0, 1.4, 0]} color={color} shadow={false} />
          </group>
        </Static>
      </group>
    </group>
  );
}
