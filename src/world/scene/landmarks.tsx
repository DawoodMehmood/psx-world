import { PLINTH, STONE } from './parkPlan';
import { usePrint } from './usePrint';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, IcosahedronGeometry, LatheGeometry, Object3D, Shape, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { Box, Cyl, GEO, mat, Rope } from '../kit';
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

/** A shovel's blade: square shoulders at the top, coming to a rounded point at the bottom. */
const SHOVEL_BLADE = (() => {
  const [half, top] = [0.17, 0.24];
  const outline = new Shape()
    .moveTo(-half, top - 0.04)
    .lineTo(-half + 0.04, top)
    .lineTo(half - 0.04, top)
    .lineTo(half, top - 0.04)
    .lineTo(half, -0.08)
    .quadraticCurveTo(half * 0.9, -0.24, 0, -0.3)
    .quadraticCurveTo(-half * 0.9, -0.24, -half, -0.08);
  return new ExtrudeGeometry(outline, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015);
})();

const TEETH = 22;

/** Cement: the tilting concrete mixer of every building site, as tall as a house. Its drum turns round the wet concrete, which lies still and level in it. */
export function ConcreteMixer({ color }: { color: string }) {
  const motion = useMotion();
  const drum = useRef<Group>(null);
  useFrame(() => {
    const turn = motion.t * 0.9;
    if (drum.current) drum.current.rotation.y = -turn; // up on the left, the side of the inside you can see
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
          {/* sunk so that only the top of the blade shows */}
          <group position={[-0.38, 0.41, 1.46]} rotation={[0.1, 0, -0.42]}>
            <mesh geometry={SHOVEL_BLADE} material={mat('#8e9aa2')} castShadow receiveShadow />
            {/* the neck: a straight sleeve hardly wider than the handle in it */}
            <Cyl r={0.039} h={0.15} at={[0, 0.16, 0]} color="#8e9aa2" />
            <Cyl r={0.035} h={0.7} at={[0, 0.2, 0]} color="#a37444" />
            <Box size={[0.26, 0.06, 0.07]} at={[0, 0.88, 0]} color="#a37444" />
          </group>
        </group>
      </Static>
    </group>
  );
}

const HAND_WHEEL = new TorusGeometry(0.48, 0.05, 6, 18);

// ── fertilizer: a sack in a field that grows back ────────────────────────────

/** A shape through slices from the ground up: [height, width, depth]. */
type Slices = [number, number, number][];
/** Fat below and sagging a little over its foot, drawn in at the neck. */
const SACK_SLICES: Slices = [
  [0, 1.5, 0.98],
  [0.07, 1.76, 1.2],
  [0.3, 1.9, 1.34],
  [0.8, 1.9, 1.34],
  [1.3, 1.78, 1.24],
  [1.75, 1.58, 1.08],
  [2.05, 1.48, 1.0],
  [2.25, 1.48, 1.0],
];
/** The top rolled down over itself, like a cuff. */
const CUFF_SLICES: Slices = [
  [2.1, 1.44, 0.96],
  [2.0, 1.6, 1.12],
  [2.05, 1.76, 1.28],
  [2.2, 1.82, 1.34],
  [2.35, 1.76, 1.28],
  [2.41, 1.62, 1.14],
  [2.34, 1.46, 0.98],
];
/** The width and depth at a height, on a smooth line through the slices. */
const sizeAt = (y: number) => {
  const k = Math.max(1, SACK_SLICES.findIndex(([top]) => top >= y));
  const [[y0, w0, d0], [y1, w1, d1]] = [SACK_SLICES[k - 1], SACK_SLICES[k]];
  const f = smooth(0, 1, (y - y0) / (y1 - y0)) * 0.4 + ((y - y0) / (y1 - y0)) * 0.6;
  return [w0 + (w1 - w0) * f, d0 + (d1 - d0) * f];
};
/** A place on soft-cornered cloth, `a` round from its right side, `out` in front of it. The cloth gathers in folds towards the neck and sags in a few wide ones below. */
function onCloth(y: number, w: number, d: number, a: number, out = 0): number[] {
  const [c, z] = [Math.cos(a), Math.sin(a)];
  const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6;
  const gathered = smooth(1.2, 1.95, y) * 0.035 * Math.sin(a * 11 + Math.sin(a * 3) * 1.4);
  const sagging = smooth(0.05, 0.4, y) * (1 - smooth(1.1, 1.7, y)) * 0.022 * Math.sin(a * 4 + y * 3.2 + 0.8);
  const swell = 1 + gathered + sagging;
  return [soft(c) * (w / 2) * swell + c * out, y, soft(z) * (d / 2) * swell + z * out];
}
const AROUND = 72;
function cloth(slices: Slices, out = 0) {
  const pos: number[] = [];
  for (let k = 1; k < slices.length; k++)
    for (let i = 0; i < AROUND; i++) {
      const at = ([y, w, d]: Slices[number], n: number) => onCloth(y, w, d, (n / AROUND) * Math.PI * 2, out);
      const [a, b, c, d] = [at(slices[k - 1], i), at(slices[k - 1], i + 1), at(slices[k], i + 1), at(slices[k], i)];
      pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}
/** The sack's own slices from one height to another, close together. */
const part = (low: number, high: number, n: number): Slices =>
  Array.from({ length: n + 1 }, (_, i) => {
    const y = i === n ? high : low + ((high - low) * i) / n;
    const [w, d] = sizeAt(y);
    return [y, w, d];
  });
const SACK = cloth([...part(0, 0.07, 2), ...part(0.12, 2.25, 24)]);
const SACK_MOUTH = cloth(CUFF_SLICES);
/** Printed round it: a wide band for its name, a thin line under that, and a band at its foot. */
const BAND = { low: 1.3, high: 1.8 };
const SACK_BANDS = [cloth(part(BAND.low, BAND.high, 8), 0.016), cloth(part(1.19, 1.25, 1), 0.016), cloth(part(0.13, 0.25, 2), 0.016)];
/** The part of its front that the lettering is on, lying on the cloth. `LABEL.w` is measured along the cloth. */
const LABEL = { low: 0.3, high: 1.8, w: 1.5 };
const SACK_LABEL = (() => {
  const [cols, rows] = [28, 20];
  const [pos, uv]: number[][] = [[], []];
  const grid = part(LABEL.low, LABEL.high, rows).map(([y, w, d]) => {
    const line = Array.from({ length: cols + 1 }, (_, i) => onCloth(y, w, d, Math.PI * (0.76 - (0.52 * i) / cols), 0.03));
    const along = [0];
    for (let i = 1; i <= cols; i++) along.push(along[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2]));
    return line.map((p, i) => ({ p, uv: [0.5 + (along[i] - along[cols] / 2) / LABEL.w, (y - LABEL.low) / (LABEL.high - LABEL.low)] }));
  });
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < cols; i++) {
      const [a, b, c, d] = [grid[r][i], grid[r][i + 1], grid[r + 1][i + 1], grid[r + 1][i]];
      for (const q of [a, b, c, a, c, d]) {
        pos.push(...q.p);
        uv.push(...q.uv);
      }
    }
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3)).setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
})();
/** The lettering: what is in it, a green shoot, and how much. No maker's name. */
function drawLabel(c: HTMLCanvasElement) {
  const g = c.getContext('2d')!;
  const u = c.width / LABEL.w;
  const Y = (y: number) => (LABEL.high - y) * u;
  const middle = c.width / 2;
  g.clearRect(0, 0, c.width, c.height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const word = (text: string, y: number, size: number, ink: string) => {
    g.font = `700 ${size * u}px Fredoka, system-ui, sans-serif`;
    g.fillStyle = ink;
    g.fillText(text, middle, Y(y));
  };
  word('UREA', (BAND.low + BAND.high) / 2 - 0.02, 0.44, '#ffffff');
  word('50 KG', 0.41, 0.24, '#3f7a1e');
  // a stem with two leaves
  g.strokeStyle = g.fillStyle = '#5b962c';
  g.lineWidth = 0.05 * u;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(middle, Y(0.6));
  g.quadraticCurveTo(middle + 0.02 * u, Y(0.75), middle, Y(0.88));
  g.stroke();
  for (const [side, y, long] of [[-1, 0.8, 0.33], [1, 0.86, 0.4]]) {
    g.beginPath();
    g.moveTo(middle, Y(y));
    g.quadraticCurveTo(middle + side * long * 0.25 * u, Y(y + 0.27), middle + side * long * u, Y(y + 0.24));
    g.quadraticCurveTo(middle + side * long * 0.85 * u, Y(y - 0.03), middle, Y(y));
    g.fill();
  }
}
/** The grains heaped in its mouth: a mound with its corners, so that it fills the mouth to the edge, and single ones lying on it. */
const MOUND = { y: 2.24, w: 1.5, d: 1.02, h: 0.46 };
const moundTop = (q: number) => MOUND.y + Math.sqrt(Math.max(0, 1 - q * q)) * MOUND.h;
const SACK_FILL = cloth([1, 0.97, 0.9, 0.78, 0.6, 0.35, 0.001].map((q) => [moundTop(q), MOUND.w * q, MOUND.d * q]));
const GRAIN = new IcosahedronGeometry(1, 1);
const HEAP = Array.from({ length: 96 }, (_, i) => {
  const q = Math.sqrt((i + 0.5) / 96) * 0.95;
  const [x, y, z] = onCloth(moundTop(q), MOUND.w * q, MOUND.d * q, i * 2.4);
  return [x, y, z, 0.05 + ((i * 7) % 5) * 0.005];
});

/** Turned a little aside, so that its depth shows as well as its front. */
const SACK_TURN = FACING - 0.2;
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
  const sack = '#f7f5ec';
  const label = usePrint(drawLabel, 1024, 1024);
  return (
    <group position={[0, PLINTH.top - 0.1, 0]}>
      <Static>
        <Cyl round r={FIELD.outer} h={0.16} color="#8a6238" />
        <Cyl round r={FIELD.inner} h={0.2} color={STONE.top} />
        <group position={[0, 0.2, 0]} rotation={[0, SACK_TURN, 0]}>
          {/* the sack: fuller at the bottom, its mouth rolled down over a heap of white grains */}
          <mesh geometry={SACK} material={mat(sack)} castShadow receiveShadow />
          <mesh geometry={SACK_MOUTH} material={mat('#e9e4d4')} castShadow receiveShadow />
          {SACK_BANDS.map((band, i) => (
            <mesh key={i} geometry={band} material={mat(i === 1 ? '#f0bd3c' : color)} receiveShadow />
          ))}
          <mesh geometry={SACK_FILL} material={mat('#f3f3ee')} receiveShadow />
          {HEAP.map(([x, y, z, r], i) => (
            <mesh key={i} geometry={GRAIN} material={mat(i % 3 ? '#ffffff' : '#e6ecee')} position={[x, y, z]} scale={r} />
          ))}
        </group>
      </Static>
      <mesh geometry={SACK_LABEL} position={[0, 0.2, 0]} rotation={[0, SACK_TURN, 0]} receiveShadow>
        <meshStandardMaterial map={label} transparent roughness={0.85} />
      </mesh>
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
