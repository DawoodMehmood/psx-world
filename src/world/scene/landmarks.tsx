import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Object3D, Shape, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { Ball, Blob, Box, Cyl, GEO, mat, Rope } from '../kit';
import { Many } from '../movers';
import { useMotion } from '../motion';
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

// ── oil and gas: a nodding pumpjack ──────────────────────────────────────────

const BARREL = { r: 1.15, h: 2.6, wall: 0.09 };
/** An open steel barrel, 1.15 in radius: up its outside, over the rim and down its inside. */
const BARREL_SHELL = new LatheGeometry(
  [
    [0, 0],
    [BARREL.r, 0],
    [BARREL.r, BARREL.h],
    [BARREL.r - BARREL.wall, BARREL.h],
    [BARREL.r - BARREL.wall, BARREL.h - 0.45],
  ].map(([r, y]) => new Vector2(r, y)),
  24,
);
/** The painted band between the hoops, with the same facets as the shell so that nothing shows through. */
const BARREL_BAND = new LatheGeometry([BARREL.h / 3, (BARREL.h * 2) / 3].map((y) => new Vector2(BARREL.r + 0.015, y)), 24);
const BARREL_RIM = new TorusGeometry(BARREL.r, 0.055, 6, 24).rotateX(Math.PI / 2);
/** The two swellings round it that a barrel rolls on. */
const BARREL_HOOP = new TorusGeometry(BARREL.r, 0.075, 6, 24).rotateX(Math.PI / 2);
const CRUDE = '#241c1a';
/** A barrel's steel: its shell, rim, hoops and painted band. `lid` closes it. */
function Barrel({ paint, band, lid = false }: { paint: string; band: string; lid?: boolean }) {
  const { r, h } = BARREL;
  return (
    <>
      <mesh geometry={BARREL_SHELL} material={mat(paint)} castShadow receiveShadow />
      {[0.03, h].map((y) => (
        <mesh key={y} geometry={BARREL_RIM} material={mat('#4b4f52')} position={[0, y, 0]} castShadow />
      ))}
      {[h / 3, (h * 2) / 3].map((y) => (
        <mesh key={y} geometry={BARREL_HOOP} material={mat(paint)} position={[0, y, 0]} castShadow receiveShadow />
      ))}
      <mesh geometry={BARREL_BAND} material={mat(band)} receiveShadow />
      {lid && (
        <>
          <Cyl r={r - 0.04} h={0.06} at={[0, h - 0.1, 0]} color={paint} />
          <Cyl r={0.15} h={0.07} at={[0.6, h - 0.05, 0.2]} color="#4b4f52" low />
        </>
      )}
    </>
  );
}

/** The pumpjack, seen from its side: where its beam rocks, how far the head and the tail reach, and the crank that drives it. */
const PUMP = { x: -0.1, y: 2.75, head: 1.5, tail: 1.25, crankX: -1.35, crankY: 1.0, throw: 0.36, arm: 1.75 };
/** The head: its front is an arc round the pivot, so the cable over it always hangs straight down into the well. */
const HORSE_HEAD = (() => {
  const shape = new Shape();
  shape.moveTo(1.0, 0.15);
  shape.lineTo(1.12, 0.6);
  for (let i = 0; i <= 10; i++) {
    const a = 0.46 - (i / 10) * 1.0;
    shape.lineTo(Math.cos(a) * PUMP.head, Math.sin(a) * PUMP.head);
  }
  shape.lineTo(1.0, -0.15);
  return new ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false }).translate(0, 0, -0.18);
})();
/** Where the pipe from the well lets the oil out, over the barrel. */
const TAP = { y: 1.2, z: 0.82, long: 0.6 };

