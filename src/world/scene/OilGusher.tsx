import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { LatheGeometry, Object3D, PlaneGeometry, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { createRng } from '../../engine/rng';
import { wobble } from '../calm';
import { Blob, Box, Cone, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { Many } from '../movers';
import { useMotion } from '../motion';
import { Static } from '../Static';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;
const dummy = new Object3D();
const STEEL = '#7f8a92';
const DARK = '#39424a';
const CRUDE = '#241c1a';
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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
/** A barrel's steel: its shell, rim, hoops and painted band. */
function Barrel({ paint, band }: { paint: string; band: string }) {
  const { h } = BARREL;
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
    </>
  );
}

/** The derrick: how tall, and half its width at its foot and its top. */
const RIG = { h: 3.3, foot: 1.0, top: 0.27 };
const rigHalf = (y: number) => RIG.foot + (RIG.top - RIG.foot) * (y / RIG.h);
const RIG_CORNERS: [number, number][] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];
/** The whole rig is drawn this much bigger than its numbers: an open tower looks smaller than the solid landmarks of other parks. */
const GUSHER_SIZE = 1.18;
const MOUND = 0.34;
/** The drill hangs from a pulley under the crown: how long its pipe is, and how high the underside of its head is before it starts and at the bottom. */
const DRILL = { long: 1.8, up: 0.66, down: -0.36 };
/** The guide the pipe turns in, fixed between the legs. */
const GUIDE = 1.45;
const PULLEY = RIG.h + 0.06;
/** The oil at full height: up through the crown and over. Drawn 1 high, and made as tall as the pressure lets it be. */
const FOUNTAIN = new LatheGeometry(
  [
    [0.3, 0],
    [0.2, 0.05],
    [0.15, 0.16],
    [0.14, 0.45],
    [0.16, 0.72],
    [0.21, 0.88],
    [0.25, 0.95],
    [0.16, 1.0],
    [0, 1.01],
  ].map(([r, y]) => new Vector2(r, y)),
  12,
);
const FULL = RIG.h + 0.45;
/** One well, as shares of the time it takes: the last one's oil drains away, drilling, a first welling up, rising to full height, gushing until, and dying down; then the drill is pulled up. */
const WELL_TIME = { pace: 0.06, drained: 0.11, drill: 0.17, struck: 0.48, welling: 0.54, full: 0.64, until: 0.8, sunk: 0.9 };
/** Whole turns in one well, so that the drill and its cones end as they began. */
const TURNS = { drill: 3, cone: 8 };
/** How hard the oil comes, from 0 to 1, at a point in the well's time: it wells up, builds, surges, and dies down again. */
function pressure(p: number, t: number) {
  const { struck, welling, full, until, sunk } = WELL_TIME;
  const start = smooth(struck, welling, p) * 0.14 + smooth(welling - 0.01, full, p) * 0.86;
  const surge = 1 + wobble(Math.sin(t * 2.3) * 0.05 + Math.sin(t * 5.1) * 0.035);
  return start * (1 - smooth(until, sunk, p)) * surge;
}
const DROPS = 96;
const CREST = 11;
const DIRT = 14;

/** A drop of oil painted on a drum: a round foot running up to a point, laid round the drum's curve, inside its white band. */
const OIL_MARK = (() => {
  const foot = 0.23;
  const tall = 0.68;
  const lean = foot / (tall - foot);
  const side = foot + foot * lean;
  const r = BARREL.r + 0.03;
  const g = new PlaneGeometry(1, 1, 8, 20);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const y = (at.getY(i) + 0.5) * tall;
    const half = y < side ? Math.sqrt(Math.max(0, foot ** 2 - (y - foot) ** 2)) : (foot * Math.sqrt(1 - lean ** 2) * (tall - y)) / (tall - side);
    const a = (at.getX(i) * 2 * half) / r;
    at.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r);
  }
  g.computeVertexNormals();
  return g;
})();

/** A drum like the ones oil is sold in, closed, with its cap. */
function Drum({ at, paint, marked = false }: { at: Vec3; paint: string; marked?: boolean }) {
  return (
    <group position={at} scale={0.33}>
      <Barrel paint={paint} band="#f4efe2" />
      <Cyl r={BARREL.r - 0.03} h={0.05} at={[0, BARREL.h - 0.1, 0]} color={paint} />
      <Cyl r={0.17} h={0.08} at={[0.45, BARREL.h - 0.05, 0.5]} color={DARK} low />
      {/* turned to the camera */}
      {marked && <mesh geometry={OIL_MARK} material={mat('#17120f')} position={[0, 0.97, 0]} rotation={[0, 0.1, 0]} />}
    </group>
  );
}

