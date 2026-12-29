import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, Float32BufferAttribute, LatheGeometry, Object3D, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { createRng } from '../../engine/rng';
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
const LEAN = 1.0;
/** How high the concrete stands, from the drum's middle: just under the lowest point of its mouth. */
const LEVEL = -0.08;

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
  const cut = (i: number) => {
    const s = -1 + WALL + ((2 - WALL) * i) / steps;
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
      const a = 0.7 + up * 1.5;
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
      <group position={[0, 0.28, 0]} rotation={[0, FACING - 0.5, 0]}>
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
          <group position={[1.52, 1.72, 0]} rotation={[0, Math.PI / 2, 0]}>
            <mesh geometry={HAND_WHEEL} material={mat(color)} castShadow />
            {[0, 1, 2].map((i) => (
              <Box key={i} size={[0.96, 0.06, 0.06]} at={[0, -0.03, 0]} rot={[0, 0, (i * Math.PI) / 3]} color={color} shadow={false} />
            ))}
          </group>
          {/* the cradle: arms from the posts round to the bearing under the drum */}
          <group position={[0, 1.72, 0]} rotation={[LEAN, 0, 0]}>
            {[-1.25, 1.25].map((x) => (
              <Box key={x} size={[0.09, 1.24, 0.2]} at={[x, -1.2, 0]} color="#39424a" />
            ))}
            <Box size={[2.59, 0.12, 0.24]} at={[0, -1.22, 0]} color="#39424a" />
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
            [-1.14, 0.28, 1.12, 0.25],
            [-1.1, 0.56, 1.08, -0.1],
          ].map(([x, y, z, turn]) => (
            <group key={y} position={[x, y, z]} rotation={[0, turn, 0]}>
              <Box size={[0.92, 0.27, 0.56]} color="#cdb58c" rounded={0.1} />
              <Box size={[0.36, 0.28, 0.57]} at={[0, -0.002, 0]} color={color} rounded={0.1} shadow={false} />
            </group>
          ))}
          <Blob size={[0.56, 0.34, 0.46]} at={[0.06, 0.32, 1.44]} color="#d9b56c" />
          <Blob size={[0.36, 0.22, 0.32]} at={[-0.32, 0.3, 1.56]} rot={[0, 0.8, 0]} color="#cfa95f" />
          <Rope from={[0.2, 0.5, 1.44]} to={[0.42, 1.36, 1.6]} r={0.035} color="#a37444" shadow />
          <Box size={[0.24, 0.05, 0.06]} at={[0.42, 1.34, 1.6]} color="#a37444" />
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
      const h = (0.07 + smooth(0.17, 0.72, age) * 1.18) * size;
      const sway = Math.sin(motion.t * 1.6 + i) * 0.03 * h;
      dummy.position.set(Math.cos(angle) * r, 0.16, Math.sin(angle) * r);
      dummy.rotation.set(sway, i * 1.9, sway);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      a.setMatrixAt(i, dummy.matrix);
      const ripe = smooth(0.62, 0.86, age);
      a.setColorAt(i, tint.lerpColors(GREEN, RIPE, ripe * 0.7));
      dummy.translateY(h);
      dummy.scale.setScalar(Math.max(0.001, smooth(0.45, 0.75, age) * size));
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

// ── oil and gas: a slice of the ground, drilled ──────────────────────────────

/** The slice: how wide, how deep from front to back, and the slot cut in its front that shows the drill. */
const SLICE = { w: 3.5, d: 1.1, top: 2.5, slot: 0.24, back: -0.16 };
/** The rock is bent up in the middle, which is what traps the oil. */
const bend = (x: number) => Math.cos((Math.PI * x) / SLICE.w) ** 2;
type Line = (x: number) => number;
const LINES: Line[] = [() => 0, (x) => 0.32 + 0.34 * bend(x), (x) => 0.86 + 0.62 * bend(x), (x) => 1.2 + 0.56 * bend(x), (x) => 1.68 + 0.34 * bend(x), (x) => 2.18 + 0.12 * bend(x), () => SLICE.top];
/** From the bottom up. The third line is the top of the rock that holds the oil, under a dark one that nothing gets through. */
const ROCKS = ['#77706b', '#d9b98a', '#5c4c45', '#b9694a', '#d99a55', '#ecd29a'];
const OIL_LEVEL = 1.2;
const OIL_BOTTOM = 0.92;

