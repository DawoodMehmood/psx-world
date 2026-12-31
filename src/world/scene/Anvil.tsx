import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { LatheGeometry, Object3D, Vector2, type Group, type InstancedMesh } from 'three';
import { Box, Cyl, GEO, mat } from '../kit';
import { useMotion } from '../motion';
import { Many } from '../movers';
import { Static } from '../Static';
import { PLINTH } from './parkPlan';
import { BARK, FURROW, shape, some, WOOD } from './wood';

const STRUCK = 14;
/** One blow of the hammer, as shares of it: up slowly, a moment at the top, down fast, a rest on the anvil. */
const BLOW = { up: 0.5, held: 0.6, down: 0.68 };

/** The anvil's body, from the foot up as slices: height, left end, right end, half its depth. Wide feet curving into a narrow waist, a heel reaching out to the right and a flat left end for the horn. */
const ANVIL_SLICES = [
  [0, -0.98, 0.98, 0.64],
  [0.14, -0.98, 0.98, 0.64],
  [0.19, -0.94, 0.94, 0.61],
  [0.24, -0.8, 0.8, 0.53],
  [0.32, -0.65, 0.65, 0.44],
  [0.42, -0.54, 0.53, 0.37],
  [0.54, -0.49, 0.47, 0.33],
  [0.65, -0.52, 0.49, 0.34],
  [0.75, -0.62, 0.58, 0.38],
  [0.84, -0.76, 0.76, 0.43],
  [0.92, -0.8, 1.0, 0.45],
  [1.0, -0.8, 1.22, 0.45],
  [1.08, -0.8, 1.35, 0.45],
  [1.3, -0.8, 1.35, 0.45],
];
const ANVIL_BODY = (() => {
  const [soft, bends] = [0.09, 4];
  // each slice is a rectangle with rounded corners, from the front left one round
  const rings = ANVIL_SLICES.map(([y, x1, x2, d]) =>
    ([[x1 + soft, d - soft, Math.PI], [x2 - soft, d - soft, Math.PI / 2], [x2 - soft, soft - d, 0], [x1 + soft, soft - d, -Math.PI / 2]] as const).flatMap(([x, z, from]) =>
      Array.from({ length: bends + 1 }, (_, k) => {
        const a = from - (k / bends) * (Math.PI / 2);
        return [x + Math.cos(a) * soft, y, z + Math.sin(a) * soft];
      }),
    ),
  );
  const n = rings[0].length;
  const corners: number[] = [];
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < n; k++) {
      const [a, b, c, d] = [rings[i - 1][k], rings[i - 1][(k + 1) % n], rings[i][(k + 1) % n], rings[i][k]];
      corners.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  const top = rings[rings.length - 1];
  for (let k = 1; k < n - 1; k++) corners.push(...top[0], ...top[k], ...top[k + 1]);
  return shape(corners);
})();
/** The horn: round, drawn out to a point on the left, its upper edge level and lifting a little at the end. Its thick end is at the origin, its upper edge at height 0. */
const ANVIL_HORN = (() => {
  const [long, thick, steps, sides] = [1.28, 0.25, 14, 24];
  const at = (i: number, k: number) => {
    const t = i / steps;
    const r = thick * (1 - t) ** 0.72;
    const a = (k / sides) * Math.PI * 2;
    return [-long * t, Math.cos(a) * r - r + 0.07 * t * t, Math.sin(a) * r];
  };
  const corners: number[] = [];
  for (let i = 0; i < steps; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b, c, d] = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
      corners.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  return shape(corners);
})();

/** The stump it stands on: how far out its bark is at a height above the ground, spreading at the foot. */
const STUMP = { high: 0.9, ridges: 44 };
const stumpAt = (y: number) => 1.27 + 0.14 * Math.max(0, 1 - y / 0.45) ** 2;
/** The stump as one shape per color: ridged bark, and rings on its sawn top. */
const STUMP_PARTS = (() => {
  const parts = new Map<string, number[]>();
  const quad = (color: string, ...[a, b, c, d]: number[][]) => {
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color)!.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  const [around, steps] = [STUMP.ridges * 3, 6];
  const bark = (i: number, j: number) => {
    const y = (i / steps) * STUMP.high;
    const k = j % around;
    // two corners out for each ridge and one in for the furrow beside it
    const furrow = k % 3 === 2 ? 0.02 + 0.03 * some(k * 3.1 + i) : 0.012 * some(k + i * 2.3);
    // some ridges are wider than others, and none runs quite straight
    const a = (k / around) * Math.PI * 2 + 0.03 * some(k * 5.7) + 0.02 * Math.sin(i * 1.1 + k * 0.21);
    const r = stumpAt(y) * (1 + 0.014 * Math.sin(a * 5) + 0.008 * Math.sin(a * 9 + 1)) - furrow;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < around; j++) {
      const ridge = Math.floor(j / 3);
      const color = j % 3 ? FURROW : BARK[Math.floor(some(ridge * 3.7 + Math.floor((i + some(ridge) * 4) / 4)) * BARK.length)];
      quad(color, bark(i, j), bark(i + 1, j), bark(i + 1, j + 1), bark(i, j + 1));
    }
  const line = '#b98650';
  const rings: [number, string][] = [[1.18, WOOD[0]], [1.06, line], [1.035, WOOD[0]], [0.94, line], [0.915, WOOD[0]], [0.8, line], [0.77, WOOD[0]], [0, '']];
  const top = (r: number, j: number) => {
    const a = (j / around) * Math.PI * 2;
    // not quite round, as rings grow
    const out = r * (1 + 0.012 * Math.sin(a * 5) + 0.012 * Math.sin(a * 2 + r * 4));
    return [Math.cos(a) * out, STUMP.high, Math.sin(a) * out];
  };
  for (let j = 0; j < around; j++) {
    quad(FURROW, bark(steps, j), top(rings[0][0], j), top(rings[0][0], j + 1), bark(steps, j + 1));
    for (let k = 1; k < rings.length; k++) quad(rings[k - 1][1], top(rings[k - 1][0], j), top(rings[k][0], j), top(rings[k][0], j + 1), top(rings[k - 1][0], j + 1));
  }
  return [...parts].map(([color, corners]) => ({ color, geo: shape(corners) }));
})();
/** An iron hoop driven down over the bark at a height. */
const HOOPS = [0.2, 0.66].map((y) => {
  const [low, high] = [stumpAt(y) + 0.035, stumpAt(y + 0.12) + 0.035];
  return new LatheGeometry([[low - 0.08, y], [low, y], [high, y + 0.12], [high - 0.08, y + 0.12]].map(([r, h]) => new Vector2(r, h)), 72);
});

