import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Object3D, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { wobble } from '../calm';
import { Ball, Bend, bendPoints, Box, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { useMotion } from '../motion';
import { Many } from '../movers';
import { Static } from '../Static';

/*
 * Where ships unload out at sea (a "single point mooring"): the tanker ties its
 * bow to a buoy, a floating hose takes the crude oil from the middle of the ship
 * to the buoy, and a pipe takes it from there to the black tank on shore.
 */

const WATER = 0.1;
const BUOY: Vec3 = [-1.4, WATER, -0.12];
const SHIP: Vec3 = [0.93, WATER, -0.12];
const HULL = '#33424c';
const RED = '#b8382e';
const WHITE = '#f3f1ea';
const DARK = '#3c454b';
const STEEL = '#b9c2c7';
const PANE = '#2f5a74';
const YELLOW = '#f2c230';
const ORANGE = '#f0802a';
const FOAM = '#cfeaf6';
const CRUDE = '#24211f';

/** The hull from bow to stern: how far along, and what share of the full width. */
const LINES: [along: number, wide: number][] = [
  [0, 0.02],
  [0.02, 0.24],
  [0.05, 0.44],
  [0.09, 0.62],
  [0.14, 0.78],
  [0.2, 0.91],
  [0.28, 1],
  [0.88, 1],
  [0.95, 0.93],
  [1, 0.76],
];
const LONG = 2.1;
const HALF = 0.36;
/** How high the rail is above the water: it sweeps up toward the bow. */
const rail = (along: number) => 0.36 + 0.13 * Math.max(0, 1 - along / 0.32) ** 2;

/** One level of the hull: `bow` is how far its tip is set back, since the bow leans out over the water. */
const level = (bow: number, wide: number, y: (along: number) => number) =>
  LINES.map(([f, w]) => ({ x: -LONG / 2 + bow + f * (LONG - bow), z: w * HALF * wide, y: y(f) }));
type Level = ReturnType<typeof level>;

function shape(at: number[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
}
/** The hull's side between two levels, all the way round. */
function sides(low: Level, high: Level) {
  const ring = (l: Level): Vec3[] => [...l.map((p): Vec3 => [p.x, p.y, p.z]), ...[...l].reverse().map((p): Vec3 => [p.x, p.y, -p.z])];
  const [a, b] = [ring(low), ring(high)];
  return shape(a.flatMap((p, i) => {
    const k = (i + 1) % a.length;
    return [...p, ...a[k], ...b[i], ...a[k], ...b[k], ...b[i]];
  }));
}
/** A flat cover over a level: the deck, or the foam on the water. */
const cover = (l: Level) =>
  shape(l.slice(1).flatMap((q, i) => {
    const p = l[i];
    return [p.x, p.y, p.z, q.x, q.y, q.z, p.x, p.y, -p.z, q.x, q.y, q.z, q.x, q.y, -q.z, p.x, p.y, -p.z];
  }));

const KEEL = level(0.16, 0.9, () => -0.06);
const PAINT_LINE = level(0.1, 0.97, () => 0.1);
const STRIPE = level(0.09, 0.985, () => 0.13);
const RAIL = level(0, 1, rail);
const HULL_RED = sides(KEEL, PAINT_LINE);
const HULL_STRIPE = sides(PAINT_LINE, STRIPE);
const HULL_DARK = sides(STRIPE, RAIL);
/** The rail's inner side, and the deck a little below its top. */
const DECK_LEVEL = level(0.03, 0.93, (f) => rail(f) - 0.05);
const RAIL_TOP = sides(RAIL, level(0.03, 0.93, rail));
const RAIL_IN = sides(level(0.03, 0.93, rail), DECK_LEVEL);
const DECK = cover(DECK_LEVEL);
const SHIP_FOAM = cover(level(0.04, 1.12, () => 0));

/** The floating hose, from beside the middle of the ship round to the buoy. */
const HOSE: Vec3[] = [
  [0.75, 0.12, 0.42],
  [0.42, 0.12, 0.66],
  [-0.1, 0.12, 0.72],
  [-0.62, 0.12, 0.5],
  [-0.95, 0.12, 0.12],
  [-1.2, 0.14, -0.06],
];
const HOSE_R = 0.048;
const HOSE_WAY = bendPoints(HOSE);
/** White bands on it, each a short piece of the same curve. */
const BANDS = [4, 9, 14, 19, 24].map((i) => HOSE_WAY.slice(i, i + 2).map((p): Vec3 => [p.x, p.y, p.z]));
/** Its last stretch, up the ship's side and over the rail to the pipes on deck. */
const RISER: Vec3[] = [
  [-0.19, 0.02, 0.548],
  [-0.09, 0.05, 0.47],
  [-0.05, 0.28, 0.42],
  [-0.04, 0.45, 0.35],
  [-0.04, 0.43, 0.2],
  [-0.04, 0.38, 0.12],
];
const JOINT = bendPoints(RISER).slice(0, 3).map((p): Vec3 => [p.x, p.y, p.z]);
/** The rope that holds the ship, sagging a little, from the bow to the buoy's turntable. */
const LINE: Vec3[] = [
  [-1.0, 0.44, 0],
  [-1.45, 0.24, 0],
  [-2.1, 0.17, 0],
];

/** A little curl of a wave. */
const CURL = new TorusGeometry(0.11, 0.011, 4, 10, Math.PI * 0.75).rotateZ(Math.PI * 0.125).rotateX(-Math.PI / 2).scale(1, 0.6, 0.6);
const CURLS = 9;
const PULSES = 4;
const dummy = new Object3D();

/** A fish from its nose back to its tail, one shape: how far along, half its height, half its width. The tail fin flares out of the body. */
const FISH_LINES: [x: number, tall: number, wide: number][] = [
  [0.18, 0.001, 0.001],
  [0.16, 0.03, 0.02],
  [0.1, 0.062, 0.038],
  [0.02, 0.072, 0.042],
  [-0.07, 0.05, 0.028],
  [-0.14, 0.02, 0.012],
  [-0.18, 0.042, 0.008],
  [-0.23, 0.088, 0.004],
  [-0.2, 0.001, 0.001],
];
const FISH = (() => {
  const g = new LatheGeometry(FISH_LINES.map(([x]) => new Vector2(1, x)), 12);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, tall, wide] = FISH_LINES[i % FISH_LINES.length];
    at.setXYZ(i, x, at.getX(i) * tall, at.getZ(i) * wide);
  }
  g.computeVertexNormals();
  return g;
})();
/** Leaps over open water, clear of the ship, the hose and the buoy: from where to where. */
const LEAPS: [from: [number, number], to: [number, number]][] = [
  [[0.95, 0.82], [1.7, 0.88]],
  [[-0.95, -0.86], [-0.3, -0.72]],
  [[1.75, 0.8], [1.05, 0.92]],
  [[-0.25, -0.85], [-0.9, -0.74]],
];
const FISHES = 2;
/** A fish leaps once in this much of the plot's time, and is in the air for this much of it. */
const LEAP_EVERY = 11;
const LEAP_TIME = 1;
const LEAP_HIGH = 0.45;
/** The splash after it leaves the water and after it lands lasts this long. */
const SPLASH = 0.8;
const DROPS = 5;
const RIPPLE = new TorusGeometry(1, 0.09, 4, 20).rotateX(Math.PI / 2).scale(1, 0.4, 1);