/** Oil and gas: a giant nodding pumpjack. Its crank turns, its beam rocks, and each lift of the rod sends oil into a barrel. */
export function Pumpjack({ color }: { color: string }) {
  const motion = useMotion();
  const beam = useRef<Group>(null);
  const crank = useRef<Group>(null);
  const arms = useRef<Group>(null);
  const rod = useRef<Group>(null);
  const cable = useRef<Group>(null);
  const oil = useRef<Group>(null);
  useFrame(() => {
    const turn = motion.t * 1.3;
    // the crank pushes the arms, the arms push the tail
    const px = PUMP.crankX + Math.cos(turn) * PUMP.throw;
    const py = PUMP.crankY + Math.sin(turn) * PUMP.throw;
    const dx = PUMP.x - PUMP.tail - px;
    const dy = Math.sqrt(PUMP.arm ** 2 - dx * dx);
    const rock = Math.asin((PUMP.y - py - dy) / PUMP.tail);
    const lift = rock * PUMP.head;
    if (beam.current) beam.current.rotation.z = rock;
    if (crank.current) crank.current.rotation.z = turn;
    if (arms.current) {
      arms.current.position.set(px, py, 0);
      arms.current.rotation.z = -Math.atan2(dx, dy);
    }
    if (rod.current) rod.current.position.y = 1.86 + lift;
    if (cable.current) {
      cable.current.position.y = 1.86 + lift;
      cable.current.scale.y = PUMP.y - 1.86 - lift;
    }
    if (oil.current) {
      // it runs while the rod is on its way up, which is while the pin is on its way down
      const flow = smooth(0.05, 0.5, -Math.cos(turn));
      oil.current.visible = flow > 0.01;
      oil.current.scale.set(0.4 + flow * 0.6, 1, 0.4 + flow * 0.6);
    }
  });
  const steel = '#4b555d';
  const cream = '#f4efe2';
  const well = PUMP.x + PUMP.head;
  return (
    <group>
      <Static>
        <Cyl r={2.25} h={0.14} color="#b8a888" />
        <Cyl r={1.98} h={0.14} at={[0, 0.14, 0]} color="#dccfb2" />
      </Static>
      <group position={[0, 0.28, 0]} rotation={[0, FACING - 0.3, 0]}>
        <Static>
          {/* the frame it stands on, and the post that carries the beam */}
          {[-0.42, 0.42].map((z) => (
            <Box key={z} size={[2.7, 0.16, 0.18]} at={[-0.55, 0, z]} color={steel} />
          ))}
          {[-1.8, -0.55, 0.65].map((x) => (
            <Box key={x} size={[0.16, 0.13, 0.9]} at={[x, 0, 0]} color={steel} />
          ))}
          {[-1, 1].map((s) => (
            <group key={s}>
              <Rope from={[PUMP.x - 0.5, 0.14, s * 0.42]} to={[PUMP.x, PUMP.y - 0.12, s * 0.2]} r={0.075} color={cream} shadow />
              <Rope from={[PUMP.x + 0.6, 0.14, s * 0.42]} to={[PUMP.x, PUMP.y - 0.12, s * 0.2]} r={0.075} color={cream} shadow />
              <Rope from={[PUMP.x - 0.27, 1.25, s * 0.32]} to={[PUMP.x + 0.33, 1.25, s * 0.32]} r={0.045} color={cream} />
            </group>
          ))}
          <Cyl r={0.13} h={0.56} at={[PUMP.x, PUMP.y - 0.06, 0]} rot={[Math.PI / 2, 0, 0]} color={steel} center />
          {/* the gearbox that turns the cranks */}
          <Box size={[0.5, 0.5, 0.4]} at={[PUMP.crankX, 0.13, 0]} color={steel} />
          <Box size={[0.62, 0.56, 0.42]} at={[PUMP.crankX, 0.62, 0]} color="#5f6a73" rounded={0.08} />
          <Cyl r={0.1} h={0.76} at={[PUMP.crankX, PUMP.crankY, 0]} rot={[Math.PI / 2, 0, 0]} color="#39424a" low center />
          {/* the well, and its pipe to the barrel */}
          <Cyl r={0.3} h={0.1} at={[well, 0, 0]} color={steel} />
          <Cyl r={0.15} h={1.24} at={[well, 0.1, 0]} color="#59646d" />
          <Cyl r={0.22} h={0.1} at={[well, 0.55, 0]} color={steel} />
          <Cyl r={0.2} h={0.12} at={[well, 1.28, 0]} color={steel} />
          <Rope from={[well, TAP.y, 0]} to={[well, TAP.y, TAP.z]} r={0.075} color="#59646d" shadow />
          <Ball r={0.085} at={[well, TAP.y, TAP.z]} color="#59646d" />
          <Cyl r={0.085} h={0.16} at={[well, TAP.y - 0.16, TAP.z]} color="#59646d" />
          <group position={[well, 0, TAP.z]} scale={0.31}>
            <Barrel paint="#3f6f8f" band={cream} />
            <Cyl r={BARREL.r - BARREL.wall} h={0.04} at={[0, BARREL.h - 0.42, 0]} color={CRUDE} shadow={false} />
          </group>
        </Static>
        <group ref={beam} position={[PUMP.x, PUMP.y, 0]}>
          <Static moving>
            <Box size={[2.45, 0.3, 0.26]} at={[-0.13, -0.05, 0]} color={color} />
            <mesh geometry={HORSE_HEAD} material={mat(color)} castShadow receiveShadow />
            <Box size={[0.16, 0.31, 0.27]} at={[0.72, -0.055, 0]} color={cream} shadow={false} />
            <Cyl r={0.08} h={1.0} at={[-PUMP.tail, 0, 0]} rot={[Math.PI / 2, 0, 0]} color="#39424a" low center />
          </Static>
        </group>
        <group ref={arms}>
          <Static moving>
            {[-0.46, 0.46].map((z) => (
              <group key={z}>
                <Box size={[0.09, PUMP.arm, 0.07]} at={[0, 0, z]} color={cream} />
                <Cyl r={0.09} h={0.12} at={[0, 0, z]} rot={[Math.PI / 2, 0, 0]} color="#39424a" low center />
              </group>
            ))}
          </Static>
        </group>
        <group ref={crank} position={[PUMP.crankX, PUMP.crankY, 0]}>
          <Static moving>
            {[-0.34, 0.34].map((z) => (
              <group key={z}>
                <Box size={[0.8, 0.18, 0.09]} at={[0.24, -0.09, z]} color="#39424a" />
                {/* the heavy weights that balance the rod */}
                <Box size={[0.36, 0.62, 0.14]} at={[0.5, -0.31, z]} color={color} rounded={0.06} />
              </group>
            ))}
          </Static>
        </group>
        <group ref={cable} position={[well, 1.86, 0]}>
          <Static moving>
            {[-0.09, 0.09].map((z) => (
              <Cyl key={z} r={0.025} h={1} at={[0.01, 0, z]} color="#2c2c34" low shadow={false} />
            ))}
          </Static>
        </group>
        <group ref={rod} position={[well, 1.86, 0]}>
          <Static moving>
            <Box size={[0.16, 0.1, 0.36]} at={[0, -0.05, 0]} color="#f2b632" />
            <Cyl r={0.04} h={1.1} at={[0, -1.1, 0]} color="#dfe4e6" low />
          </Static>
        </group>
        <group ref={oil} position={[well, TAP.y - 0.14 - TAP.long + 0.14, TAP.z]}>
          <Static moving>
            <Cyl r={0.055} h={TAP.long - 0.14} color={CRUDE} low shadow={false} />
          </Static>
        </group>
      </group>
    </group>
  );
}
