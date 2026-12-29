import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ExtrudeGeometry, Shape, type Group } from 'three';
import { SITE_TIERS, type Makes } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { Transporter, Workers, type Lane } from '../agents';
import { wobble } from '../calm';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Box, Cyl, mat } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { Fleet, paints, Product } from './products';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { AUTO, yardSpots } from './siteFootprints';
import { TOWER_FLOOR_H, towerFloors, towerHeight } from './sitePlan';
import type { ArchetypeProps } from './types';

/*
 * Automobile plant on the shared plan (see shared.tsx): origin at the lot's
 * back corner, rows growing toward the camera. It shows what the company really
 * makes: cars, motorbikes, tractors or trucks (`makes` in companies.ts).
 *
 * The first six rows follow the work from left to right:
 *
 *   back edge       the body hall, the paint shop (level 6), the final assembly
 *                   hall (level 2), then the glass tower the finished vehicles
 *                   are stored in, beside the road
 *   in front        the assembly line, past all of them, into the tower's foot
 *   front row       parts for the start of the line, then new vehicles waiting
 *                   next to the transporters; all low, so the line stays in view
 *
 * Behind them come more halls, a round showroom (tier 2) and a test track
 * (tier 3).
 *
 * Activity sets the line, the robots, the lift, the test drivers, the lit
 * windows and the transporters. Decline shuts the newest hall; struggling
 * leaves the first hall, with unsold vehicles under dust sheets and weeds.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on an automobile site. */
const TALL_TOWER = 0;
const PAINT_SHOP = 1;
const ROOF_LOUNGE = 2;

const HALL_SLOT = [-1, 0, 1, 3];
const WALL = '#e9ebea';
const CONCRETE = '#a7a9a6';
const ASPHALT = '#5d6268';
const GLASS = '#bfe0ee';

const LANES: Lane[][] = [
  [
    [11.15, 3.6, 11.15, 5.8],
    [1.2, 4.36, 10.6, 4.36],
  ],
  [
    [11.15, 6.6, 11.15, 9.6],
    [5.2, 6.6, 10.4, 6.6],
  ],
  [
    [11.15, 10.4, 11.15, 13.6],
    [6.3, 12.2, 10.6, 12.2],
  ],
];

const hallSlot = (index: number, crane: [number, number]): SlotDesign => {
  const { at, w, d, h } = AUTO.halls[index];
  return {
    at: [at[0], at[1]],
    w,
    d,
    h: h + 0.6,
    crane,
    built: (p) => <Hall index={index} {...p} />,
    partial: () => (
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.15, d]} color={CONCRETE} />
          {[-0.42, -0.14, 0.14, 0.42].map((f) => (
            <Box key={f} size={[0.12, h, d - 0.2]} at={[f * w, 0.15, 0]} color="#7c847f" />
          ))}
        </Static>
      </group>
    ),
  };
};

const SLOTS: SlotDesign[] = [
  hallSlot(1, [6.9, 2.95]),
  hallSlot(2, [5.1, 7.2]),
  {
    at: [AUTO.showroom.at[0], AUTO.showroom.at[1]],
    w: AUTO.showroom.r * 2,
    d: AUTO.showroom.r * 2,
    h: 1.5,
    crane: [4.7, 9.4],
    built: (p) => <Showroom {...p} />,
    partial: () => (
      <group position={[AUTO.showroom.at[0], 0, AUTO.showroom.at[1]]}>
        <Static>
          <Cyl r={AUTO.showroom.r} h={0.14} color={CONCRETE} />
          <ShowroomPosts />
        </Static>
      </group>
    ),
  },
  hallSlot(3, [5.95, 10.3]),
  {
    at: [AUTO.track.at[0], AUTO.track.at[1]],
    w: AUTO.track.w,
    d: AUTO.track.d,
    h: 0.5,
    crane: [5.95, 13.4],
    built: (p) => <TestTrack {...p} />,
    partial: () => (
      <group position={[AUTO.track.at[0], 0, AUTO.track.at[1]]}>
        <Static>
          <Oval r={AUTO.track.d / 2} h={0.06} color="#b79a6c" />
        </Static>
      </group>
    ),
  },
  {
    at: [AUTO.yards[1].at[0], AUTO.yards[1].at[1]],
    w: AUTO.yards[1].w,
    d: AUTO.yards[1].d,
    h: 0.7,
    crane: [10.95, 12.3],
    built: (p) => <Yard index={1} {...p} />,
    partial: () => <YardGround index={1} />,
  },
];