const ANVIL_Y = 1.18;
/** Where the hammer lands: the middle of the face, and how high the face is. */
const STRIKE = { x: 0.42, y: ANVIL_Y + 1.38 };

/** Steel: a giant anvil. A hammer hangs in the air over it, comes down on the bare face and sparks fly, more often when the district is busy. */
export function Anvil({ color }: { color: string }) {
  const motion = useMotion();
  const hammer = useRef<Group>(null);
  const sparks = useRef<InstancedMesh>(null);
  const spark = useMemo(() => new Object3D(), []);
  useFrame(() => {
    const p = (motion.t * 0.3) % 1;
    const lift = p < BLOW.up ? Math.sin((p / BLOW.up) * (Math.PI / 2)) : p < BLOW.held ? 1 : p < BLOW.down ? 1 - ((p - BLOW.held) / (BLOW.down - BLOW.held)) ** 2 : 0;
    if (hammer.current) {
      hammer.current.rotation.z = -lift * 0.75;
      hammer.current.position.y = STRIKE.y + 0.52 + lift * 0.45;
    }
    const m = sparks.current;
    if (!m) return;
    const q = (p - BLOW.down) / (1 - BLOW.down);
    m.visible = q > 0;
    if (q <= 0) return;
    for (let i = 0; i < STRUCK; i++) {
      const a = i * 2.4;
      const far = 0.9 + (i % 4) * 0.45;
      spark.position.set(STRIKE.x + Math.cos(a) * far * q, STRIKE.y + 0.06 + q * (2.6 + (i % 3) * 0.8) - q * q * 4.6, Math.sin(a) * far * q);
      spark.rotation.set(q * 6, i, 0);
      spark.scale.setScalar(0.13 * (1 - q));
      spark.updateMatrix();
      m.setMatrixAt(i, spark.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const iron = '#58636d';
  const light = '#7b8791';
  return (
    <group>
      <Static>
        {/* a tree stump for a block, with two hoops to keep it from splitting */}
        <group position={[0, PLINTH.top, 0]}>
          {STUMP_PARTS.map(({ color: ink, geo }) => (
            <mesh key={ink} geometry={geo} material={mat(ink)} castShadow receiveShadow />
          ))}
          {HOOPS.map((hoop, i) => (
            <mesh key={i} geometry={hoop} material={mat(color)} receiveShadow />
          ))}
        </group>
        {/* along the screen: the body, the hard steel face on it and the horn, a step lower */}
        <group position={[0, ANVIL_Y, 0]} rotation={[0, Math.PI / 4, 0]}>
          <mesh geometry={ANVIL_BODY} material={mat(iron)} castShadow receiveShadow />
          <Box size={[1.85, 0.1, 0.92]} at={[0.44, 1.28, 0]} color={light} rounded={0.035} />
          {/* the two holes in the face that hold a smith's tools */}
          <Box size={[0.16, 0.01, 0.16]} at={[1.12, 1.376, -0.08]} color="#23282d" shadow={false} />
          <Cyl round r={0.065} h={0.01} at={[1.2, 1.376, 0.2]} color="#23282d" shadow={false} />
          {/* wider than it is high, and its thick end fits inside the body's flat end: any bigger and it looks loose */}
          <mesh geometry={ANVIL_HORN} material={mat(iron)} position={[-0.79, 1.29, 0]} scale={[1, 1, 1.75]} castShadow receiveShadow />
        </group>
      </Static>
      <group rotation={[0, Math.PI / 4, 0]}>
        {/* it swings round the end of its handle, as if someone held it */}
        <group ref={hammer} position={[STRIKE.x + 1.95, STRIKE.y + 0.52, 0]}>
          <Static moving>
            <Cyl r={0.11} h={2.35} at={[-0.9, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#a37444" low center />
            <Cyl r={0.14} h={0.7} at={[-0.05, 0, 0]} rot={[0, 0, Math.PI / 2]} color={color} low center />
            <Box size={[0.56, 0.62, 0.56]} at={[-1.95, -0.31, 0]} color={iron} />
            {[-0.52, 0.3].map((y) => (
              <Box key={y} size={[0.68, 0.22, 0.68]} at={[-1.95, y, 0]} color={light} />
            ))}
          </Static>
        </group>
        <Many ref={sparks} args={[GEO.box, mat('#ffc04a', 0.9), STRUCK]} frustumCulled={false} />
      </group>
    </group>
  );
}