/** The head is three toothed cones under a steel body, points together, as on a real bit. Its underside is at y = 0. */
const CONE = { r: 0.27, long: 0.36, out: 0.33, up: 0.24, down: 0.55 };
const coneTurn = (i: number): Vec3 => [0, (i / 3) * Math.PI * 2 + 0.3, 0];

function DrillBody() {
  return (
    <>
      <Cyl r={0.15} h={0.2} at={[0, 0.72, 0]} color={DARK} />
      <Cyl r={0.27} h={0.26} at={[0, 0.48, 0]} color={STEEL} />
      {[0, 1, 2].map((i) => (
        <group key={i} rotation={coneTurn(i)}>
          <Rope from={[0.17, 0.56, 0]} to={[CONE.out + 0.05, CONE.up + 0.05, 0]} r={0.11} color={STEEL} shadow />
        </group>
      ))}
    </>
  );
}

/** One cone, its point along y, with rows of teeth; the bolts on its back show that it spins. */
function DrillCone() {
  return (
    <>
      <Cyl r={CONE.r} h={0.08} at={[0, -0.08, 0]} color="#5c676f" />
      {[0, 1, 2].map((k) => (
        <Cyl key={k} r={0.045} h={0.03} at={[Math.cos(k * 2.094) * 0.18, -0.105, Math.sin(k * 2.094) * 0.18]} color="#dfe4e6" shadow={false} />
      ))}
      <Cone r={CONE.r} h={CONE.long} color="#a9b2b8" />
      {[
        [-0.04, 11],
        [0.12, 8],
        [0.22, 5],
      ].flatMap(([y, n]) =>
        Array.from({ length: n }, (_, k) => (
          <group key={`${y}${k}`} rotation={[0, (k / n) * Math.PI * 2 + y * 9, 0]}>
            <group position={[CONE.r * (1 - Math.max(0, y) / CONE.long) - 0.02, y, 0]} rotation={[0, 0, -Math.PI / 2 + 0.4]}>
              <Cone r={0.045} h={0.11} color="#f2c14e" />
            </group>
          </group>
        )),
      )}
    </>
  );
}