export function SeaTerminal({ accent }: { accent: string }) {
  const motion = useMotion();
  const ship = useRef<Group>(null);
  const buoy = useRef<Group>(null);
  const oil = useRef<InstancedMesh>(null);
  const waves = useRef<InstancedMesh>(null);
  const fish = useRef<(Group | null)[]>([]);
  const ripples = useRef<InstancedMesh>(null);
  const drops = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    if (ship.current) {
      ship.current.position.y = SHIP[1] + wobble(Math.sin(t * 1.1)) * 0.02;
      ship.current.rotation.x = wobble(Math.sin(t * 0.8)) * 0.025;
    }
    if (buoy.current) {
      buoy.current.position.y = BUOY[1] + wobble(Math.sin(t * 1.6 + 1)) * 0.025;
      buoy.current.rotation.set(wobble(Math.sin(t * 1.3)) * 0.05, 0, wobble(Math.cos(t * 1.1)) * 0.05);
    }
    const m = oil.current;
    if (m) {
      // the hose swells where a surge of oil goes through, from the ship toward the buoy
      for (let i = 0; i < PULSES; i++) {
        const q = ((t * 0.16 + i / PULSES) % 1) * (HOSE_WAY.length - 1);
        const k = Math.min(HOSE_WAY.length - 2, Math.floor(q));
        dummy.position.lerpVectors(HOSE_WAY[k], HOSE_WAY[k + 1], q - k);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(HOSE_R * 1.45);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    const w = waves.current;
    if (w) {
      for (let i = 0; i < CURLS; i++) {
        const q = (t * 0.06 + i * 0.29) % 1;
        dummy.position.set(-1.85 + ((i * 0.382) % 1) * 3.4 + q * 0.35, WATER + 0.003, -0.92 + ((i * 0.618) % 1) * 1.86);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.setScalar(Math.max(0.0001, Math.sin(Math.PI * q)));
        dummy.updateMatrix();
        w.setMatrixAt(i, dummy.matrix);
      }
      w.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < FISHES; i++) {
      const clock = t / LEAP_EVERY + i / FISHES;
      const since = (clock - Math.floor(clock)) * LEAP_EVERY;
      const [from, to] = LEAPS[(Math.floor(clock) * FISHES + i) % LEAPS.length];
      const f = since / LEAP_TIME;
      const g = fish.current[i];
      if (g) {
        g.visible = f < 1;
        // up and over: it points the way it is going
        const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
        g.position.set(from[0] + dx * f, WATER - 0.1 + LEAP_HIGH * 4 * f * (1 - f), from[1] + dz * f);
        g.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(LEAP_HIGH * 4 * (1 - 2 * f), Math.hypot(dx, dz)), 'YZX');
      }
      [from, to].forEach(([x, z], end) => {
        const age = (since - end * LEAP_TIME) / SPLASH;
        const on = age > 0 && age < 1;
        const k = i * 2 + end;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(x, WATER + 0.006, z);
        dummy.scale.setScalar(on ? 0.05 + age * 0.13 : 0.0001);
        if (on) dummy.scale.y = 0.05 * (1 - age);
        dummy.updateMatrix();
        ripples.current?.setMatrixAt(k, dummy.matrix);
        for (let d = 0; d < DROPS; d++) {
          const a = (d / DROPS) * Math.PI * 2 + k;
          const h = 0.75 * age - 1.1 * age * age;
          dummy.position.set(x + Math.cos(a) * age * 0.17, WATER + h, z + Math.sin(a) * age * 0.17);
          dummy.scale.setScalar(on && h > 0 ? 0.02 : 0.0001);
          dummy.updateMatrix();
          drops.current?.setMatrixAt(k * DROPS + d, dummy.matrix);
        }
      });
    }
    if (ripples.current) ripples.current.instanceMatrix.needsUpdate = true;
    if (drops.current) drops.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        <Box size={[4.6, 0.07, 2.5]} color="#e3d2a0" shadow={false} />
        <Box size={[4.35, 0.05, 2.28]} at={[0, 0.05, 0]} color="#2f8fc0" shadow={false} />
        <Box size={[4.0, 0.012, 1.95]} at={[0, 0.09, 0]} color="#3f9fd0" shadow={false} />
        {/* foam where the sea laps at the ship and the buoy */}
        <mesh geometry={SHIP_FOAM} material={mat(FOAM)} position={[SHIP[0], WATER + 0.004, SHIP[2]]} receiveShadow />
        <Cyl r={0.41} h={0.008} at={[BUOY[0], WATER, BUOY[2]]} color={FOAM} shadow={false} />
        {/* the pipe that brings the oil ashore, to the black tank */}
        <Bend path={[[BUOY[0], 0.12, BUOY[2]], [BUOY[0], 0.12, -1.1], [-1.35, 0.5, -1.2], [-1.35, 0.5, -2.1]]} corner={0.14} r={0.06} color={CRUDE} shadow />
        <Bend path={HOSE} r={HOSE_R} color={ORANGE} />
        {BANDS.map((path, i) => (
          <Bend key={i} path={path} r={HOSE_R + 0.006} color={WHITE} />
        ))}
      </Static>
      <group ref={buoy} position={BUOY}>
        <Static moving single>
          <Cyl r={0.34} h={0.2} at={[0, -0.05, 0]} color="#d8372c" />
          <Cyl r={0.365} h={0.06} at={[0, 0.06, 0]} color={WHITE} shadow={false} />
          <Cyl r={0.25} h={0.06} at={[0, 0.15, 0]} color={YELLOW} />
          {/* an open frame with a lamp on top, so ships see it at night */}
          {[0, 1, 2, 3].map((k) => {
            const a = (k * Math.PI) / 2;
            const b = a + Math.PI / 2;
            const foot = (q: number): Vec3 => [Math.cos(q) * 0.2, 0.2, Math.sin(q) * 0.2];
            const head = (q: number): Vec3 => [Math.cos(q) * 0.08, 0.68, Math.sin(q) * 0.08];
            const half = (q: number): Vec3 => [Math.cos(q) * 0.14, 0.44, Math.sin(q) * 0.14];
            return (
              <group key={k}>
                <Rope from={foot(a)} to={head(a)} r={0.022} color="#d8372c" shadow />
                <Rope from={half(a)} to={half(b)} r={0.015} color="#d8372c" />
                <Rope from={foot(a)} to={half(b)} r={0.012} color="#d8372c" />
              </group>
            );
          })}
          <Cyl r={0.12} h={0.035} at={[0, 0.67, 0]} color={WHITE} low />
          <Cyl r={0.05} h={0.05} at={[0, 0.7, 0]} color={DARK} low shadow={false} />
          <Ball r={0.06} at={[0, 0.79, 0]} color="#ffe08a" glow={0.9} shadow={false} />
        </Static>
      </group>
      <group ref={ship} position={SHIP}>
        <Static moving single>
          {/* the bow points at the buoy (−x) */}
          <mesh geometry={HULL_RED} material={mat(RED)} castShadow receiveShadow />
          <mesh geometry={HULL_STRIPE} material={mat(WHITE)} />
          <mesh geometry={HULL_DARK} material={mat(HULL)} castShadow receiveShadow />
          <mesh geometry={RAIL_TOP} material={mat('#53656f')} receiveShadow />
          <mesh geometry={RAIL_IN} material={mat(HULL)} receiveShadow />
          <mesh geometry={DECK} material={mat('#c46a4a')} receiveShadow />
          {/* the deck: a walkway down the middle, the lids of the oil tanks, and the pipes the hose joins */}
          <Box size={[1.0, 0.035, 0.07]} at={[-0.15, 0.34, 0]} color={YELLOW} shadow={false} />
          {[-0.55, -0.3, 0.2].flatMap((x) => [-0.18, 0.18].map((z) => <Cyl key={`${x}${z}`} r={0.065} h={0.05} at={[x, 0.31, z]} color={STEEL} low shadow={false} />))}
          {[-0.1, -0.04, 0.02].map((x) => (
            <Bend key={x} path={[[x, 0.31, -0.26], [x, 0.38, -0.26], [x, 0.38, 0.26], [x, 0.31, 0.26]]} corner={0.04} r={0.018} color={STEEL} sides={6} />
          ))}
          <Bend path={RISER} r={HOSE_R} color={ORANGE} />
          {/* a white band like the others, where the floating hose meets its last stretch */}
          <Bend path={JOINT} r={HOSE_R + 0.008} color={WHITE} />
          {/* bow: a mast with its light, and the winch the rope runs from */}
          <Cyl r={0.016} h={0.34} at={[-0.78, 0.36, 0]} color={WHITE} low shadow={false} />
          <Ball r={0.025} at={[-0.78, 0.71, 0]} color="#ffe08a" glow={0.8} shadow={false} />
          <Cyl r={0.05} h={0.14} at={[-0.9, 0.44, 0]} rot={[Math.PI / 2, 0, 0]} color={DARK} low center shadow={false} />
          <Bend path={LINE} r={0.014} color="#e8dcc0" sides={6} />
          {/* the crew's house: two floors, each on its own ledge, and the bridge right across the ship on top */}
          <Box size={[0.34, 0.26, 0.54]} at={[0.55, 0.31, 0]} color={WHITE} />
          <Box size={[0.38, 0.03, 0.58]} at={[0.55, 0.57, 0]} color={STEEL} />
          <Box size={[0.3, 0.15, 0.44]} at={[0.55, 0.6, 0]} color={WHITE} />
          <Box size={[0.26, 0.15, 0.68]} at={[0.52, 0.75, 0]} color={WHITE} />
          <Box size={[0.32, 0.03, 0.74]} at={[0.52, 0.9, 0]} color={STEEL} />
          <Box size={[0.03, 0.07, 0.6]} at={[0.39, 0.795, 0]} color={PANE} shadow={false} />
          {[-1, 1].map((side) => (
            <Box key={side} size={[0.18, 0.07, 0.03]} at={[0.52, 0.795, side * 0.34]} color={PANE} shadow={false} />
          ))}
          {[0.45, 0.55, 0.65].map((x) => (
            <Box key={x} size={[0.05, 0.07, 0.03]} at={[x, 0.42, 0.27]} color={PANE} shadow={false} />
          ))}
          <Cyl r={0.012} h={0.18} at={[0.52, 0.92, 0]} color={DARK} low shadow={false} />
          <Box size={[0.02, 0.03, 0.2]} at={[0.52, 1.06, 0]} color={DARK} shadow={false} />
          {/* the funnel, in the company's color, on its own block over the engine, with open deck between it and the house */}
          <Box size={[0.2, 0.16, 0.34]} at={[0.89, 0.31, 0]} color={WHITE} />
          <Cyl r={0.082} h={0.34} at={[0.89, 0.47, 0]} color={accent} />
          <Cyl r={0.088} h={0.05} at={[0.89, 0.64, 0]} color={WHITE} shadow={false} />
          <Cyl r={0.088} h={0.07} at={[0.89, 0.77, 0]} color={DARK} shadow={false} />
        </Static>
      </group>
      {Array.from({ length: FISHES }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(el) => {
            fish.current[i] = el;
          }}
        >
          <Static moving single>
            <mesh geometry={FISH} material={mat('#dfe8ec')} castShadow />
            <Box size={[0.09, 0.05, 0.012]} at={[0, 0.055, 0]} rot={[0, 0, 0.25]} color="#7fa3b5" shadow={false} />
            {[-1, 1].map((side) => (
              <Ball key={side} r={0.011} at={[0.125, 0.018, side * 0.027]} color={DARK} shadow={false} />
            ))}
          </Static>
        </group>
      ))}
      <Many ref={ripples} args={[RIPPLE, mat(FOAM), FISHES * 2]} frustumCulled={false} />
      <Many ref={drops} args={[GEO.ball, mat(FOAM), FISHES * 2 * DROPS]} frustumCulled={false} />
      <Many ref={oil} args={[GEO.ball, mat(ORANGE), PULSES]} frustumCulled={false} />
      <Many ref={waves} args={[CURL, mat(FOAM), CURLS]} frustumCulled={false} />
    </>
  );
}
