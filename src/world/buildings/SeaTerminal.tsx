import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Object3D, Shape, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { wobble } from '../calm';
import { Ball, Bend, bendPoints, Box, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { useMotion } from '../motion';
import { Many } from '../movers';
import { Static } from '../Static';
import { REFINERY } from './siteFootprints';

/*
 * Where ships unload out at sea (a "single point mooring"): the tanker ties its
 * bow to a buoy, a floating hose takes the crude oil from the middle of the ship
 * to the buoy, and a pipe takes it from there to the black tank on shore.
 */

const WATER = 0.1;
/** The sea, from the middle of the ground other refineries use for what they are known for. */
const SEA = { x: REFINERY.sea.at[0] - REFINERY.extra.at[0], z: REFINERY.sea.at[1] - REFINERY.extra.at[1], w: REFINERY.sea.w, d: REFINERY.sea.d };
const BUOY: Vec3 = [-1.4, WATER, -0.38];
const SHIP: Vec3 = [0.88, WATER, -0.4];
/** The ship and the buoy are drawn at one size and shown at these. */
const SHIP_SIZE = 1.2;
const BUOY_SIZE = 0.75;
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

/** Its last stretch, up the ship's side and over the rail to the pipes on deck. */
const RISER: Vec3[] = [
  [-0.19, 0.02, 0.548],
  [-0.09, 0.05, 0.47],
  [-0.05, 0.28, 0.42],
  [-0.04, 0.45, 0.35],
  [-0.04, 0.43, 0.2],
  [-0.04, 0.38, 0.12],
];
/** The floating hose, from its last stretch beside the ship round to the buoy. */
const HOSE: Vec3[] = [
  [SHIP[0] + RISER[0][0] * SHIP_SIZE, SHIP[1] + RISER[0][1] * SHIP_SIZE, SHIP[2] + RISER[0][2] * SHIP_SIZE],
  [0.28, 0.12, 0.5],
  [-0.28, 0.12, 0.54],
  [-0.78, 0.12, 0.28],
  [-1.07, 0.12, -0.12],
  [-1.26, 0.14, -0.31],
];
const HOSE_R = 0.048;
const HOSE_WAY = bendPoints(HOSE);
/** White bands on it, each a short piece of the same curve. */
const BANDS = [4, 9, 14, 19, 24].map((i) => HOSE_WAY.slice(i, i + 2).map((p): Vec3 => [p.x, p.y, p.z]));
const JOINT = bendPoints(RISER).slice(0, 3).map((p): Vec3 => [p.x, p.y, p.z]);
/** The rope that holds the ship, sagging a little, from the bow to the buoy's turntable. */
const LINE_END: Vec3 = [(BUOY[0] + 0.14 - SHIP[0]) / SHIP_SIZE, 0.115, (BUOY[2] - SHIP[2]) / SHIP_SIZE];
const LINE: Vec3[] = [[-1.0, 0.44, 0], [(LINE_END[0] - 1.0) / 2, 0.18, LINE_END[2] / 2], LINE_END];

/** A little curl of a wave. */
const CURL = new TorusGeometry(0.11, 0.011, 4, 10, Math.PI * 0.75).rotateZ(Math.PI * 0.125).rotateX(-Math.PI / 2).scale(1, 0.6, 0.6);
const CURLS = 9;
const PULSES = 4;
const dummy = new Object3D();

/** A shark's body from its nose back, thick through the head and chest and thin at the tail: how far along, half its height, half its width. */
const SHARK_LINES: [x: number, tall: number, wide: number][] = [
  [0.31, 0.001, 0.001],
  [0.3, 0.032, 0.04],
  [0.25, 0.068, 0.076],
  [0.16, 0.102, 0.106],
  [0.05, 0.108, 0.108],
  [-0.07, 0.078, 0.074],
  [-0.18, 0.042, 0.034],
  [-0.27, 0.02, 0.013],
  [-0.29, 0.001, 0.001],
];
/** Part of the body, between two angles round it: the grey back or the white belly. */
function sharkSkin(from: number, turn: number) {
  const g = new LatheGeometry(SHARK_LINES.map(([x]) => new Vector2(1, x)), 10, from, turn);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, tall, wide] = SHARK_LINES[i % SHARK_LINES.length];
    at.setXYZ(i, x, at.getX(i) * tall, at.getZ(i) * wide);
  }
  g.computeVertexNormals();
  return g;
}
const SHARK_BACK = sharkSkin(-0.25, Math.PI + 0.5);
const SHARK_BELLY = sharkSkin(Math.PI + 0.25, Math.PI - 0.5);
/** A thin fin, drawn from the side: its front edge curves back to the tip, its back edge is hollow. */
function fin(draw: (s: Shape) => void, thick: number) {
  const outline = new Shape();
  draw(outline);
  return new ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -thick / 2);
}
const BACK_FIN = fin((o) => o.moveTo(0.09, 0.055).quadraticCurveTo(0.02, 0.15, -0.06, 0.2).quadraticCurveTo(-0.045, 0.11, -0.07, 0.045).closePath(), 0.018);
const TAIL_FIN = fin(
  (o) => o.moveTo(-0.2, 0.026).quadraticCurveTo(-0.3, 0.05, -0.4, 0.19).quadraticCurveTo(-0.36, 0.06, -0.325, 0).quadraticCurveTo(-0.34, -0.05, -0.355, -0.1).quadraticCurveTo(-0.28, -0.04, -0.2, -0.026).closePath(),
  0.016,
);
const SIDE_FIN = fin((o) => o.moveTo(0.14, 0).quadraticCurveTo(0.08, 0.13, -0.04, 0.21).quadraticCurveTo(-0.01, 0.08, 0.02, 0).closePath(), 0.014);
const SHARK_GREY = '#6f8794';