/** Oil and gas: an old timber derrick. Its drill turns down into the ground, oil wells up, builds into a fountain through the top and dies down, and it starts again. */
export function OilGusher({ color }: { color: string }) {
  const motion = useMotion();
  const drill = useRef<Group>(null);
  const turning = useRef<Group>(null);
  const table = useRef<Group>(null);
  const cones = useRef<(Group | null)[]>([]);
  const wheel = useRef<Group>(null);
  const cables = useRef<Group>(null);
  const column = useRef<Group>(null);
  const pool = useRef<Group>(null);
  const drops = useRef<InstancedMesh>(null);
  const crest = useRef<InstancedMesh>(null);
  const dirt = useRef<InstancedMesh>(null);
  const [paths] = useState(() => {
    const rng = createRng(11);
    return Array.from({ length: DROPS }, (_, i) => ({ a: i * 2.4 + rng() * 0.6, far: 0.3 + rng() ** 0.7 * 1.25, up: 0.25 + rng() * 0.6, size: 0.035 + rng() ** 2 * 0.075, at: (i + rng()) / DROPS }));
  });
  useFrame(() => {
    const t = motion.t;
    const p = (t * WELL_TIME.pace) % 1;
    const { drained, drill: begin, struck, until, sunk, pace } = WELL_TIME;
    const depth = p < struck ? smooth(begin, struck, p) : 1 - smooth(sunk, 1, p);
    const y = DRILL.up + (DRILL.down - DRILL.up) * depth;
    if (drill.current) drill.current.position.y = y;
    if (cables.current) {
      cables.current.position.y = y + DRILL.long + 0.5;
      cables.current.scale.y = PULLEY - y - DRILL.long - 0.5;
    }
    if (wheel.current) wheel.current.rotation.z = -y * 5;
    const turned = Math.max(0, Math.min(1, (p - drained) / (struck - drained))) * Math.PI * 2;
    if (turning.current && table.current) turning.current.rotation.y = table.current.rotation.y = -turned * TURNS.drill;
    cones.current.forEach((c) => c && (c.rotation.y = turned * TURNS.cone));
    const now = pressure(p, t);
    const top = 0.3 + now * (FULL - 0.3);
    if (column.current) {
      column.current.visible = now > 0.01;
      const wide = 0.75 + Math.min(1, now * 3) * 0.35 + wobble(Math.sin(t * 7)) * 0.05;
      column.current.scale.set(wide, Math.max(0.01, top - 0.2), wide);
    }
    if (pool.current) {
      const size = p < struck ? 1 - smooth(0, drained, p) : smooth(struck, until, p);
      pool.current.visible = size > 0.01;
      // the same slope as the mound, just above it, from its top down
      pool.current.scale.setScalar(Math.max(0.01, size));
      pool.current.position.y = 0.52 * (1 - size) + 0.02;
    }
    const [m, c, d] = [drops.current, crest.current, dirt.current];
    if (!m || !c || !d) return;
    // lumps rolling over the top of the fountain, which keep it from having an edge
    for (let i = 0; i < CREST; i++) {
      const q = (t * 0.9 + i / CREST) % 1;
      const a = i * 2.4;
      const r = (0.05 + q * 0.3) * Math.min(1, 0.4 + now);
      dummy.position.set(Math.cos(a) * r, top - 0.12 + Math.sin(q * Math.PI) * 0.2 * now - q * 0.1, Math.sin(a) * r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(now > 0.02 ? (0.12 + (i % 3) * 0.03) * Math.sin(Math.PI * Math.min(1, 0.15 + q * 0.85)) * Math.min(1, 0.5 + now) + 0.001 : 0.001);
      dummy.updateMatrix();
      c.setMatrixAt(i, dummy.matrix);
    }
    // each drop leaves the top as high as the fountain was at that moment, goes over, and falls
    const flight = 1.5;
    paths.forEach(({ a, far, up, size, at }, i) => {
      const q = (t / flight + at) % 1;
      const then = p - q * flight * pace;
      const force = then < struck ? 0 : pressure(then, t - q * flight);
      const from = 0.3 + force * (FULL - 0.3) - 0.1;
      const rise = up * force;
      const r = 0.12 + far * (0.35 + 0.65 * force) * q;
      dummy.position.set(Math.cos(a) * r, from + rise * q * 2 - (from + rise * 2) * q * q + 0.03, Math.sin(a) * r);
      dummy.rotation.set(0, 0, 0);
      const s = force > 0.03 ? size * smooth(0, 0.1, q) * (1 - smooth(0.95, 1, q)) + 0.001 : 0.001;
      dummy.scale.set(s, s * (1 + q * 1.3), s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    // earth thrown up while the drill bites
    const biting = depth > 0.12 && p < struck;
    for (let i = 0; i < DIRT; i++) {
      const q = (t * 1.1 + i / DIRT) % 1;
      const a = i * 2.4;
      const r = 0.4 + q * (0.45 + (i % 4) * 0.1);
      dummy.position.set(Math.cos(a) * r, MOUND + q * 1.7 - q * q * 1.95, Math.sin(a) * r);
      dummy.rotation.set(i + q * 5, q * 4, 0);
      dummy.scale.setScalar(biting ? (0.05 + (i % 3) * 0.022) * Math.min(1, q * 8, (1 - q) * 6) + 0.001 : 0.001);
      dummy.updateMatrix();
      d.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
    d.instanceMatrix.needsUpdate = true;
  });
  const timber = '#b57f4a';
  const dark = '#8a5c33';
  const bars = [0.85, GUIDE, 2.15, 2.75];
  const g = rigHalf(GUIDE);
  return (
    <group>
      <Static>
        <Cyl r={2.25} h={0.14} color="#b8a888" />
        <Cyl r={1.98} h={0.14} at={[0, 0.14, 0]} color="#dccfb2" />
      </Static>
      <group position={[0, 0.28, 0]} rotation={[0, FACING - 0.1, 0]} scale={GUSHER_SIZE}>
        <Static>
          {/* the mound it drills into */}
          <Cone r={1.05} h={0.52} color="#8f6c48" />
          {/* timber legs on stone feet, with cross-bars and braces; the front has none, so nothing is in the way of the drill, and the two sides match */}
          {RIG_CORNERS.map(([x, z], c) => {
            const [x2, z2] = RIG_CORNERS[(c + 1) % 4];
            const front = c === 0;
            const at = (y: number, sx: number, sz: number): Vec3 => [sx * rigHalf(y), y, sz * rigHalf(y)];
            return (
              <group key={c}>
                <Box size={[0.36, 0.16, 0.36]} at={[x * RIG.foot, 0, z * RIG.foot]} color="#a59a86" />
                <Rope from={at(0.1, x, z)} to={at(RIG.h, x, z)} r={0.095} color={timber} shadow />
                {bars.map((y) => (front ? null : <Rope key={y} from={at(y, x, z)} to={at(y, x2, z2)} r={0.055} color={dark} shadow />))}
                {[0.12, ...bars].slice(0, 4).map((y, i) => {
                  if (front || c === 2) return null;
                  const y1 = bars[i];
                  // one brace to a panel, leaning the other way each time, and the right side the mirror of the left
                  return (i % 2 === 0) === (c === 3) ? (
                    <Rope key={i} from={at(y, x2, z2)} to={at(y1, x, z)} r={0.04} color={timber} />
                  ) : (
                    <Rope key={i} from={at(y, x, z)} to={at(y1, x2, z2)} r={0.04} color={timber} />
                  );
                })}
              </group>
            );
          })}
          {/* the crown is an open frame, with the pulley's axle across it */}
          {[-1, 1].map((s) => (
            <group key={s}>
              <Box size={[0.86, 0.16, 0.2]} at={[0, RIG.h, s * 0.33]} color={color} />
              <Box size={[0.2, 0.16, 0.46]} at={[s * 0.33, RIG.h, 0]} color={color} />
            </group>
          ))}
          <Cyl r={0.05} h={0.52} at={[0, PULLEY, 0]} rot={[Math.PI / 2, 0, 0]} color={DARK} center />
          {/* two beams between the legs that hold the guide the pipe turns in */}
          {[-0.24, 0.24].map((z) => (
            <Box key={z} size={[g * 2, 0.14, 0.12]} at={[0, GUIDE - 0.07, z]} color={timber} />
          ))}
          <Cyl r={0.33} h={0.12} at={[0, GUIDE - 0.03, 0]} color={DARK} />
          {/* the drums keep their own size */}
          <group scale={1 / GUSHER_SIZE}>
            <Drum at={[1.5, 0, 0.56]} paint="#3f6f8f" marked />
            <Drum at={[1.67, 0, -0.24]} paint={color} />
          </group>
          <Blob size={[0.2, 0.14, 0.17]} at={[-0.95, 0.06, 0.55]} color="#7a5b3c" />
          <Blob size={[0.14, 0.1, 0.13]} at={[0.6, 0.06, 1.0]} color="#7a5b3c" />
        </Static>
        <group ref={pool}>
          <Static moving>
            <Cone r={1.05} h={0.52} color={CRUDE} />
          </Static>
        </group>
        <group ref={table} position={[0, GUIDE + 0.09, 0]}>
          <Static moving>
            <Cyl r={0.25} h={0.08} color="#f2b632" low />
            <Box size={[0.62, 0.05, 0.09]} at={[0, 0.01, 0]} color="#f2b632" />
          </Static>
        </group>
        <group ref={wheel} position={[0, PULLEY, 0]}>
          <Static moving>
            <Cyl r={0.17} h={0.1} rot={[Math.PI / 2, 0, 0]} color="#f2b632" center />
            <Box size={[0.24, 0.05, 0.12]} at={[0, -0.025, 0]} color={DARK} />
          </Static>
        </group>
        <group ref={cables} position={[0, 2, 0]}>
          <Static moving>
            {[-0.13, 0.13].map((x) => (
              <Box key={x} size={[0.035, 1, 0.035]} at={[x, 0, 0]} color="#2c2c34" shadow={false} />
            ))}
          </Static>
        </group>
        <group ref={drill} position={[0, DRILL.up, 0]}>
          <Static moving>
            {/* the block on the cables, and the hook the pipe hangs on */}
            <Box size={[0.4, 0.26, 0.24]} at={[0, DRILL.long + 0.24, 0]} color="#f2b632" />
            <Cyl r={0.1} h={0.26} at={[0, DRILL.long, 0]} color={DARK} low />
          </Static>
          <group ref={turning}>
            <Static moving>
              {/* square, so you can see it turn */}
              <Box size={[0.14, DRILL.long - 0.72, 0.14]} at={[0, 0.74, 0]} color="#dfe4e6" />
              <group scale={0.82}>
                <DrillBody />
              </group>
            </Static>
            {/* each cone spins on its own axle as the head goes round */}
            <group scale={0.82}>
              {[0, 1, 2].map((i) => (
                <group key={i} rotation={coneTurn(i)}>
                  <group position={[CONE.out, CONE.up, 0]} rotation={[0, 0, Math.PI / 2 + CONE.down]}>
                    <group
                      ref={(c) => {
                        cones.current[i] = c;
                      }}
                    >
                      <Static moving>
                        <DrillCone />
                      </Static>
                    </group>
                  </group>
                </group>
              ))}
            </group>
          </group>
        </group>
        <group ref={column} position={[0, 0.2, 0]}>
          <Static moving>
            <mesh geometry={FOUNTAIN} material={mat(CRUDE)} castShadow />
          </Static>
        </group>
        <Many ref={crest} args={[GEO.ball, mat(CRUDE), CREST]} frustumCulled={false} />
        <Many ref={drops} args={[GEO.ball, mat(CRUDE), DROPS]} frustumCulled={false} />
        <Many ref={dirt} args={[GEO.blob, mat('#7a5b3c'), DIRT]} frustumCulled={false} />
      </group>
    </group>
  );
}