/** A layer between two lines, from x1 to x2 and z1 to z2: its front, back, ends and top. */
function layer(low: Line, high: Line, x1: number, x2: number, z1: number, z2: number) {
  const pos: number[] = [];
  const quad = (...p: [number, number, number][]) => pos.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
  const steps = Math.max(2, Math.round((x2 - x1) * 5));
  for (let i = 0; i < steps; i++) {
    const a = x1 + ((x2 - x1) * i) / steps;
    const b = x1 + ((x2 - x1) * (i + 1)) / steps;
    const [la, lb] = [low(a), low(b)];
    const [ha, hb] = [Math.max(la, high(a)), Math.max(lb, high(b))];
    quad([a, la, z2], [b, lb, z2], [b, hb, z2], [a, ha, z2]);
    quad([b, lb, z1], [a, la, z1], [a, ha, z1], [b, hb, z1]);
    quad([a, ha, z2], [b, hb, z2], [b, hb, z1], [a, ha, z1]);
  }
  quad([x1, low(x1), z1], [x1, low(x1), z2], [x1, high(x1), z2], [x1, high(x1), z1]);
  quad([x2, low(x2), z2], [x2, low(x2), z1], [x2, high(x2), z1], [x2, high(x2), z2]);
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
/** A layer right across the slice: whole behind, and in two halves in front with the slot between them. `out` makes it stand out a little. */
function across(low: Line, high: Line, out = 0) {
  const { w, d, slot, back } = SLICE;
  return mergeBufferGeometries([
    layer(low, high, -w / 2, w / 2, -d / 2, back + out),
    layer(low, high, -w / 2, -slot + out, back, d / 2 + out),
    layer(low, high, slot - out, w / 2, back, d / 2 + out),
  ])!;
}
const under = (y: number): Line => (x) => Math.min(y, LINES[2](x));
/** The slot ends in the oil, so the rock below that is in one piece. */
const solid = (low: Line, high: Line) => layer(low, high, -SLICE.w / 2, SLICE.w / 2, -SLICE.d / 2, SLICE.d / 2);
const LAYERS = [solid(LINES[0], LINES[1]), mergeBufferGeometries([solid(LINES[1], under(OIL_BOTTOM)), across(under(OIL_BOTTOM), LINES[2])])!, ...ROCKS.slice(2).map((_, i) => across(LINES[i + 2], LINES[i + 3]))];
const OIL = across(under(OIL_BOTTOM), under(OIL_LEVEL), 0.02);
const GAS = across(under(OIL_LEVEL), LINES[2], 0.02);

/** The drill: how long its pipe is, and how high its lower end is before drilling and in the oil. */
const DRILL = { long: 1.95, up: 2.2, down: 0.98 };
const MAST = 1.95;
const GUSH = 44;
/** One well, as shares of the time it takes: drilling down, oil coming up, gushing until, sinking back, and the pipe pulled up. */
const WELL = { pace: 0.075, struck: 0.46, up: 0.52, until: 0.82, sunk: 0.88 };

/** Oil and gas: a slice of the ground on a stand, with the oil lying in its bent layers. A rig drills down to it, the oil shoots out of the top, and it starts again. */
export function DrilledGround({ color }: { color: string }) {
  const motion = useMotion();
  const pipe = useRef<Group>(null);
  const turning = useRef<Group>(null);
  const column = useRef<Group>(null);
  const jet = useRef<Group>(null);
  const gush = useRef<InstancedMesh>(null);
  const paths = useMemo(() => {
    const rng = createRng(11);
    return Array.from({ length: GUSH }, () => ({ x: (rng() - 0.5) * 2.7, z: (rng() - 0.5) * 0.9, size: 0.055 + rng() * 0.06 }));
  }, []);
  useFrame(() => {
    const p = (motion.t * WELL.pace) % 1;
    const depth = p < WELL.struck ? smooth(0.02, WELL.struck, p) : 1 - smooth(WELL.sunk, 1, p);
    if (pipe.current) pipe.current.position.y = DRILL.up + (DRILL.down - DRILL.up) * depth;
    if (turning.current && p < WELL.struck) turning.current.rotation.y = motion.t * 5;
    const risen = p < WELL.until ? smooth(WELL.struck, WELL.up, p) : 1 - smooth(WELL.until, WELL.sunk, p);
    if (column.current) {
      column.current.visible = risen > 0.01;
      column.current.scale.y = Math.max(0.01, risen);
    }
    // the jet out of the top, once the oil has come all the way up
    if (jet.current) {
      const high = Math.max(0, risen - 0.8) * 5;
      jet.current.visible = high > 0.01;
      jet.current.scale.y = Math.max(0.01, high * (1 + wobble(Math.sin(motion.t * 9)) * 0.08));
    }
    const m = gush.current;
    if (!m) return;
    const from = SLICE.top + 0.1 + MAST;
    let n = 0;
    paths.forEach(({ x, z, size }, i) => {
      // each drop's own share of its flight; only those that set off while the well was gushing are drawn
      const q = (motion.t * 0.75 + i / GUSH) % 1;
      const left = p - (q * WELL.pace) / 0.75;
      if (left < WELL.up || left > WELL.until) return;
      dummy.position.set(x * q * 1.15, from + q * 2.6 - q * q * (2.6 + MAST), z * q);
      // drawn out along its way, like a drop
      dummy.rotation.set(0, 0, Math.atan2(-x * 1.15, 2.6 - 2 * q * (2.6 + MAST)));
      const s = size * smooth(0, 0.08, q) * (1 - smooth(0.93, 1, q)) + 0.001;
      dummy.scale.set(s, s * 1.5, s);
      dummy.updateMatrix();
      m.setMatrixAt(n++, dummy.matrix);
    });
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  });
  const legs: [number, number][] = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  /** Half the mast's width at a height. */
  const half = (y: number) => 0.42 - 0.29 * (y / MAST);
  return (
    <group>
      <Static>
        <Cyl r={2.25} h={0.14} color="#b8a888" />
        <Cyl r={1.98} h={0.14} at={[0, 0.14, 0]} color="#dccfb2" />
      </Static>
      <group position={[0, 0.28, 0]} rotation={[0, FACING, 0]}>
        <Static>
          {LAYERS.map((geo, i) => (
            <mesh key={i} geometry={geo} material={mat(ROCKS[i])} castShadow receiveShadow />
          ))}
          <mesh geometry={OIL} material={mat('#231c1a')} />
          <mesh geometry={GAS} material={mat('#f6e58c')} />
          {/* the pool the slot ends in */}
          <Box size={[SLICE.slot * 2, 0.03, SLICE.d / 2 - SLICE.back + 0.02]} at={[0, OIL_BOTTOM - 0.01, (SLICE.d / 2 + SLICE.back + 0.02) / 2]} color="#231c1a" shadow={false} />
          {/* a frame round the foot of it, in the sector's color */}
          <Box size={[SLICE.w + 0.16, 0.16, SLICE.d + 0.16]} color={color} />
          {/* the rig: a floor over the slot, four legs with cross-bars, and a crown */}
          <group position={[0, SLICE.top, 0]}>
            <Box size={[1.02, 0.1, 1.02]} color="#5f584f" />
            {legs.map(([x, z]) => (
              <Rope key={`${x}${z}`} from={[x * half(0), 0.1, z * half(0)]} to={[x * half(MAST), 0.1 + MAST, z * half(MAST)]} color="#d8463b" r={0.045} shadow />
            ))}
            {[0.55, 1.05, 1.5].map((y) => {
              const r = half(y);
              return legs.map(([x, z], i) => {
                const [x2, z2] = legs[(i + 1) % 4];
                return <Rope key={`${y}${i}`} from={[x * r, 0.1 + y, z * r]} to={[x2 * r, 0.1 + y, z2 * r]} color="#f4f1ea" r={0.028} />;
              });
            })}
            {[-1, 1].map((s) => (
              <Rope key={s} from={[s * half(0), 0.1, half(0)]} to={[-s * half(0.55), 0.65, half(0.55)]} color="#f4f1ea" r={0.022} />
            ))}
            <Box size={[0.36, 0.1, 0.36]} at={[0, 0.06 + MAST, 0]} color="#5f584f" />
            {/* a hut, and pipes laid ready */}
            <Box size={[0.52, 0.34, 0.5]} at={[-1.2, 0, 0]} color="#f4f1ea" />
            <Box size={[0.6, 0.07, 0.58]} at={[-1.2, 0.34, 0]} color={color} />
            {[-0.18, -0.06, 0.06, 0.18].map((z) => (
              <Cyl key={z} r={0.055} h={0.85} at={[1.18, 0.055, z]} rot={[0, 0, Math.PI / 2]} color="#8f979c" low center />
            ))}
          </group>
        </Static>
        <group ref={column} position={[0, OIL_BOTTOM + 0.1, 0]}>
          <Static moving>
            <Cyl r={0.15} h={SLICE.top - OIL_BOTTOM - 0.1} color="#231c1a" shadow={false} />
          </Static>
        </group>
        <group ref={jet} position={[0, SLICE.top + 0.1 + MAST, 0]}>
          <Static moving>
            <Cone r={0.13} h={0.75} color="#231c1a" />
          </Static>
        </group>
        <group ref={pipe} position={[0, DRILL.up, 0]}>
          <Static moving>
            <Box size={[0.26, 0.2, 0.24]} at={[0, DRILL.long - 0.05, 0]} color="#f2b632" />
          </Static>
          <group ref={turning}>
            <Static moving>
              {/* square, with collars, so you can see it turn */}
              <Box size={[0.1, DRILL.long - 0.14, 0.1]} at={[0, 0.14, 0]} color="#dfe4e6" />
              {[0.5, 0.98, 1.46].map((y) => (
                <Box key={y} size={[0.16, 0.09, 0.16]} at={[0, y, 0]} color="#7b868d" shadow={false} />
              ))}
              {/* the bit, point down */}
              <mesh geometry={GEO.cone} material={mat('#f2b632')} position={[0, 0.08, 0]} rotation={[Math.PI, 0, 0]} scale={[0.15, 0.22, 0.15]} />
              {[0, 1, 2].map((i) => (
                <Box key={i} size={[0.05, 0.1, 0.3]} at={[0, 0.13, 0]} rot={[0, (i * Math.PI) / 3, 0]} color="#c98e1f" shadow={false} />
              ))}
            </Static>
          </group>
        </group>
        <Many ref={gush} args={[GEO.ball, mat('#231c1a'), GUSH]} count={0} frustumCulled={false} />
      </group>
    </group>
  );
}