export function AutoPlant(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier, makes = 'cars' } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { tower, paintShop } = AUTO;
  const full = towerHeight(scale, true);
  return (
    <group>
      <VehicleTower floors={towerFloors(scale, upgradeDone(props, TALL_TOWER))} accent={accent} makes={makes} seed={seed} crowned={upgradeDone(props, ROOF_LOUNGE)} running={h > 0} />
      <Hall index={0} {...props} />
      <AssemblyLine accent={accent} makes={makes} max={h <= 0 ? 2 : h === 1 ? 4 : LINE_SPOTS} />
      {upgradeDone(props, PAINT_SHOP) && <PaintShop accent={accent} />}
      <Parts accent={accent} makes={makes} />
      <Yard index={0} {...props} />

      <UpgradeSite state={props.upgrades[TALL_TOWER]} at={[tower.at[0], tower.at[1]]} w={tower.w + 0.2} d={tower.w + 0.2} h={full} />
      <UpgradeSite state={props.upgrades[PAINT_SHOP]} at={[paintShop.at[0], paintShop.at[1]]} w={paintShop.w} d={paintShop.d} h={1.8} />
      <UpgradeSite state={props.upgrades[ROOF_LOUNGE]} at={[tower.at[0], tower.at[1]]} w={tower.w + 0.2} d={tower.w + 0.2} h={full + 1.4} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => <Transporter cab={i % 2 === 0 ? accent : '#f4f4f2'} makes={makes} paint={paints(accent)} />} />

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.auto[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── the vehicle tower ────────────────────────────────────────────────────────

const HALF = AUTO.tower.w / 2;
/** The lift's shaft takes this much of the corner facing the camera. */
const SHAFT = 0.95;

/** Open floors with a vehicle on each of the two sides the camera sees, one floor more for each step of size, and a lift in the front corner. */
function VehicleTower({ floors, accent, makes, seed, crowned, running }: { floors: number; accent: string; makes: Makes; seed: number; crowned: boolean; running: boolean }) {
  const motion = useMotion();
  const lift = useRef<Group>(null);
  const top = 0.2 + floors * TOWER_FLOOR_H;
  const colors = paints(accent);
  const inner = HALF - SHAFT;
  useFrame(() => {
    if (lift.current) {
      // from floor to floor and back: a stop at each, longer than the ride
      const p = running ? (motion.t * 0.45) % (2 * (floors - 1)) : 0;
      const at = p < floors - 1 ? p : 2 * (floors - 1) - p;
      const f = at % 1;
      const ride = Math.min(1, Math.max(0, (f - 0.3) / 0.4));
      lift.current.position.y = 0.2 + (Math.floor(at) + ride * ride * (3 - 2 * ride)) * TOWER_FLOOR_H;
    }
  });
  return (
    <group position={[AUTO.tower.at[0], 0, AUTO.tower.at[1]]}>
      <Static>
        <Box size={[AUTO.tower.w, 0.2, AUTO.tower.w]} color={CONCRETE} />
        {/* glass at the back, which the vehicles stand out against */}
        <Box size={[0.08, top - 0.2, AUTO.tower.w]} at={[-HALF + 0.04, 0.2, 0]} color="#8fb9cc" />
        <Box size={[AUTO.tower.w, top - 0.2, 0.08]} at={[0, 0.2, -HALF + 0.04]} color="#9cc5d6" />
        {[
          [HALF - 0.06, -HALF + 0.06],
          [-HALF + 0.06, HALF - 0.06],
          [HALF - 0.06, inner],
          [inner, HALF - 0.06],
          [HALF - 0.05, HALF - 0.05],
        ].map(([x, z]) => (
          <Box key={`${x}${z}`} size={[0.09, top - 0.2, 0.09]} at={[x, 0.2, z]} color="#dfe5e8" />
        ))}
        {Array.from({ length: floors }, (_, i) => {
          const y = 0.2 + i * TOWER_FLOOR_H;
          const bikes = makes === 'bikes' ? [-0.24, 0.24] : [0];
          return (
            <group key={i} position={[0, y, 0]}>
              {/* the floors cast no shadow: the vehicles under them would be too dark to see */}
              {i > 0 && (
                <>
                  <Box size={[HALF + inner, 0.07, AUTO.tower.w]} at={[(inner - HALF) / 2, -0.07, 0]} color="#eef1f1" shadow={false} />
                  <Box size={[SHAFT, 0.07, HALF + inner]} at={[HALF - SHAFT / 2, -0.07, (inner - HALF) / 2]} color="#eef1f1" shadow={false} />
                  <Box size={[HALF + inner, 0.12, 0.05]} at={[(inner - HALF) / 2, -0.1, HALF]} color={accent} shadow={false} />
                  <Box size={[0.05, 0.12, HALF + inner]} at={[HALF, -0.1, (inner - HALF) / 2]} color={accent} shadow={false} />
                </>
              )}
              {/* now and then a space is free */}
              {(i * 5 + seed) % 6 !== 1 && bikes.map((dz) => <Product key={`a${dz}`} kind={makes} color={colors[(i * 3 + seed + (dz > 0 ? 1 : 0)) % 7]} at={[-0.42, 0, 0.86 + dz * 0.8]} size={0.92} />)}
              {(i * 7 + seed) % 6 !== 4 && bikes.map((dx) => <Product key={`b${dx}`} kind={makes} color={colors[(i * 2 + seed + 3 + (dx > 0 ? 1 : 0)) % 7]} at={[0.86 + dx * 0.8, 0, -0.42]} yaw={-Math.PI / 2} size={0.92} />)}
            </group>
          );
        })}
        <Box size={[AUTO.tower.w + 0.2, 0.16, AUTO.tower.w + 0.2]} at={[0, top, 0]} color="#dfe5e8" />
        <Box size={[AUTO.tower.w + 0.24, 0.1, AUTO.tower.w + 0.24]} at={[0, top + 0.03, 0]} color={accent} shadow={false} />
        {crowned ? <RoofLounge y={top + 0.16} accent={accent} lit={running} /> : <Box size={[1, 0.35, 1]} at={[-0.5, top + 0.16, -0.5]} color="#b9c2c6" />}
      </Static>
      <group ref={lift} position={[HALF - SHAFT / 2 - 0.02, 0.2, HALF - SHAFT / 2 - 0.02]}>
        <Static moving single>
          <Box size={[SHAFT - 0.16, 0.07, SHAFT - 0.16]} color="#f2b632" />
          <Product kind={makes} color={accent} at={[0, 0.07, 0]} yaw={-Math.PI / 4} size={0.82} />
        </Static>
      </group>
    </group>
  );
}

/** The level-10 upgrade: a glass storey set back from the tower's edge, under a thin roof in the company's color, with a railing round the terrace. */
function RoofLounge({ y, accent, lit }: { y: number; accent: string; lit: boolean }) {
  const w = AUTO.tower.w - 0.8;
  const edge = AUTO.tower.w / 2;
  return (
    <group position={[0, y, 0]}>
      <Box size={[w, 0.62, w]} color={lit ? '#f3df9a' : '#5b6068'} />
      {[-1, -1 / 3, 1 / 3, 1].map((k) => (
        <group key={k}>
          <Box size={[0.06, 0.62, 0.06]} at={[(k * w) / 2, 0, w / 2]} color="#dfe5e8" shadow={false} />
          <Box size={[0.06, 0.62, 0.06]} at={[w / 2, 0, (k * w) / 2]} color="#dfe5e8" shadow={false} />
        </group>
      ))}
      <Box size={[w + 0.36, 0.12, w + 0.36]} at={[0, 0.62, 0]} color={accent} />
      <Box size={[w - 0.1, 0.1, w - 0.1]} at={[0, 0.74, 0]} color="#dfe5e8" shadow={false} />
      <Box size={[edge * 2, 0.05, 0.04]} at={[0, 0.2, edge]} color="#f4f4f2" shadow={false} />
      <Box size={[0.04, 0.05, edge * 2]} at={[edge, 0.2, 0]} color="#f4f4f2" shadow={false} />
      {[-1, 0, 1].map((k) => (
        <group key={k}>
          <Box size={[0.04, 0.22, 0.04]} at={[k * edge, 0, edge]} color="#f4f4f2" shadow={false} />
          <Box size={[0.04, 0.22, 0.04]} at={[edge, 0, k * edge]} color="#f4f4f2" shadow={false} />
        </group>
      ))}
    </group>
  );
}

// ── halls ────────────────────────────────────────────────────────────────────

/** One tooth of a factory roof: glass upright on the +x side, sloping down behind it. One unit each way, standing on its base, centred on z. */
const TOOTH = (() => {
  const s = new Shape();
  s.moveTo(-0.5, 0);
  s.lineTo(0.5, 0);
  s.lineTo(0.5, 1);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
})();

/** A hall in build order, under a sawtooth roof. The newest are shut down first when health falls. */
function Hall({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const { at, w, d, h, teeth } = AUTO.halls[index];
  const built = HALL_SLOT.filter((s) => s < 0 || isBuilt(slots as SlotState[], s)).length;
  const running = index < runningCount(HEALTH.indexOf(health), built);
  const step = w / teeth;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={running ? WALL : '#aeaba6'} />
        <Box size={[w + 0.06, 0.14, d + 0.06]} at={[0, h - 0.14, 0]} color={running ? accent : '#83868a'} shadow={false} />
        {Array.from({ length: teeth }, (_, i) => (
          <group key={i} position={[-w / 2 + step * (i + 0.5), h, 0]}>
            <mesh geometry={TOOTH} material={mat(running ? '#8b98a1' : '#7d7f82')} scale={[step, 0.5, d]} castShadow receiveShadow />
            <Box size={[0.03, 0.34, d - 0.16]} at={[step / 2, 0.08, 0]} color={running ? GLASS : '#5b6068'} shadow={false} />
          </group>
        ))}
        {!running && (
          <group position={[-w / 2 + 0.5, 0, d / 2 + 0.12]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={w} d={d} floors={1} floorHeight={h * 0.72} baseHeight={h * 0.25} cols={teeth} seed={seed + index} closed={!running} />
    </group>
  );
}

/** The level-6 upgrade: a paint shop with its extractor chimney and a drum of each color. */
function PaintShop({ accent }: { accent: string }) {
  const { at, w, d } = AUTO.paintShop;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 1.25, d - 0.6]} at={[0, 0, -0.3]} color="#f3f1ea" />
        <Box size={[w + 0.08, 0.14, d - 0.52]} at={[0, 1.25, -0.3]} color={accent} />
        <Cyl r={0.24} h={1.7} at={[-0.3, 1.39, -0.6]} color="#b9c2c6" />
        <Cyl r={0.27} h={0.18} at={[-0.3, 2.85, -0.6]} color={accent} shadow={false} />
        {['#e0483c', '#f2c12e', '#3f86d6'].map((c, i) => (
          <Cyl key={c} r={0.2} h={0.55} at={[-0.45 + i * 0.45, 0, 0.72]} color={c} />
        ))}
        {[0, 1, 2].map((i) => (
          <Cyl key={i} r={0.205} h={0.07} at={[-0.45 + i * 0.45, 0.24, 0.72]} color="#ffffff" shadow={false} />
        ))}
      </Static>
    </group>
  );
}

// ── the assembly line ────────────────────────────────────────────────────────

const LINE_SPOTS = 6;
const BARE = '#a9b0b5';
const BELT_Y = 0.24;

/** Bodies come out of the first booth in bare metal, pass the welding robots, leave the paint booth in color and end in the booth at the tower's foot. */
function AssemblyLine({ accent, makes, max }: { accent: string; makes: Makes; max: number }) {
  const motion = useMotion();
  const { z, w, booths, boothW } = AUTO.line;
  const [from, paint, to] = booths;
  const colors = useMemo(() => paints(accent), [accent]);
  const length = to - from;
  return (
    <>
      <Static>
        <Box size={[length, 0.1, w]} at={[(from + to) / 2, BELT_Y - 0.1, z]} color="#4b4f52" />
        <Box size={[length, 0.06, 0.05]} at={[(from + to) / 2, BELT_Y - 0.05, z + w / 2]} color="#f2b632" shadow={false} />
        {[0.2, 0.4, 0.6, 0.8].map((f) => (
          <Box key={f} size={[0.08, BELT_Y - 0.1, w - 0.1]} at={[from + length * f, 0, z]} color="#7c847f" shadow={false} />
        ))}
        {booths.map((x, i) => (
          <group key={x} position={[x, 0, z]}>
            <Box size={[boothW, 1.0, 0.86]} color={i === 1 ? accent : '#d3d9db'} />
            <Box size={[boothW + 0.08, 0.1, 0.94]} at={[0, 1.0, 0]} color={i === 1 ? '#f4f4f2' : accent} />
            <Box size={[0.03, 0.66, w]} at={[boothW / 2, BELT_Y - 0.06, 0]} color="#3f4548" shadow={false} />
          </group>
        ))}
      </Static>
      <Fleet
        kind={makes}
        max={max}
        cast={false}
        place={(o, i) => {
          if (i >= agentCount(motion, max, 2)) return null;
          const lap = motion.t * 0.06 + i / LINE_SPOTS;
          const x = from + (lap % 1) * length;
          o.position.set(x, BELT_Y, z);
          o.scale.setScalar(0.88);
          return x < paint ? BARE : colors[(Math.floor(lap) + i * 2) % colors.length];
        }}
      />
      {AUTO.robots.x.map((x, i) => (
        <Robot key={x} x={x} phase={i * 0.45} />
      ))}
    </>
  );
}

/** An orange robot arm dipping over the line, with a spark at its tip while it welds. */
function Robot({ x, phase }: { x: number; phase: number }) {
  const motion = useMotion();
  const base = useRef<Group>(null);
  const arm = useRef<Group>(null);
  const spark = useRef<Group>(null);
  useFrame(() => {
    const p = (motion.t * 0.35 + phase) % 1;
    const dip = Math.max(0, Math.sin(p * Math.PI * 2));
    if (base.current) base.current.rotation.y = Math.sin(p * Math.PI * 2 + 1) * 0.35;
    if (arm.current) arm.current.rotation.x = 0.15 + dip * 0.4;
    if (spark.current) spark.current.scale.setScalar(dip > 0.75 && motion.speed > 0.05 ? 1 + wobble(Math.sin(motion.t * 60)) * 0.4 : 0.0001);
  });
  return (
    <group position={[x, 0, AUTO.robots.z]}>
      <Static>
        <Cyl r={0.17} h={0.35} color="#4c4f56" />
      </Static>
      <group ref={base} position={[0, 0.35, 0]}>
        <Static moving single>
          <Box size={[0.16, 0.85, 0.16]} color="#f08a24" />
        </Static>
        <group ref={arm} position={[0, 0.82, 0]}>
          <Static moving single>
            <Box size={[0.13, 0.13, 0.72]} at={[0, -0.03, 0.3]} color="#f08a24" />
            <Box size={[0.07, 0.24, 0.07]} at={[0, -0.24, 0.62]} color="#4c4f56" />
          </Static>
          <group ref={spark} position={[0, -0.26, 0.62]}>
            <Static moving>
              <Box size={[0.16, 0.16, 0.16]} at={[0, -0.08, 0]} rot={[0.7, 0.3, 0.7]} color="#fff3a0" glow={1.4} shadow={false} />
            </Static>
          </group>
        </group>
      </group>
    </group>
  );
}

// ── the yards, the showroom and the test track ───────────────────────────────

/** What the line is fed with, next to where it starts: stacks of tyres, rolls of sheet steel and crates. Kept low, so the line shows over it. */
function Parts({ accent, makes }: { accent: string; makes: Makes }) {
  const { at, w, d } = AUTO.parts;
  const tyre = makes === 'tractors' ? 0.27 : 0.21;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#b6b4aa" shadow={false} />
        {[-1.75, -1.2, -0.65].flatMap((x, i) =>
          [-0.28, 0.28].map((z, k) => (
            <group key={`${x}${z}`} position={[x, 0.05, z]}>
              {Array.from({ length: 2 + ((i + k) % 2) }, (_, n) => (
                <Cyl key={n} r={tyre} h={0.13} at={[0, n * 0.14, 0]} color="#2c2c34" />
              ))}
              <Cyl r={tyre * 0.5} h={0.02} at={[0, (2 + ((i + k) % 2)) * 0.14 - 0.01, 0]} color="#8d959b" shadow={false} />
            </group>
          )),
        )}
        {[0.05, 0.62].map((x) => (
          <group key={x} position={[x, 0.31, 0]}>
            <Cyl r={0.26} h={0.72} rot={[Math.PI / 2, 0, 0]} color="#c3cad0" center />
            <Cyl r={0.1} h={0.74} rot={[Math.PI / 2, 0, 0]} color="#5b6068" center shadow={false} />
          </group>
        ))}
        {[
          [1.25, -0.26, 0.34],
          [1.25, 0.28, 0.26],
          [1.76, 0, 0.42],
        ].map(([x, z, h], i) => (
          <group key={i} position={[x, 0.05, z]}>
            <Box size={[0.44, h, 0.44]} color="#b98a55" />
            <Box size={[0.46, 0.06, 0.12]} at={[0, h - 0.05, 0]} color={accent} shadow={false} />
          </group>
        ))}
      </Static>
    </group>
  );
}

