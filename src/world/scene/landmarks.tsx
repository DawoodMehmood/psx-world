import { PLINTH, STONE } from './parkPlan';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, Float32BufferAttribute, LatheGeometry, Object3D, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { wobble } from '../calm';
import { Ball, Box, Cyl, GEO, mat, Rope } from '../kit';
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
/** How steeply the concrete lies: the turning drum drags it up on its left side, and it slumps back a little, over and over. */
const steepness = (turn: number) => 0.24 + wobble(Math.sin(turn * 1.9) * 0.07);
/** Where the surface is at `s` along the axis and `u` across: how far to the drum's low side. */
const levelAt = (s: number, u: number, steep: number) => (s * Math.cos(LEAN) - LEVEL + steep * u) / Math.sin(LEAN);
/** The top of the concrete, cut into `along` by `across` patches, in the drum's own directions; `flow` moves it. */
const WET = { along: 18, across: 22 };
const CONCRETE = (() => {
  const row = WET.across + 1;
  const faces: number[] = [];
  for (let i = 0; i < WET.along; i++) {
    for (let k = 0; k < WET.across; k++) {
      const a = i * row + k;
      faces.push(a, a + row, a + row + 1, a, a + row + 1, a + 1);
    }
  }
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array((WET.along + 1) * row * 3), 3));
  geo.setIndex(faces);
  return geo;
})();
/** Lays the concrete against the drum's wall all round, and rolls thick folds down it from the high side. */
function flow(turn: number) {
  const steep = steepness(turn);
  const [cos, sin] = [Math.cos(LEAN), Math.sin(LEAN)];
  // across the drum at `s`, the surface meets the wall at two places
  const edges = (s: number) => {
    const c = levelAt(s, 0, steep);
    const k = steep / sin;
    const r = insideRadius(s);
    const root = c * c * k * k - (1 + k * k) * (c * c - r * r);
    return root < 0 ? null : [(-c * k - Math.sqrt(root)) / (1 + k * k), (-c * k + Math.sqrt(root)) / (1 + k * k)];
  };
  let [from, to] = [0, 0];
  while (from > -0.94 && edges(from - 0.02)) from -= 0.02;
  while (to < 0.98 && edges(to + 0.02)) to += 0.02;
  const pos = CONCRETE.attributes.position;
  let n = 0;
  for (let i = 0; i <= WET.along; i++) {
    const s = from + ((to - from) * i) / WET.along;
    const [left, right] = edges(s)!;
    for (let k = 0; k <= WET.across; k++) {
      const f = k / WET.across;
      const u = left + (right - left) * f;
      // nothing at the wall, so no gap opens there
      const inside = Math.min(1, Math.sin(Math.PI * f) * 2.2) * Math.min(1, Math.sin((Math.PI * i) / WET.along) * 2.2);
      const fold = 0.5 + 0.5 * Math.sin(u * 7.5 + s * 2.4 + Math.sin(s * 5) * 0.7 - turn * 2.6);
      const h = inside * (0.24 * fold * fold - 0.07);
      pos.setXYZ(n++, u, s + h * cos, levelAt(s, u, steep) - h * sin);
    }
  }
  pos.needsUpdate = true;
}
flow(0);

/** A heap of loose sand: one soft mound, a little uneven all round, that runs out flat onto the ground. */
const SAND = (() => {
  const [rings, sides] = [7, 28];
  const at = (ring: number, k: number) => {
    const a = (k / sides) * Math.PI * 2;
    const q = ring / rings;
    const reach = q * (1 + 0.09 * Math.sin(2 * a + 0.6) + 0.05 * Math.sin(5 * a));
    return [Math.cos(a) * reach * 0.6, 0.4 * (0.5 + 0.5 * Math.cos(Math.PI * q)) * (1 + 0.1 * q * Math.sin(3 * a)), Math.sin(a) * reach * 0.46];
  };
  const pos: number[] = [];
  for (let r = 0; r < rings; r++) {
    for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [at(r, k), at(r, k + 1), at(r + 1, k + 1), at(r + 1, k)];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
})();

const TEETH = 22;
const DRIPS = 5;

/** Cement: the tilting concrete mixer of every building site, as tall as a house. Its drum turns, dragging the wet concrete up one side; it folds over, and drips fall back into it. */
export function ConcreteMixer({ color }: { color: string }) {
  const motion = useMotion();
  const drum = useRef<Group>(null);
  const drips = useRef<InstancedMesh>(null);
  useFrame(() => {
    const turn = motion.t * 0.9;
    if (drum.current) drum.current.rotation.y = -turn; // up on the left, the side of the inside you can see
    flow(turn);
    const m = drips.current;
    if (!m) return;
    // drips let go of the wall at the top and fall into the concrete, where the mouth shows it
    const steep = steepness(turn);
    for (let i = 0; i < DRIPS; i++) {
      const p = (turn / 1.7 + i / DRIPS + (i % 2) * 0.07) % 1;
      const s = 0.06 + ((i * 3) % DRIPS) * 0.07;
      const r = insideRadius(s) - 0.05;
      const a = 2.25 + (i % 3) * 0.12;
      const fall = Math.min(1, p / 0.45);
      const u = -Math.sin(a) * r + fall * 0.12;
      const top = Math.cos(a) * r;
      dummy.position.set(u, s, top + (levelAt(s, u, steep) - top) * fall * fall);
      dummy.rotation.set(LEAN, 0, 0);
      // drawn out as it falls, gone into the rest once it lands
      const size = (0.05 + (i % 3) * 0.012) * smooth(0, 0.08, p) * (1 - smooth(0.42, 0.5, p)) + 0.001;
      dummy.scale.set(size, size * (1 + fall), size);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const steel = '#4f5a63';
  const paint = '#ee8a2a';
  return (
    <group>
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
          <mesh geometry={CONCRETE} material={mat('#969894')} frustumCulled={false} receiveShadow />
          <Many ref={drips} args={[GEO.ball, mat('#969894'), DRIPS]} frustumCulled={false} />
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
          <mesh geometry={SAND} material={mat('#b48d62')} position={[-0.53, 0.28, 1.38]} castShadow receiveShadow />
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
    <group position={[0, PLINTH.top - 0.1, 0]}>
      <Static>
        <Cyl round r={FIELD.outer} h={0.16} color="#8a6238" />
        <Cyl round r={FIELD.inner} h={0.2} color={STONE.top} />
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