/** Its hunts over open water, clear of the ship, the hose and the buoy: where the fin comes up, then where it leaps from and to. */
const HUNTS: [fin: [number, number], from: [number, number], to: [number, number]][] = [
  [[-0.3, 0.92], [0.75, 0.8], [1.75, 0.8]],
  [[1.3, -1.25], [0, -1.2], [-0.98, -1.2]],
  [[-1.95, -1.35], [-1.95, -0.15], [-1.85, 0.75]],
];
/** The fin comes by once in this much of the plot's time and cuts along for a while. */
const HUNT_EVERY = 7;
const FIN_TIME = 4;
/** The shark leaps at the end of one pass in this many; on the others the fin swims on and sinks. */
const LEAP_ONE_IN = 3;
const LEAP_TIME = 1.3;
/** How deep its middle is when a leap starts, and how high above that it gets. */
const LEAP_DEEP = 0.32;
const LEAP_HIGH = 0.82;
/** The share of a leap at which its middle breaks the surface. */
const SURFACE = (1 - Math.sqrt(1 - LEAP_DEEP / LEAP_HIGH)) / 2;
/** The splash after it leaves the water and after it lands lasts this long. */
const SPLASH = 0.9;
const DROPS = 9;
const RIPPLE = new TorusGeometry(1, 0.09, 4, 20).rotateX(Math.PI / 2).scale(1, 0.4, 1);