function YardGround({ index }: { index: number }) {
  const { at, w, d } = AUTO.yards[index];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color={ASPHALT} shadow={false} />
        {Array.from({ length: 6 }, (_, i) => (
          <Box key={i} size={[0.05, 0.02, d - 0.2]} at={[-w / 2 + 0.03 + ((w - 0.06) / 5) * i, 0.05, 0]} color="#f4f4f2" shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** A row of new vehicles, noses to the camera. A struggling company can't sell them, so they stand under dust sheets. */
function Yard({ index, accent, seed, health, makes = 'cars' }: ArchetypeProps & { index: number }) {
  const unsold = HEALTH.indexOf(health) <= 0;
  const bikes = makes === 'bikes';
  const colors = paints(accent);
  return (
    <>
      <YardGround index={index} />
      <Static>
        {yardSpots(index, bikes).map(([x, z], i) =>
          unsold ? (
            <group key={i} position={[x, 0.05, z]}>
              <Box size={[bikes ? 0.3 : 0.56, 0.32, 1.02]} color="#b5b0a2" rounded={0.06} />
              <Box size={[bikes ? 0.22 : 0.44, 0.24, 0.56]} at={[0, 0.3, -0.06]} color="#bdb8aa" rounded={0.06} />
            </group>
          ) : (
            <Product key={i} kind={makes} color={colors[(i + seed + index * 2) % 7]} at={[x, 0.05, z]} yaw={-Math.PI / 2} />
          ),
        )}
      </Static>
    </>
  );
}

function ShowroomPosts() {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        return <Box key={i} size={[0.09, 0.95, 0.09]} at={[Math.cos(a) * 1.28, 0.14, Math.sin(a) * 1.28]} color="#f4f4f2" />;
      })}
    </>
  );
}

