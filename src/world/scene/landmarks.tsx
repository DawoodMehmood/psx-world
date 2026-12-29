import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Object3D, Shape, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { Ball, Blob, Box, Cone, Cyl, GEO, mat, Rope } from '../kit';
import { Many } from '../movers';
import { useMotion } from '../motion';
import { wobble } from '../calm';
import { Static } from '../Static';

/* Park landmarks with a story of their own (SPEC §11). Each works faster when its district is busy. */

/** Turned this far, a thing's +z side looks straight at the camera. */
const FACING = Math.PI / 4;
const dummy = new Object3D();
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ── cement: a concrete mixer ─────────────────────────────────────────────────

/** The drum's outline, [radius, distance along its axis] from its closed bottom to its mouth. */
const DRUM: [number, number][] = [
  [0, -1],
  [0.5, -1],
  [0.86, -0.76],
  [1.05, -0.3],
  [1.05, 0.15],
  [0.68, 1],
];
const WALL = 0.05;
const DRUM_OUTSIDE = new LatheGeometry(DRUM.map(([r, y]) => new Vector2(r, y)), 20);
/** The same outline a wall's thickness in, wound the other way, so it is seen from inside. */
const DRUM_INSIDE = new LatheGeometry(DRUM.map(([r, y]) => new Vector2(Math.max(0, r - WALL), y === -1 ? y + WALL : y)).reverse(), 20);
const DRUM_LIP = new TorusGeometry(0.67, 0.06, 6, 20).rotateX(Math.PI / 2).translate(0, 1, 0);
/** How far the drum leans over from upright, mouth to the front. */
const LEAN = 0.78;
/** How far it is turned from facing the camera, so its side shows as well as its mouth. */
const ASIDE = 0.85;
/** How high the concrete stands, from the drum's middle: just under the lowest point of its mouth. */
const LEVEL = 0.18;

const insideRadius = (s: number) => {
  for (let i = 2; i < DRUM.length; i++) {
    const [[r0, y0], [r1, y1]] = [DRUM[i - 1], DRUM[i]];
    if (s <= y1) return r0 + ((r1 - r0) * (s - y0)) / (y1 - y0) - WALL;
  }
  return DRUM[DRUM.length - 1][0] - WALL;
};
/** Where the level surface is at `s` along the axis: how far to the drum's low side. */
const levelAt = (s: number) => (s * Math.cos(LEAN) - LEVEL) / Math.sin(LEAN);
/** The top of the concrete: a level cut through the leaning drum, in the drum's own directions. */
const CONCRETE = (() => {
  const pos: number[] = [];
  const steps = 14;
  // only as far along the drum as the level surface is inside it
  const along = Array.from({ length: 200 }, (_, i) => -1 + WALL + ((2 - WALL) * i) / 199).filter((s) => Math.abs(levelAt(s)) < insideRadius(s));
  const [from, to] = [along[0], along[along.length - 1]];
  const cut = (i: number) => {
    const s = from + ((to - from) * i) / steps;
    const w = levelAt(s);
    return { s, w, u: Math.sqrt(Math.max(0, insideRadius(s) ** 2 - w * w)) };
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = [cut(i), cut(i + 1)];
    pos.push(-a.u, a.s, a.w, b.u, b.s, b.w, a.u, a.s, a.w);
    pos.push(-a.u, a.s, a.w, -b.u, b.s, b.w, b.u, b.s, b.w);
  }
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
})();

const TEETH = 22;
const LUMPS = 7;