export function SeaTerminal({ accent }: { accent: string }) {
  const motion = useMotion();
  const ship = useRef<Group>(null);
  const buoy = useRef<Group>(null);
  const oil = useRef<InstancedMesh>(null);
  const waves = useRef<InstancedMesh>(null);
  const shark = useRef<Group>(null);
  const stalk = useRef<Group>(null);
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
        dummy.position.set(-1.85 + ((i * 0.382) % 1) * 3.4 + q * 0.35, WATER + 0.003, -1.35 + ((i * 0.618) % 1) * 2.3);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.setScalar(Math.max(0.0001, Math.sin(Math.PI * q)));
        dummy.updateMatrix();
        w.setMatrixAt(i, dummy.matrix);
      }
      w.instanceMatrix.needsUpdate = true;
    }
    const since = t % HUNT_EVERY;
    const pass = Math.floor(t / HUNT_EVERY);
    const leaps = pass % LEAP_ONE_IN === LEAP_ONE_IN - 1;
    // one further on after each leap, so it leaps in a different place every time
    const [rise, from, to] = HUNTS[(pass + Math.floor(pass / LEAP_ONE_IN)) % HUNTS.length];
    if (stalk.current) {
      const end = leaps ? from : to;
      const f = since / (leaps ? FIN_TIME : FIN_TIME * 1.5);
      stalk.current.visible = f < 1;
      stalk.current.position.set(rise[0] + (end[0] - rise[0]) * f, WATER - 0.21 + 0.16 * Math.min(1, Math.sin(Math.PI * Math.min(1, f)) * 3), rise[1] + (end[1] - rise[1]) * f);
      stalk.current.rotation.y = -Math.atan2(end[1] - rise[1], end[0] - rise[0]) + wobble(Math.sin(t * 5)) * 0.08;
    }
    const leap = leaps ? since - FIN_TIME : -1;
    const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
    if (shark.current) {
      const f = leap / LEAP_TIME;
      shark.current.visible = f > 0 && f < 1;
      // up and over: it points the way it is going
      shark.current.position.set(from[0] + dx * f, WATER - LEAP_DEEP + LEAP_HIGH * 4 * f * (1 - f), from[1] + dz * f);
      shark.current.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(LEAP_HIGH * 4 * (1 - 2 * f), Math.hypot(dx, dz)), 'YZX');
    }
    [SURFACE, 1 - SURFACE].forEach((share, k) => {
      const age = (leap - share * LEAP_TIME) / SPLASH;
      const on = age > 0 && age < 1;
      const [x, z] = [from[0] + dx * share, from[1] + dz * share];
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, WATER + 0.006, z);
      dummy.scale.setScalar(on ? 0.06 + age * 0.15 : 0.0001);
      if (on) dummy.scale.y = 0.06 * (1 - age);
      dummy.updateMatrix();
      ripples.current?.setMatrixAt(k, dummy.matrix);
      for (let d = 0; d < DROPS; d++) {
        const a = (d / DROPS) * Math.PI * 2 + k;
        const h = (1 + (d % 3) * 0.25) * (0.95 * age - 1.3 * age * age);
        dummy.position.set(x + Math.cos(a) * age * 0.2, WATER + h, z + Math.sin(a) * age * 0.2);
        dummy.scale.setScalar(on && h > 0 ? 0.02 + (d % 2) * 0.01 : 0.0001);
        dummy.updateMatrix();
        drops.current?.setMatrixAt(k * DROPS + d, dummy.matrix);
      }
    });
    if (ripples.current) ripples.current.instanceMatrix.needsUpdate = true;
    if (drops.current) drops.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        <Box size={[SEA.w, 0.07, SEA.d]} at={[SEA.x, 0, SEA.z]} color="#e3d2a0" shadow={false} />
        <Box size={[SEA.w - 0.25, 0.05, SEA.d - 0.22]} at={[SEA.x, 0.05, SEA.z]} color="#2f8fc0" shadow={false} />
        <Box size={[SEA.w - 0.6, 0.012, SEA.d - 0.55]} at={[SEA.x, 0.09, SEA.z]} color="#3f9fd0" shadow={false} />
        {/* foam where the sea laps at the ship and the buoy */}
        <mesh geometry={SHIP_FOAM} material={mat(FOAM)} position={[SHIP[0], WATER + 0.004, SHIP[2]]} scale={[SHIP_SIZE, 1, SHIP_SIZE]} receiveShadow />
        <Cyl r={0.41 * BUOY_SIZE} h={0.008} at={[BUOY[0], WATER, BUOY[2]]} color={FOAM} shadow={false} />
        {/* the pipe that brings the oil ashore, to the black tank */}
        <Bend path={[[BUOY[0], 0.12, BUOY[2]], [BUOY[0], 0.12, -1.48], [-1.35, 0.5, -1.58], [-1.35, 0.5, -2.1]]} corner={0.14} r={0.06} color={CRUDE} shadow />
        <Bend path={HOSE} r={HOSE_R} color={ORANGE} />
        {BANDS.map((path, i) => (
          <Bend key={i} path={path} r={HOSE_R + 0.006} color={WHITE} />
        ))}
      </Static>
      <group ref={buoy} position={BUOY} scale={BUOY_SIZE}>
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
      <group ref={ship} position={SHIP} scale={SHIP_SIZE}>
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
          <Bend path={RISER} r={HOSE_R / SHIP_SIZE} color={ORANGE} />
          {/* a white band like the others, where the floating hose meets its last stretch */}
          <Bend path={JOINT} r={(HOSE_R + 0.008) / SHIP_SIZE} color={WHITE} />
          {/* bow: a mast with its light, and the winch the rope runs from */}
          <Cyl r={0.016} h={0.34} at={[-0.78, 0.36, 0]} color={WHITE} low shadow={false} />
          <Ball r={0.025} at={[-0.78, 0.71, 0]} color="#ffe08a" glow={0.8} shadow={false} />
          <Cyl r={0.05} h={0.14} at={[-0.9, 0.44, 0]} rot={[Math.PI / 2, 0, 0]} color={DARK} low center shadow={false} />
          <Bend path={LINE} r={0.014 / SHIP_SIZE} color="#e8dcc0" sides={6} />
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
      {/* all that shows of the shark until it leaps: its fin */}
      <group ref={stalk} visible={false}>
        <Static moving single cast={false}>
          <mesh geometry={BACK_FIN} material={mat(SHARK_GREY)} />
        </Static>
      </group>
      <group ref={shark} visible={false}>
        <Static moving single>
          <mesh geometry={SHARK_BACK} material={mat(SHARK_GREY)} />
          <mesh geometry={SHARK_BELLY} material={mat(WHITE)} />
          <mesh geometry={BACK_FIN} material={mat(SHARK_GREY)} position={[0, 0.03, 0]} />
          <mesh geometry={TAIL_FIN} material={mat(SHARK_GREY)} />
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh geometry={SIDE_FIN} material={mat(SHARK_GREY)} position={[0.02, -0.045, side * 0.07]} rotation={[side * (Math.PI / 2 + 0.35), 0, 0]} />
              <Ball r={0.013} at={[0.235, 0.026, side * 0.076]} color="#1d2429" shadow={false} />
              {[0.13, 0.155, 0.18].map((x) => (
                <Box key={x} size={[0.007, 0.06, 0.014]} at={[x, -0.02, side * 0.1]} color={DARK} shadow={false} />
              ))}
              <Box size={[0.075, 0.01, 0.014]} at={[0.24, -0.032, side * 0.069]} rot={[0, side * 0.46, 0.12]} color="#7c3038" shadow={false} />
            </group>
          ))}
        </Static>
      </group>
      <Many ref={ripples} args={[RIPPLE, mat(FOAM), 2]} frustumCulled={false} />
      <Many ref={drops} args={[GEO.ball, mat(FOAM), 2 * DROPS]} frustumCulled={false} />
      <Many ref={oil} args={[GEO.ball, mat(ORANGE), PULSES]} frustumCulled={false} />
      <Many ref={waves} args={[CURL, mat(FOAM), CURLS]} frustumCulled={false} />
    </>
  );
}