/** A round glass showroom with the latest model turning on its roof; dark, with the model gone, when the company struggles. */
function Showroom({ accent, health, makes = 'cars' }: ArchetypeProps) {
  const motion = useMotion();
  const stand = useRef<Group>(null);
  const open = HEALTH.indexOf(health) > 0;
  const { at, r } = AUTO.showroom;
  useFrame(() => {
    if (stand.current) stand.current.rotation.y = wobble(motion.t * 0.4);
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Cyl r={r} h={0.14} color="#d3d0c6" />
        <Cyl r={1.2} h={0.95} at={[0, 0.14, 0]} color={open ? '#a9d8ea' : '#5b6068'} glow={open ? 0.12 : 0} />
        <ShowroomPosts />
        <Cyl r={1.42} h={0.14} at={[0, 1.09, 0]} color="#f4f4f2" />
        <Cyl r={1.45} h={0.08} at={[0, 1.12, 0]} color={open ? accent : '#83868a'} shadow={false} />
        <Cyl r={0.85} h={0.1} at={[0, 1.23, 0]} color="#c3cad0" />
      </Static>
      {open && (
        <group ref={stand} position={[0, 1.33, 0]}>
          <Static moving single>
            <Product kind={makes} color={accent} size={1.45} />
          </Static>
        </group>
      )}
    </group>
  );
}

const STRAIGHT = AUTO.track.w - AUTO.track.d;

/** A flat oval as long as the track, `r` out from the line down its middle. */
function Oval({ r, h, y = 0, color }: { r: number; h: number; y?: number; color: string }) {
  return (
    <>
      <Box size={[STRAIGHT, h, r * 2]} at={[0, y, 0]} color={color} shadow={false} />
      {[-1, 1].map((s) => (
        <Cyl key={s} r={r} h={h} at={[(s * STRAIGHT) / 2, y, 0]} color={color} shadow={false} />
      ))}
    </>
  );
}

const DRIVERS = 3;
const LAP = 2 * STRAIGHT + 2 * Math.PI * AUTO.track.lane;

/** A test track with a chequered line, and up to three new vehicles lapping it. */
function TestTrack({ accent, health, makes = 'cars' }: ArchetypeProps) {
  const motion = useMotion();
  const { at, d, lane } = AUTO.track;
  const used = HEALTH.indexOf(health) > 0;
  const colors = [accent, '#f4f4f2', '#e9b93a'];
  const straight = STRAIGHT / 2;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Oval r={d / 2} h={0.05} color="#f4f4f2" />
        <Oval r={d / 2 - 0.07} h={0.06} color={ASPHALT} />
        <Oval r={0.84} h={0.08} color="#f4f4f2" />
        <Oval r={0.77} h={0.1} color={used ? '#7cbf52' : '#b3a765'} />
        {/* red blocks on the outer edge of the bends */}
        {[-1, 1].flatMap((s) =>
          [-3, -2, -1, 0, 1, 2, 3].map((k) => {
            const a = k * 0.42 + (s < 0 ? Math.PI : 0);
            return <Box key={`${s}${k}`} size={[0.1, 0.09, 0.3]} at={[s * straight + Math.cos(a) * 1.54, 0, Math.sin(a) * 1.54]} rot={[0, -a, 0]} color="#e0483c" shadow={false} />;
          }),
        )}
        {Array.from({ length: 8 }, (_, i) => (
          <Box key={i} size={[0.09, 0.02, 0.17]} at={[0.09 * (i % 2), 0.055, 0.92 + Math.floor(i / 2) * 0.17]} color="#f4f4f2" shadow={false} />
        ))}
        {[-0.5, 0, 0.5].map((x, i) => (
          <group key={x} position={[x, 0.1, 0]}>
            <Cyl r={0.03} h={0.95} color="#e4e7e8" low shadow={false} />
            <Box size={[0.32, 0.2, 0.03]} at={[0.17, 0.72, 0]} color={i === 1 ? '#f4f4f2' : accent} shadow={false} />
          </group>
        ))}
      </Static>
      {used && (
        <Fleet
          kind={makes === 'bikes' ? 'bikeRidden' : makes}
          max={DRIVERS}
          place={(o, i) => {
            if (i >= agentCount(motion, DRIVERS, 1)) return null;
            let s = (motion.t * 1.5 + (i * LAP) / DRIVERS) % LAP;
            const half = Math.PI * lane;
            // along the front, round the right-hand bend, back along the far side, round the left
            if (s < STRAIGHT) {
              o.position.set(-straight + s, 0.06, lane);
            } else if ((s -= STRAIGHT) < half) {
              const a = Math.PI / 2 - s / lane;
              o.position.set(straight + Math.cos(a) * lane, 0.06, Math.sin(a) * lane);
              o.rotation.y = s / lane;
            } else if ((s -= half) < STRAIGHT) {
              o.position.set(straight - s, 0.06, -lane);
              o.rotation.y = Math.PI;
            } else {
              s -= STRAIGHT;
              const a = -Math.PI / 2 - s / lane;
              o.position.set(-straight + Math.cos(a) * lane, 0.06, Math.sin(a) * lane);
              o.rotation.y = Math.PI + s / lane;
            }
            o.scale.setScalar(0.72);
            return colors[i];
          }}
        />
      )}
    </group>
  );
}