/** Cement: the tilting concrete mixer of every building site, as tall as a house. Its drum turns and the wet concrete tumbles in it. */
export function ConcreteMixer({ color }: { color: string }) {
  const motion = useMotion();
  const drum = useRef<Group>(null);
  const lumps = useRef<InstancedMesh>(null);
  useFrame(() => {
    const turn = motion.t * 0.9;
    if (drum.current) drum.current.rotation.y = -turn; // up on the left, the side of the inside you can see
    const m = lumps.current;
    if (!m) return;
    // each lump rides up the wall with the drum, lets go and drops back into the concrete
    for (let i = 0; i < LUMPS; i++) {
      const p = (turn / 2.6 + i / LUMPS) % 1;
      const s = -0.62 + (i % 4) * 0.2;
      const r = insideRadius(s) - 0.12;
      const up = Math.min(1, p / 0.7);
      const a = 0.9 + up * 1.8;
      const fall = Math.max(0, (p - 0.7) / 0.3);
      const from = Math.cos(a) * r;
      dummy.position.set(-Math.sin(a) * r * (1 - fall * 0.7), s, from + (levelAt(s) - from) * fall * fall);
      dummy.rotation.set(i, p * 5, 0);
      dummy.scale.setScalar(0.14 * smooth(0, 0.12, p) * (1 - smooth(0.92, 1, p)));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const steel = '#4f5a63';
  const paint = '#ee8a2a';
  return (
    <group>
      <Static>
        <Cyl r={2.25} h={0.14} color="#b0aba1" />
        <Cyl r={1.98} h={0.14} at={[0, 0.14, 0]} color="#d6d1c6" />
      </Static>
      <group position={[0, 0.28, 0]} rotation={[0, FACING - ASIDE, 0]}>
        <Static>
          {/* the stand: a post on a long foot at each side, tied together behind */}
          {[-1.36, 1.36].map((x) => (
            <group key={x}>
              <Box size={[0.24, 0.14, 1.7]} at={[x, 0, 0]} color={steel} />
              <Rope from={[x, 0.1, -0.7]} to={[x, 1.72, 0]} r={0.08} color={steel} shadow />
              <Rope from={[x, 0.1, 0.7]} to={[x, 1.72, 0]} r={0.08} color={steel} shadow />
              <Cyl r={0.19} h={0.2} at={[x, 1.72, 0]} rot={[0, 0, Math.PI / 2]} color="#39424a" center />
            </group>
          ))}
          <Box size={[2.72, 0.12, 0.14]} at={[0, 0.01, -0.62]} color={steel} />
          {/* the wheel that tips the drum */}
          <group position={[-1.52, 1.72, 0]} rotation={[0, Math.PI / 2, 0]}>
            <mesh geometry={HAND_WHEEL} material={mat(color)} castShadow />
            {[0, 1, 2].map((i) => (
              <Box key={i} size={[0.96, 0.06, 0.06]} at={[0, -0.03, 0]} rot={[0, 0, (i * Math.PI) / 3]} color={color} shadow={false} />
            ))}
          </group>
          {/* the cradle: arms from the posts round to the bearing under the drum */}
          <group position={[0, 1.72, 0]} rotation={[LEAN, 0, 0]}>
            {[-1.25, 1.25].map((x) => (
              <Rope key={x} from={[x * 1.04, 0, 0]} to={[x * 0.66, -1.17, 0]} r={0.07} color="#39424a" shadow />
            ))}
            <Box size={[1.76, 0.12, 0.24]} at={[0, -1.24, 0]} color="#39424a" />
            <Cyl r={0.24} h={0.2} at={[0, -1.14, 0]} color={steel} />
            <mesh geometry={CONCRETE} material={mat('#8d8f8c')} receiveShadow />
          </group>
        </Static>
        <group position={[0, 1.72, 0]} rotation={[LEAN, 0, 0]}>
          <group ref={drum}>
            <Static moving>
              <mesh geometry={DRUM_OUTSIDE} material={mat(paint)} castShadow receiveShadow />
              <mesh geometry={DRUM_INSIDE} material={mat('#77706a')} receiveShadow />
              <mesh geometry={DRUM_LIP} material={mat('#c96a17')} castShadow />
              {/* the toothed ring that turns it: its teeth, and the blades inside, show it going round */}
              <Cyl r={1.08} h={0.14} at={[0, -0.08, 0]} color="#39424a" center />
              {Array.from({ length: TEETH }, (_, i) => {
                const a = (i / TEETH) * Math.PI * 2;
                return <Box key={i} size={[0.1, 0.14, 0.12]} at={[Math.sin(a) * 1.1, -0.15, Math.cos(a) * 1.1]} rot={[0, a, 0]} color="#59646d" shadow={false} />;
              })}
              {[0, 1, 2].map((i) => (
                <group key={i} rotation={[0, (i / 3) * Math.PI * 2, 0]}>
                  <Box size={[0.07, 0.95, 0.3]} at={[0, -0.6, 0.67]} color="#5a544f" shadow={false} />
                </group>
              ))}
            </Static>
          </group>
          <Many ref={lumps} args={[GEO.blob, mat('#a3a5a1'), LUMPS]} frustumCulled={false} />
        </group>
      </group>
      <Static>
        <group rotation={[0, FACING, 0]}>
          {/* two bags of cement, and a heap of sand with a shovel stuck in it */}
          {[
            [-1.3, 0.28, 0.72, 0.5],
            [-1.27, 0.56, 0.7, 0.2],
          ].map(([x, y, z, turn]) => (
            <group key={y} position={[x, y, z]} rotation={[0, turn, 0]}>
              <Box size={[0.92, 0.27, 0.56]} color="#cdb58c" rounded={0.1} />
              <Box size={[0.36, 0.28, 0.57]} at={[0, -0.002, 0]} color={color} rounded={0.1} shadow={false} />
            </group>
          ))}
          <Blob size={[0.56, 0.34, 0.46]} at={[-0.42, 0.32, 1.42]} color="#d9b56c" />
          <Blob size={[0.36, 0.22, 0.32]} at={[-0.8, 0.3, 1.36]} rot={[0, 0.8, 0]} color="#cfa95f" />
          <Rope from={[-0.4, 0.5, 1.42]} to={[-0.62, 1.3, 1.58]} r={0.035} color="#a37444" shadow />
          <Box size={[0.24, 0.05, 0.06]} at={[-0.62, 1.28, 1.58]} color="#a37444" />
        </group>
      </Static>
    </group>
  );
}

const HAND_WHEEL = new TorusGeometry(0.48, 0.05, 6, 18);

// ── fertilizer: a sack in a field that grows back ────────────────────────────

/** The sack as slices from the ground up: [height, width, depth]. Fat below, drawn in at the neck. */
const SLICES: [number, number, number][] = [
  [0, 1.22, 0.8],
  [0.14, 1.5, 1.02],
  [0.75, 1.54, 1.06],
  [1.3, 1.4, 0.94],
  [1.72, 1.2, 0.78],
  [1.86, 1.2, 0.78],
];
/** A soft-cornered body through the slices. */
function bag(slices: [number, number, number][], closed = false) {
  const N = 20;
  const pos: number[] = [];
  const at = ([y, w, d]: [number, number, number], i: number) => {
    const a = (i / N) * Math.PI * 2;
    const [c, z] = [Math.cos(a), Math.sin(a)];
    const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.55;
    return [(soft(c) * w) / 2, y, (soft(z) * d) / 2];
  };
  const tri = (...p: number[][]) => p.forEach((q) => pos.push(...q));
  for (let k = 1; k < slices.length; k++)
    for (let i = 0; i < N; i++) {
      const [a, b, c, d] = [at(slices[k - 1], i), at(slices[k - 1], i + 1), at(slices[k], i + 1), at(slices[k], i)];
      tri(a, c, b);
      tri(a, d, c);
    }
  if (closed) for (let i = 1; i < N - 1; i++) tri(at(slices[slices.length - 1], 0), at(slices[slices.length - 1], i + 1), at(slices[slices.length - 1], i));
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
const SACK = bag(SLICES);
/** The top rolled down over itself, like a cuff. */
const SACK_MOUTH = bag(
  [
    [1.74, 1.24, 0.82],
    [1.74, 1.42, 0.98],
    [1.86, 1.48, 1.04],
    [2.0, 1.44, 1.0],
    [2.04, 1.34, 0.9],
  ],
  true,
);
/** Two stripes printed round it, lying on its slope. */
const SACK_BANDS = [
  [1.34, 1.54],
  [1.23, 1.29],
].map(([low, high]) =>
  bag(
    [low, high].map((y) => {
      const k = SLICES.findIndex(([top]) => top >= y);
      const [[y0, w0, d0], [y1, w1, d1]] = [SLICES[k - 1], SLICES[k]];
      const f = (y - y0) / (y1 - y0);
      return [y, w0 + (w1 - w0) * f + 0.02, d0 + (d1 - d0) * f + 0.02];
    }),
  ),
);

const FIELD = { inner: 1.05, outer: 2.3, middle: 1.68 };
/** Where the wheat stands: [angle, distance from the middle, size]. */
const PLANTS: [number, number, number][] = [
  { r: 1.32, n: 13 },
  { r: 1.68, n: 17 },
  { r: 2.04, n: 21 },
].flatMap(({ r, n }, ring) => Array.from({ length: n }, (_, i): [number, number, number] => [((i + ring * 0.37) / n) * Math.PI * 2, r, 0.9 + ((i * 7 + ring * 3) % 5) * 0.05]));

const plain = (g: BufferGeometry) => {
  const out = g.index ? g.toNonIndexed() : g.clone();
  out.deleteAttribute('uv');
  return out;
};
/** A stalk 1 high, with two leaves. */
const STALK = mergeBufferGeometries([
  plain(GEO.cylLow).scale(0.032, 1, 0.032).translate(0, 0.5, 0),
  plain(GEO.cone).scale(0.035, 0.5, 0.012).translate(0, 0.25, 0).rotateZ(-0.6).translate(0, 0.3, 0),
  plain(GEO.cone).scale(0.035, 0.42, 0.012).translate(0, 0.21, 0).rotateZ(0.65).translate(0, 0.5, 0),
])!;
/** A fat ear of grain, standing on the end of its stalk. */
const EAR = mergeBufferGeometries([
  ...[0, 1, 2, 3].flatMap((k) => [0, 1, 2].map((q) => plain(GEO.blob).scale(0.075, 0.125, 0.075).translate(0.07, 0.08 + k * 0.125, 0).rotateY((q / 3) * Math.PI * 2 + k * 1.05))),
  plain(GEO.cone).scale(0.06, 0.24, 0.06).translate(0, 0.62, 0),
])!;
const GREEN = new Color('#58a83c');
const RIPE = new Color('#f0bd3c');
const YOUNG_EAR = new Color('#a9c44a');
const tint = new Color();
/** How far ahead of the harvester's middle it cuts, and how far behind it the ground is clear, as angles. */
const CUTTER = 0.44;
const GRAINS = 12;

/** Fertilizer: a giant open sack in a round wheat field. A harvester cuts its way round and spreads white grains behind it, and the wheat has grown back by the time it returns. */
export function SackField({ color }: { color: string }) {
  const motion = useMotion();
  const harvester = useRef<Group>(null);
  const reel = useRef<Group>(null);
  const stalks = useRef<InstancedMesh>(null);
  const ears = useRef<InstancedMesh>(null);
  const grains = useRef<InstancedMesh>(null);
  useFrame(() => {
    const at = motion.t * 0.22;
    if (harvester.current) harvester.current.rotation.y = -at;
    if (reel.current) reel.current.rotation.z = -motion.t * 3;
    const [a, b, c] = [stalks.current, ears.current, grains.current];
    if (!a || !b || !c) return;
    PLANTS.forEach(([angle, r, size], i) => {
      // 0 when just cut, 1 when about to be
      const age = ((((at + CUTTER - angle) / (Math.PI * 2)) % 1) + 1) % 1;
      const h = (0.07 + smooth(0.17, 0.72, age) * 0.72) * size;
      const sway = Math.sin(motion.t * 1.6 + i) * 0.03 * h;
      dummy.position.set(Math.cos(angle) * r, 0.16, Math.sin(angle) * r);
      dummy.rotation.set(sway, i * 1.9, sway);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      a.setMatrixAt(i, dummy.matrix);
      const ripe = smooth(0.62, 0.86, age);
      a.setColorAt(i, tint.lerpColors(GREEN, RIPE, ripe * 0.7));
      dummy.translateY(h);
      dummy.scale.setScalar(Math.max(0.001, smooth(0.45, 0.75, age) * size * 0.85));
      dummy.updateMatrix();
      b.setMatrixAt(i, dummy.matrix);
      b.setColorAt(i, tint.lerpColors(YOUNG_EAR, RIPE, ripe));
    });
    for (let i = 0; i < GRAINS; i++) {
      const p = (motion.t * 0.9 + i / GRAINS) % 1;
      // thrown out behind the harvester, and left where they land
      const angle = at - 0.4 - p * 0.18;
      const r = FIELD.middle + (((i * 5) % GRAINS) / (GRAINS - 1) - 0.5) * 0.95 * (0.3 + p * 0.7);
      dummy.position.set(Math.cos(angle) * r, 0.2 + (1 - p * p) * 0.36, Math.sin(angle) * r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.042 * (1 - smooth(0.85, 1, p)) + 0.001);
      dummy.updateMatrix();
      c.setMatrixAt(i, dummy.matrix);
    }
    for (const m of [a, b, c]) m.instanceMatrix.needsUpdate = true;
    for (const m of [a, b]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  const sack = '#f4f1e6';
  return (
    <group>
      <Static>
        <Cyl r={2.45} h={0.1} color="#d8d0bb" />
        <Cyl r={FIELD.outer} h={0.16} color="#8a6238" />
        <Cyl r={FIELD.inner} h={0.2} color="#d8d0bb" />
        <group position={[0, 0.2, 0]} rotation={[0, FACING, 0]}>
          {/* the sack: fuller at the bottom, its mouth rolled down over a heap of white grains */}
          <mesh geometry={SACK} material={mat(sack)} castShadow receiveShadow />
          <mesh geometry={SACK_MOUTH} material={mat('#e4dfcd')} castShadow receiveShadow />
          <mesh geometry={SACK_BANDS[0]} material={mat(color)} />
          <mesh geometry={SACK_BANDS[1]} material={mat('#f0bd3c')} />
          <group position={[0, 2.02, 0]} scale={[1.2, 0.56, 0.8]}>
            <Ball r={0.54} color="#ffffff" />
          </group>
          {HEAP.map(([x, y, z], i) => (
            <Ball key={i} r={0.085} at={[x, y, z]} color={i % 3 ? '#ffffff' : '#e9eef0'} shadow={false} />
          ))}
          {/* a green shoot printed on its front */}
          <Box size={[0.07, 0.56, 0.04]} at={[0, 0.42, 0.515]} color={color} shadow={false} />
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.2, s > 0 ? 1.0 : 0.86, 0.505]} rotation={[0, 0, s * 0.6]} scale={[1, 0.46, 0.14]}>
              <Ball r={0.23} color={color} shadow={false} />
            </group>
          ))}
        </group>
      </Static>
      <Many ref={stalks} args={[STALK, mat('#ffffff'), PLANTS.length]} frustumCulled={false} castShadow />
      <Many ref={ears} args={[EAR, mat('#ffffff'), PLANTS.length]} frustumCulled={false} castShadow />
      <Many ref={grains} args={[GEO.ball, mat('#ffffff'), GRAINS]} frustumCulled={false} />
      <group ref={harvester}>
        {/* nose along +x, the way it goes */}
        <group position={[FIELD.middle, 0.14, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <Static moving single>
            <Box size={[0.86, 0.4, 0.56]} at={[-0.12, 0.26, 0]} color={color} rounded={0.05} />
            <Box size={[0.5, 0.18, 0.5]} at={[-0.24, 0.64, 0]} color="#f0bd3c" />
            <Box size={[0.3, 0.42, 0.48]} at={[0.2, 0.62, 0]} color="#cfe9f7" />
            <Box size={[0.36, 0.06, 0.54]} at={[0.2, 1.04, 0]} color={color} />
            <Cyl r={0.23} h={0.68} at={[0.16, 0.23, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" center />
            <Cyl r={0.1} h={0.7} at={[0.16, 0.23, 0]} rot={[Math.PI / 2, 0, 0]} color="#f0bd3c" low center />
            <Cyl r={0.15} h={0.6} at={[-0.4, 0.15, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" center />
            {/* the feeder, and the wide trough the reel sweeps the wheat into */}
            <Box size={[0.24, 0.16, 0.3]} at={[0.4, 0.16, 0]} color="#5b656d" />
            <Box size={[0.1, 0.26, 1.06]} at={[0.5, 0.05, 0]} color="#f0bd3c" />
            <Box size={[0.32, 0.05, 1.06]} at={[0.64, 0.03, 0]} color="#f0bd3c" />
            {[-0.52, 0.52].map((z) => (
              <Box key={z} size={[0.36, 0.2, 0.04]} at={[0.64, 0.08, z]} color="#f0bd3c" />
            ))}
          </Static>
          <group ref={reel} position={[0.7, 0.28, 0]}>
            <Static moving single>
              <Cyl r={0.025} h={1.0} rot={[Math.PI / 2, 0, 0]} color="#5b656d" low center />
              {[0, 1, 2, 3, 4].map((i) => (
                <group key={i} rotation={[0, 0, (i / 5) * Math.PI * 2]}>
                  <Box size={[0.03, 0.035, 0.98]} at={[0, 0.15, 0]} color="#d8463b" />
                  <Box size={[0.025, 0.16, 0.025]} at={[0, 0, 0.44]} color="#d8463b" />
                  <Box size={[0.025, 0.16, 0.025]} at={[0, 0, -0.44]} color="#d8463b" />
                </group>
              ))}
            </Static>
          </group>
        </group>
      </group>
    </group>
  );
}

/** Loose grains lying on the heap in the sack. */
const HEAP = Array.from({ length: 22 }, (_, i): [number, number, number] => {
  const a = i * 2.4;
  const r = Math.sqrt((i + 0.5) / 22) * 0.88;
  return [Math.cos(a) * r * 0.648, 2.02 + 0.302 * Math.sqrt(1 - r * r), Math.sin(a) * r * 0.432];
});

// ── oil and gas: a platform at sea ───────────────────────────────────────────

const POOL = { r: 2.3, inner: 2.1, wall: 0.42, water: 0.3 };
/** The pool's wall: up its outside, across its rim and down to the water. */
const POOL_WALL = new LatheGeometry(
  [
    [POOL.r, 0],
    [POOL.r, POOL.wall],
    [POOL.inner, POOL.wall],
    [POOL.inner, 0.1],
  ].map(([r, y]) => new Vector2(r, y)),
  28,
);
const RIPPLE = new TorusGeometry(1, 0.07, 4, 16).rotateX(Math.PI / 2);
/** The platform stands on four legs; its deck is this high. */
const DECK = { x: 0.85, z: 0.6, y: 1.45, w: 2.3, d: 1.7 };
const LEGS: [number, number][] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];
const RIPPLES = LEGS.length * 2;
/** The mast on the deck: where it stands, how tall it is, and half its width at its foot and its top. */
const MAST = { x: 0.1, z: -0.2, h: 1.9, foot: 0.42, top: 0.13 };
const SAIL = 1.76;

/** Oil and gas: an oil platform in a round pool of sea. A supply boat sails round it, its crane swings, and the flame on its boom grows when the district is busy. */
export function OilPlatform({ color }: { color: string }) {
  const motion = useMotion();
  const boat = useRef<Group>(null);
  const hull = useRef<Group>(null);
  const crane = useRef<Group>(null);
  const drill = useRef<Group>(null);
  const flame = useRef<Group>(null);
  const ripples = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    if (boat.current) boat.current.rotation.y = -t * 0.28;
    if (hull.current) {
      hull.current.position.y = POOL.water + Math.sin(t * 2) * 0.02;
      hull.current.rotation.x = Math.sin(t * 1.6) * 0.06;
      hull.current.rotation.z = Math.sin(t * 2.1) * 0.05;
    }
    if (crane.current) crane.current.rotation.y = 0.1 + Math.sin(t * 0.5) * 0.75;
    if (drill.current) drill.current.position.y = MAST.h * (0.42 + Math.cos(t * 0.8) * 0.2);
    if (flame.current) {
      const size = 0.7 + motion.intensity * 0.6;
      const flicker = 1 + wobble(Math.sin(t * 9)) * 0.1;
      flame.current.scale.set(size, size * flicker, size);
    }
    const m = ripples.current;
    if (!m) return;
    // rings spread from each leg and sink away
    for (let i = 0; i < RIPPLES; i++) {
      const [sx, sz] = LEGS[i % LEGS.length];
      const p = (t * 0.35 + i * 0.29) % 1;
      const r = 0.16 + p * 0.3;
      dummy.position.set(sx * DECK.x, POOL.water + 0.012 - p * p * 0.035, sz * DECK.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(r, 0.25, r);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const steel = '#4b555d';
  const yellow = '#f2b632';
  const cream = '#f4efe2';
  const half = (f: number) => MAST.foot + (MAST.top - MAST.foot) * f;
  return (
    <group>
      <Static>
        <mesh geometry={POOL_WALL} material={mat('#d6cdb8')} castShadow receiveShadow />
        <Cyl r={POOL.inner} h={POOL.water} color="#3d9fc6" shadow={false} />
      </Static>
      <group rotation={[0, FACING - 0.38, 0]}>
        <Static>
          {/* four legs with crossed braces, and the pipes that go down to the wells */}
          {LEGS.map(([sx, sz], i) => {
            const [x, z] = [sx * DECK.x, sz * DECK.z];
            const [nx, nz] = LEGS[(i + 1) % 4];
            const [x2, z2] = [nx * DECK.x, nz * DECK.z];
            return (
              <group key={i}>
                <Cyl r={0.13} h={DECK.y} at={[x, 0, z]} color={yellow} />
                <Rope from={[x, 0.45, z]} to={[x2, DECK.y - 0.1, z2]} r={0.04} color={yellow} shadow />
                <Rope from={[x2, 0.45, z2]} to={[x, DECK.y - 0.1, z]} r={0.04} color={yellow} shadow />
              </group>
            );
          })}
          {[-0.12, 0.1, 0.32].map((x) => (
            <Cyl key={x} r={0.05} h={DECK.y} at={[x, 0, MAST.z]} color={steel} low />
          ))}
          <group position={[0, DECK.y, 0]}>
            <Box size={[DECK.w, 0.18, DECK.d]} color={color} />
            <Box size={[DECK.w - 0.08, 0.03, DECK.d - 0.08]} at={[0, 0.17, 0]} color="#8f979c" shadow={false} />
          </group>
          <group position={[0, DECK.y + 0.18, 0]}>
            {/* a rail along the two sides you see */}
            {[-1.1, -0.55, 0, 0.55, 1.1].map((x) => (
              <Box key={x} size={[0.04, 0.2, 0.04]} at={[x, 0, 0.82]} color={cream} shadow={false} />
            ))}
            <Box size={[2.24, 0.04, 0.04]} at={[0, 0.18, 0.82]} color={cream} shadow={false} />
            {[-0.8, -0.27, 0.27].map((z) => (
              <Box key={z} size={[0.04, 0.2, 0.04]} at={[1.12, 0, z]} color={cream} shadow={false} />
            ))}
            <Box size={[0.04, 0.04, 1.64]} at={[1.12, 0.18, 0]} color={cream} shadow={false} />
            {/* the crew's house, with the helicopter pad on its roof */}
            <Box size={[0.72, 0.78, 1.1]} at={[-0.74, 0, -0.18]} color={cream} />
            {[0.16, 0.48].map((y) => (
              <group key={y}>
                <Box size={[0.56, 0.14, 0.03]} at={[-0.74, y, 0.375]} color="#4f7f9f" shadow={false} />
                <Box size={[0.03, 0.14, 0.9]} at={[-0.375, y, -0.18]} color="#4f7f9f" shadow={false} />
              </group>
            ))}
            <Cyl r={0.68} h={0.08} at={[-0.78, 0.8, -0.14]} color="#4c9a5a" />
            <Cyl r={0.5} h={0.02} at={[-0.78, 0.88, -0.14]} color={cream} shadow={false} />
            <Cyl r={0.43} h={0.03} at={[-0.78, 0.88, -0.14]} color="#4c9a5a" shadow={false} />
            <group position={[-0.78, 0.9, -0.14]} rotation={[0, 0.38, 0]}>
              {[-0.13, 0.13].map((x) => (
                <Box key={x} size={[0.07, 0.025, 0.42]} at={[x, 0, 0]} color={cream} shadow={false} />
              ))}
              <Box size={[0.24, 0.025, 0.07]} color={cream} shadow={false} />
            </group>
            {/* the drilling mast */}
            <group position={[MAST.x, 0, MAST.z]}>
              {[0, 1, 2, 3].flatMap((k) => {
                const [f0, f1] = [k / 4, (k + 1) / 4];
                const [r0, r1] = [half(f0), half(f1)];
                const paint = k % 2 ? cream : '#d8463b';
                return LEGS.map(([sx, sz], i) => {
                  const [nx, nz] = LEGS[(i + 1) % 4];
                  return (
                    <group key={`${k}${i}`}>
                      <Rope from={[sx * r0, f0 * MAST.h, sz * r0]} to={[sx * r1, f1 * MAST.h, sz * r1]} r={0.045} color={paint} shadow />
                      <Rope from={[sx * r1, f1 * MAST.h, sz * r1]} to={[nx * r1, f1 * MAST.h, nz * r1]} r={0.028} color={paint} />
                    </group>
                  );
                });
              })}
              <Box size={[0.36, 0.12, 0.36]} at={[0, MAST.h, 0]} color={steel} />
              <Cyl r={0.03} h={MAST.h} color="#dfe4e6" low />
            </group>
            {/* the boom that holds the flame out over the water */}
            {[-0.1, 0.1].map((z) => (
              <Rope key={z} from={[1.0, 0.02, -0.62 + z]} to={[1.75, 0.95, -0.62 + z * 0.3]} r={0.035} color={steel} shadow />
            ))}
            <Rope from={[1.0, 0.5, -0.62]} to={[1.75, 0.95, -0.62]} r={0.035} color={steel} />
            <Cyl r={0.04} h={0.5} at={[1.0, 0, -0.62]} color={steel} low />
            <Cyl r={0.09} h={0.14} at={[1.75, 0.9, -0.62]} color="#39424a" low />
            {/* the crane's post, and drums on the deck */}
            <Cyl r={0.13} h={0.42} at={[0.82, 0, 0.45]} color={steel} />
            {[
              [-0.12, 0.6, '#3f6f8f'],
              [0.1, 0.62, '#d8463b'],
              [0.0, 0.42, '#3f6f8f'],
            ].map(([x, z, c]) => (
              <Cyl key={`${x}`} r={0.1} h={0.24} at={[x as number, 0, z as number]} color={c as string} low />
            ))}
          </group>
        </Static>
        <group ref={drill} position={[MAST.x, 1, MAST.z]}>
          {/* measured from the ground, so the deck is added here */}
          <group position={[0, DECK.y + 0.18, 0]}>
            <Static moving single>
              <Box size={[0.24, 0.24, 0.24]} color={yellow} />
            </Static>
          </group>
        </group>
        <group ref={crane} position={[0.82, DECK.y + 0.6, 0.45]}>
          <Static moving single>
            <Box size={[0.32, 0.28, 0.3]} color={yellow} />
            <Box size={[0.03, 0.14, 0.2]} at={[0.16, 0.1, 0]} color="#4f7f9f" />
            <Rope from={[0.1, 0.24, 0]} to={[1.0, 0.72, 0]} r={0.045} color={yellow} />
            <Rope from={[-0.08, 0.28, 0]} to={[-0.08, 0.6, 0]} r={0.03} color={yellow} />
            <Rope from={[-0.08, 0.6, 0]} to={[1.0, 0.72, 0]} r={0.014} color="#2c2c34" />
            <Rope from={[1.0, 0.72, 0]} to={[1.0, -0.3, 0]} r={0.014} color="#2c2c34" />
            <Box size={[0.24, 0.2, 0.24]} at={[1.0, -0.5, 0]} color="#b98a52" />
          </Static>
        </group>
        <group ref={flame} position={[1.75, DECK.y + 0.18 + 1.02, -0.62]}>
          <Static moving>
            <Cone r={0.17} h={0.55} color="#ff8a24" glow={0.9} />
            <Cone r={0.09} h={0.3} at={[0, 0, 0.1]} color="#ffd75a" glow={0.9} />
          </Static>
        </group>
      </group>
      <Many ref={ripples} args={[RIPPLE, mat('#a9dcec'), RIPPLES]} frustumCulled={false} rotation={[0, FACING - 0.38, 0]} />
      <group ref={boat}>
        {/* its nose points the way it sails */}
        <group ref={hull} position={[SAIL, POOL.water, 0]}>
          <group rotation={[0, -Math.PI / 2, 0]}>
            <Static moving single>
              <mesh geometry={HULL} material={mat('#d8463b')} />
              <Box size={[0.2, 0.2, 0.2]} at={[0.08, 0.14, 0]} color={cream} />
              <Box size={[0.03, 0.08, 0.16]} at={[0.18, 0.23, 0]} color="#4f7f9f" />
              <Box size={[0.24, 0.04, 0.24]} at={[0.08, 0.34, 0]} color={color} />
              {[-0.09, -0.24].map((x) => (
                <Cyl key={x} r={0.06} h={0.14} at={[x, 0.14, 0]} color="#3f6f8f" low />
              ))}
            </Static>
          </group>
        </group>
      </group>
    </group>
  );
}

/** The boat's hull, nose along +x. */
const HULL = (() => {
  const shape = new Shape();
  shape.moveTo(-0.34, -0.15);
  shape.lineTo(0.16, -0.15);
  shape.lineTo(0.42, 0);
  shape.lineTo(0.16, 0.15);
  shape.lineTo(-0.34, 0.15);
  return new ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.05, 0);
})();
