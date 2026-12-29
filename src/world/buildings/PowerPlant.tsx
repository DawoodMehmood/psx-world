import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { LatheGeometry, Object3D, Vector2, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { CoalTruck, Workers, type Lane } from '../agents';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Blob, Box, Cone, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { POWER } from './siteFootprints';
import { coolingTowerBands, coolingTowerHeight, PYLON_BASE, PYLON_H, stackHeight } from './sitePlan';
import type { ArchetypeProps } from './types';
import { Many } from '../movers';

/*
 * Power station on the shared plan (see shared.tsx): origin at the lot's back
 * corner, rows growing toward the camera.
 *
 *   back corner     the first cooling tower
 *   back edge       boiler house with its stack, then the switchyard and a pylon
 *   back-left edge  the other two cooling towers (tiers 2 and 3)
 *   front of rows   generator halls: two in row 1, one more in each later row
 *   the middle      a coal heap (tier 2) and a solar field (tier 3)
 *
 * Activity sets the steam, the generators' pace, the lit windows, the coal
 * trucks and the sparks on the lines. Decline shuts the newest hall and lets
 * cooling towers go cold; struggling leaves one of each, and weeds.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a power site. */
const TALL_STACK = 0;
const SECOND_LINE = 1;
const CONTROL_ROOM = 2;

const HALL_SLOT = [-1, 0, 2, 3];
const TOWER_SLOT = [-1, 1, 4];
const { w: HALL_W, d: HALL_D, h: HALL_H } = POWER.hall;
/** The later cooling towers are a little shorter than the first. */
const LATER_TOWER = 0.86;

const LANES: Lane[][] = [
  [
    [11.1, 1.7, 11.1, 5.6],
    [1.6, 5.85, 10.6, 5.85],
  ],
  [
    [11.15, 6.4, 11.15, 9.6],
    [4.0, 9.7, 10.4, 9.7],
  ],
  [
    [10.7, 10.4, 10.7, 13.6],
    [4.0, 13.85, 10.4, 13.85],
  ],
];

const hallSlot = (index: number, crane: [number, number]): SlotDesign => {
  const [x, z] = POWER.halls[index];
  return {
    at: [x, z],
    w: HALL_W,
    d: HALL_D,
    h: HALL_H,
    crane,
    built: (p) => <Hall index={index} {...p} />,
    partial: () => (
      <group position={[x, 0, z]}>
        <Static>
          <Box size={[HALL_W, 0.15, HALL_D]} color="#9aa1a5" />
          {[-1.5, -0.5, 0.5, 1.5].map((dx) => (
            <Box key={dx} size={[0.12, 1.0, HALL_D - 0.2]} at={[dx, 0.15, 0]} color="#6f7a82" />
          ))}
        </Static>
      </group>
    ),
  };
};

const towerSlot = (index: number, crane: [number, number]): SlotDesign => {
  const { at, r } = POWER.towers[index];
  return {
    at: [at[0], at[1]],
    w: r * 2,
    d: r * 2,
    h: 3.8,
    crane,
    built: (p) => <Tower index={index} {...p} />,
    partial: () => (
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Cyl r={r} h={0.2} color="#9aa1a5" />
          <Cyl r={r * 0.9} h={1.3} at={[0, 0.2, 0]} color="#d5d3cb" />
        </Static>
      </group>
    ),
  };
};

const SLOTS: SlotDesign[] = [
  hallSlot(1, [9.9, 4.2]),
  towerSlot(1, [3.9, 6.7]),
  hallSlot(2, [6.0, 6.8]),
  hallSlot(3, [6.0, 10.8]),
  towerSlot(2, [3.7, 10.2]),
  {
    at: [POWER.solar.at[0], POWER.solar.at[1]],
    w: POWER.solar.w,
    d: POWER.solar.d,
    h: 0.9,
    crane: [6.0, 10.2],
    built: () => <SolarField />,
    partial: () => <SolarField bare />,
  },
];

/** How many of the units that take these slots stand on the site. */
const standing = (slots: SlotState[], of: number[]) => of.filter((s) => s < 0 || isBuilt(slots, s)).length;

export function PowerPlant(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const bigYard = upgradeDone(props, SECOND_LINE);
  const control = upgradeDone(props, CONTROL_ROOM);
  const { boiler, switchyard, stack, turbine } = POWER;
  return (
    <group>
      <Tower index={0} {...props} />
      <BoilerHouse accent={accent} control={control} dark={h <= 0} />
      <Stack scale={scale} tall={upgradeDone(props, TALL_STACK)} />
      <Switchyard accent={accent} big={bigYard} />
      <Pylon at={[POWER.pylons[0][0], POWER.pylons[0][1]]} lower={bigYard} />
      {bigYard && <Pylon at={[POWER.pylons[1][0], POWER.pylons[1][1]]} lower />}
      <PowerLine across={bigYard} />
      {control && <WindTurbine at={[turbine.at[0], turbine.at[1]]} height={6.6} blade={1.7} accent={accent} />}

      <UpgradeSite state={props.upgrades[TALL_STACK]} at={[stack.at[0], stack.at[1]]} w={1.1} d={1.1} h={stackHeight(scale, false) - 0.3} />
      <UpgradeSite state={props.upgrades[SECOND_LINE]} at={[switchyard.at[0], switchyard.at[1]]} w={switchyard.w} d={switchyard.d} h={1.6} />
      <UpgradeSite state={props.upgrades[CONTROL_ROOM]} at={[boiler.at[0], boiler.at[1]]} w={2.3} d={2.1} h={2.9} />

      <Hall index={0} {...props} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => <CoalTruck cab={i % 2 === 0 ? accent : '#f2b632'} />} />

      {tier >= 2 && <CoalHeap />}
      {tier >= 2 && <CoalBelt accent={accent} />}
      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.power[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── cooling towers ───────────────────────────────────────────────────────────

/** A cooling tower's outline, [radius, height], both as shares of its base radius and height. */
const TOWER_PROFILE: [number, number][] = [
  [1, 0],
  [0.84, 0.25],
  [0.7, 0.55],
  [0.66, 0.75],
  [0.74, 1],
];
/** As many sides as the kit's cylinder, so the bands lie flat on it. */
const TOWER = new LatheGeometry(TOWER_PROFILE.map(([r, y]) => new Vector2(r, y)), 18);

/** The tower's radius at a share of its height. */
function towerRadius(f: number): number {
  const i = Math.max(1, TOWER_PROFILE.findIndex(([, y]) => y >= f));
  const [[r0, y0], [r1, y1]] = [TOWER_PROFILE[i - 1], TOWER_PROFILE[i]];
  return r0 + ((r1 - r0) * (f - y0)) / (y1 - y0);
}

/** One cooling tower in build order. The newest go cold first when health falls. */
function Tower({ index, scale, accent, health, slots }: ArchetypeProps & { index: number }) {
  const { at, r } = POWER.towers[index];
  const height = coolingTowerHeight(scale) * (index ? LATER_TOWER : 1);
  const bands = coolingTowerBands(scale);
  const warm = index < runningCount(HEALTH.indexOf(health), standing(slots, TOWER_SLOT));
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Cyl r={r} h={0.16} color="#8f979b" />
        <mesh geometry={TOWER} material={mat('#e9e6dd')} position={[0, 0.14, 0]} scale={[r, height, r]} castShadow receiveShadow />
        {/* the dark mouth, just inside the rim */}
        <Cyl r={r * 0.7} h={0.04} at={[0, 0.08 + height, 0]} color="#5d666c" shadow={false} />
        {/* one band in the company's color for each step of its size */}
        {Array.from({ length: bands }, (_, i) => {
          const f = 0.92 - i * 0.1;
          return <Cyl key={i} r={r * towerRadius(f) + 0.045} h={height * 0.045} at={[0, 0.14 + height * f, 0]} color={accent} shadow={false} />;
        })}
      </Static>
      {warm && <Steam y={height + 0.1} r={r * 0.6} />}
    </group>
  );
}

const PUFFS = 6;
const dummy = new Object3D();

/** Steam from a cooling tower: more of it, rising faster, with Activity; it stops in a power cut. */
function Steam({ y, r }: { y: number; r: number }) {
  const motion = useMotion();
  const mesh = useRef<InstancedMesh>(null);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const amount = (0.45 + motion.intensity * 0.75) * (1 - motion.blackout);
    for (let i = 0; i < PUFFS; i++) {
      const p = (motion.t * 0.14 + i / PUFFS) % 1;
      dummy.position.set(p * p * 1.3 + Math.sin(i * 2.4) * r * 0.35, y + p * 2.6 * amount, Math.cos(i * 2.4) * r * 0.35 - p * 0.5);
      dummy.scale.setScalar(Math.max(0.001, r * (0.55 + p * 0.6) * amount * Math.sin(Math.PI * Math.min(1, 0.15 + p * 0.85))));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <Many ref={mesh} args={[GEO.blob, mat('#f7f8f8', 0.12), PUFFS]} frustumCulled={false} />;
}

// ── generator halls ──────────────────────────────────────────────────────────

/** One generator hall in build order: lit windows and a turning roof fan while it runs. The newest are shut down first when health falls. */
function Hall({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const [x, z] = POWER.halls[index];
  const running = index < runningCount(HEALTH.indexOf(health), standing(slots, HALL_SLOT));
  return (
    <group position={[x, 0, z]}>
      <Static>
        <Box size={[HALL_W, HALL_H, HALL_D]} color={running ? '#dfe3e2' : '#a9aca9'} rounded={0.05} />
        <Box size={[HALL_W + 0.1, 0.14, HALL_D + 0.1]} at={[0, HALL_H, 0]} color={running ? accent : '#83868a'} />
        <Box size={[1.5, 0.3, 0.8]} at={[-0.7, HALL_H + 0.14, 0]} color="#8f979b" />
        <Cyl r={0.52} h={0.24} at={[0.95, HALL_H + 0.14, 0]} color="#6f7a82" />
        {!running && (
          <group position={[-1.2, 0, HALL_D / 2 + 0.25]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={HALL_W} d={HALL_D} floors={1} floorHeight={1.1} baseHeight={0.4} cols={4} seed={seed + index} closed={!running} />
      <Fan at={[0.95, HALL_H + 0.4, 0]} running={running} />
    </group>
  );
}

function Fan({ at, running }: { at: Vec3; running: boolean }) {
  const motion = useMotion();
  const fan = useRef<Group>(null);
  useFrame(() => {
    if (fan.current && running) fan.current.rotation.y = motion.t * 5;
  });
  return (
    <group ref={fan} position={at}>
      <Static moving single cast={false}>
        <Box size={[0.9, 0.05, 0.18]} color="#f4f1ea" />
        <Box size={[0.18, 0.05, 0.9]} color="#f4f1ea" />
      </Static>
    </group>
  );
}

// ── the back edge ────────────────────────────────────────────────────────────

/** The boiler house. The last upgrade puts a glass control room on its roof. */
function BoilerHouse({ accent, control, dark }: { accent: string; control: boolean; dark: boolean }) {
  const { at, w, d } = POWER.boiler;
  const glass = dark ? '#5a554e' : '#8fd0e6';
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 2.9, d]} color="#aab7bf" rounded={0.05} />
        {[-0.72, 0, 0.72].map((x) => (
          <Box key={x} size={[0.12, 2.7, 0.06]} at={[x, 0.1, d / 2]} color="#84939c" shadow={false} />
        ))}
        <Box size={[w + 0.08, 0.22, d + 0.08]} at={[0, 2.9, 0]} color={accent} />
        <Box size={[0.8, 0.9, 0.06]} at={[0, 0, d / 2 + 0.02]} color="#5f6a70" shadow={false} />
        {/* the flue across to the stack */}
        <Box size={[1.0, 0.5, 0.5]} at={[1.3, 1.6, -0.4]} color="#84939c" />
        {control && (
          <>
            <Box size={[1.7, 0.8, 1.4]} at={[0, 3.12, 0]} color={glass} />
            <Box size={[1.9, 0.14, 1.6]} at={[0, 3.92, 0]} color="#f4f1ea" />
            <Cyl r={0.04} h={1.1} at={[-0.5, 4.06, -0.3]} color="#cfd8dc" low />
          </>
        )}
      </Static>
    </group>
  );
}

/** The boiler's stack, red and white at the top. */
function Stack({ scale, tall }: { scale: number; tall: boolean }) {
  const [x, z] = POWER.stack.at;
  const top = stackHeight(scale, tall);
  return (
    <group position={[x, 0, z]}>
      <Static>
        <Cyl r={0.45} h={0.4} color="#8f979b" />
        <Cyl r={0.3} h={top} color="#dcd9d0" />
        {[0.3, 0.9, ...(tall ? [1.5] : [])].map((drop) => (
          <Cyl key={drop} r={0.32} h={0.3} at={[0, top - drop - 0.3, 0]} color="#d8463b" shadow={false} />
        ))}
        <Cyl r={0.24} h={0.03} at={[0, top, 0]} color="#4c4a47" shadow={false} />
      </Static>
    </group>
  );
}

/** Transformers on a gravel bed: one, or three once the second line is up. */
function Switchyard({ accent, big }: { accent: string; big: boolean }) {
  const { at, w, d } = POWER.switchyard;
  const FIRST = POWER.transformer.at[0] - at[0];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.06, d]} color="#a8a59c" shadow={false} />
        {(big ? [-1, -0.2, FIRST] : [FIRST]).map((x) => (
          <group key={x} position={[x, 0.06, 0.1]}>
            <Box size={[0.66, 0.75, 0.8]} color="#77858d" />
            <Box size={[0.68, 0.12, 0.82]} at={[0, 0.5, 0]} color={accent} shadow={false} />
            {[-0.25, 0, 0.25].map((dz) => (
              <Box key={dz} size={[0.78, 0.5, 0.07]} at={[0, 0.08, dz]} color="#5f6b72" shadow={false} />
            ))}
            {[-0.18, 0.18].map((dx) => (
              <group key={dx} position={[dx, 0.75, -0.1]}>
                <Cyl r={0.05} h={0.42} color="#a4532f" low shadow={false} />
                <Cyl r={0.1} h={0.05} at={[0, 0.14, 0]} color="#a4532f" low shadow={false} />
                <Cyl r={0.1} h={0.05} at={[0, 0.28, 0]} color="#a4532f" low shadow={false} />
              </group>
            ))}
          </group>
        ))}
      </Static>
    </group>
  );
}

// ── the lines ────────────────────────────────────────────────────────────────

/** The way the wires run down the yard, from the first pylon to the second. */
const [P1, P2] = POWER.pylons;
const ACROSS = Math.atan2(P2[0] - P1[0], P2[1] - P1[1]);
/** How far each wire hangs from the pylon's middle, along its arm: the upper arm, and the wider lower one. */
const ARM = 0.75;
const LOWER_ARM = 0.95;
const ARM_Y = PYLON_H - 0.6;
const LOWER_ARM_Y = PYLON_H - 1.4;
/** The wires hang this far below their arm, on insulators. */
const HANG = 0.28;
const WIRE_Y = ARM_Y - HANG;

/** A pylon's outline, [height, half-width]: splayed legs up to a waist, then a slim body, then a point. */
const PYLON_PROFILE: [number, number][] = [
  [0, PYLON_BASE],
  [1.65, 0.33],
  [2.9, 0.17],
  [ARM_Y, 0.12],
  [PYLON_H, 0.02],
];
const CORNERS: [number, number][] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

/** A lattice grid pylon, its arms square to the wires. The lower arm carries wires too once there is a second pylon to string them to. */
function Pylon({ at, lower }: { at: [number, number]; lower: boolean }) {
  const steel = '#75828a';
  const corner = (k: number, i: number): Vec3 => {
    const [y, w] = PYLON_PROFILE[k];
    const [x, z] = CORNERS[i % 4];
    return [x * w, y, z * w];
  };
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, ACROSS, 0]}>
      <Static>
        {PYLON_PROFILE.slice(1).map((_, k) =>
          CORNERS.map((_, i) => (
            <group key={`${k}${i}`}>
              <Rope from={corner(k, i)} to={corner(k + 1, i)} color={steel} r={k < 2 ? 0.05 : 0.04} shadow />
              {/* one big X a section, only on the two faces the camera sees: with all four the lines pile up */}
              {k < 3 && (i === 0 || i === 3) && (
                <>
                  <Rope from={corner(k, i)} to={corner(k + 1, i + 1)} color="#94a0a7" r={0.026} shadow />
                  <Rope from={corner(k, i + 1)} to={corner(k + 1, i)} color="#94a0a7" r={0.026} shadow />
                  <Rope from={corner(k + 1, i)} to={corner(k + 1, i + 1)} color={steel} r={0.026} shadow />
                </>
              )}
            </group>
          )),
        )}
        {(
          [
            [ARM_Y, ARM, true],
            [LOWER_ARM_Y, LOWER_ARM, lower],
          ] as const
        ).map(([y, reach, wired]) =>
          [-1, 1].map((side) => (
            <group key={`${y}${side}`}>
              <Box size={[reach, 0.07, 0.1]} at={[(side * reach) / 2, y - 0.035, 0]} color={steel} />
              {/* the brace from above that makes the arm taper */}
              <Rope from={[side * 0.08, y + 0.3, 0]} to={[side * reach, y + 0.03, 0]} color={steel} r={0.03} shadow />
              {wired && <Cyl r={0.055} h={HANG} at={[side * (reach - 0.03), y - HANG, 0]} color="#a4532f" low shadow={false} />}
            </group>
          )),
        )}
      </Static>
    </group>
  );
}

const SAG = 0.45;
const WIRE_STEPS = 8;
const SPARKS = 6;

/** A point along the run: from the switchyard up to the pylon, then (once there is a second pylon) down the yard on a sagging wire. */
function along(f: number, across: boolean, side: number, out: Object3D) {
  const { at, top } = POWER.transformer;
  const feed = across ? 0.25 : 1;
  if (f < feed) {
    const p = f / feed;
    const x = at[0] + side * 0.18;
    out.position.set(x + (P1[0] + Math.cos(ACROSS) * ARM * side - x) * p, top + (WIRE_Y - top) * p, at[1] + (P1[1] - Math.sin(ACROSS) * ARM * side - at[1]) * p);
    return out;
  }
  return strung((f - feed) / (1 - feed), side, ARM, WIRE_Y, out);
}

/** A point on a wire hanging between the two pylons. */
function strung(p: number, side: number, arm: number, y: number, out: Object3D) {
  out.position.set(P1[0] + Math.cos(ACROSS) * arm * side + (P2[0] - P1[0]) * p, y - SAG * 4 * p * (1 - p), P1[1] - Math.sin(ACROSS) * arm * side + (P2[1] - P1[1]) * p);
  return out;
}

/** The wires, and the sparks of current running along them with Activity. */
function PowerLine({ across }: { across: boolean }) {
  const motion = useMotion();
  const sparks = useRef<InstancedMesh>(null);
  const wires = useMemo(() => {
    const o = new Object3D();
    const point = (f: number, side: number): Vec3 => along(f, across, side, o).position.toArray() as Vec3;
    const stops = across ? [0, ...Array.from({ length: WIRE_STEPS + 1 }, (_, i) => 0.25 + (0.75 * i) / WIRE_STEPS)] : [0, 0.9999];
    const upper = [-1, 1].flatMap((side) => stops.slice(1).map((f, i) => ({ from: point(stops[i], side), to: point(f, side) })));
    if (!across) return upper;
    const low = (i: number, side: number): Vec3 => strung(i / WIRE_STEPS, side, LOWER_ARM, LOWER_ARM_Y - HANG, o).position.toArray() as Vec3;
    return [...upper, ...[-1, 1].flatMap((side) => Array.from({ length: WIRE_STEPS }, (_, i) => ({ from: low(i, side), to: low(i + 1, side) })))];
  }, [across]);
  useFrame(() => {
    const m = sparks.current;
    if (!m) return;
    m.count = motion.blackout > 0.5 ? 0 : agentCount(motion, SPARKS, 1);
    for (let i = 0; i < m.count; i++) {
      along((motion.t * (across ? 0.12 : 0.3) + i / SPARKS) % 1, across, i % 2 ? 1 : -1, dummy);
      dummy.scale.setScalar(0.12);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        {wires.map((w, i) => (
          <Rope key={i} {...w} color="#3d4449" r={0.022} />
        ))}
      </Static>
      <Many ref={sparks} args={[GEO.blob, mat('#fff0a0', 1.6), SPARKS]} frustumCulled={false} />
    </>
  );
}

// ── the yard ─────────────────────────────────────────────────────────────────

function CoalHeap() {
  const [x, z] = POWER.coal.at;
  return (
    <group position={[x, 0, z]}>
      <Static>
        {/* low walls on the two back sides, with a gap where the belt starts */}
        <Box size={[0.12, 0.55, 1.9]} at={[-0.9, 0, 0]} color="#b9b5a8" />
        <Box size={[1.15, 0.55, 0.12]} at={[-0.32, 0, -0.89]} color="#b9b5a8" />
        <Cone r={0.86} h={0.95} color="#33302e" />
        <Blob size={[0.3, 0.22, 0.28]} at={[0.62, 0.1, 0.45]} color="#413d3a" shadow={false} />
        <Blob size={[0.22, 0.18, 0.2]} at={[-0.6, 0.08, 0.55]} color="#413d3a" shadow={false} />
      </Static>
    </group>
  );
}

const LUMPS = 8;

/** The sloping belt from the coal heap up into the boiler house, busier with Activity. */
function CoalBelt({ accent }: { accent: string }) {
  const motion = useMotion();
  const lumps = useRef<InstancedMesh>(null);
  const { x, w, from, to } = POWER.coalBelt;
  const run = from[0] - to[0];
  const rise = to[1] - from[1];
  const slope = Math.atan2(rise, run);
  useFrame(() => {
    const m = lumps.current;
    if (!m) return;
    m.count = agentCount(motion, LUMPS, 2);
    for (let i = 0; i < m.count; i++) {
      const p = (motion.t * 0.09 + i / m.count) % 1;
      dummy.position.set(x, from[1] + rise * p + 0.13, from[0] - run * p);
      dummy.scale.set(0.13, 0.1, 0.17);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        <group position={[x, (from[1] + to[1]) / 2, (from[0] + to[0]) / 2]} rotation={[slope, 0, 0]}>
          <Box size={[w, 0.1, Math.hypot(run, rise)]} color="#5b656a" />
          <Box size={[0.05, 0.08, Math.hypot(run, rise)]} at={[w / 2, 0.08, 0]} color={accent} shadow={false} />
        </group>
        {[6.5, 3.4].map((z) => (
          <Box key={z} size={[0.1, from[1] + (rise * (from[0] - z)) / run, 0.1]} at={[x, 0, z]} color="#75828a" />
        ))}
        {/* the opening in the boiler house wall */}
        <Box size={[w + 0.14, 0.5, 0.06]} at={[x, to[1] - 0.1, to[0]]} color="#3f4548" shadow={false} />
      </Static>
      <Many ref={lumps} args={[GEO.blob, mat('#33302e'), LUMPS]} frustumCulled={false} />
    </>
  );
}

/** Rows of solar panels tilted to the camera; `bare` is just the frames. */
function SolarField({ bare = false }: { bare?: boolean }) {
  const { at, w } = POWER.solar;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        {[-1.15, 0, 1.15].map((z) => (
          <group key={z} position={[0, 0, z]}>
            {[-0.75, 0.75].map((x) => (
              <Box key={x} size={[0.07, 0.45, 0.07]} at={[x, 0, 0]} color="#75828a" />
            ))}
            {!bare && (
              <group position={[0, 0.5, 0]} rotation={[0.5, 0, 0]}>
                <Box size={[w - 0.1, 0.06, 0.85]} color="#f0f0ec" />
                {[-0.62, 0, 0.62].map((x) => (
                  <Box key={x} size={[0.56, 0.02, 0.75]} at={[x, 0.06, 0]} color="#2d5fa8" shadow={false} />
                ))}
              </group>
            )}
          </group>
        ))}
      </Static>
    </group>
  );
}

/** A wind turbine facing the camera; its rotor turns with the motion clock (a plot's or a district's). */
export function WindTurbine({ at, height, blade, accent }: { at: [number, number]; height: number; blade: number; accent: string }) {
  const motion = useMotion();
  const rotor = useRef<Group>(null);
  useFrame(() => {
    if (rotor.current) rotor.current.rotation.z = -motion.t * 1.6;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Cyl r={0.28} h={0.2} color="#8f979b" />
        <Cyl r={0.12} h={height * 0.5} at={[0, 0.1, 0]} color="#f4f4f1" />
        <Cyl r={0.09} h={height * 0.5} at={[0, 0.1 + height * 0.5, 0]} color="#f4f4f1" />
        <Box size={[0.26, 0.26, 0.6]} at={[0, height - 0.03, 0]} rot={[0, Math.PI / 4, 0]} color={accent} />
      </Static>
      <group position={[0.27, height + 0.1, 0.27]} rotation={[0, Math.PI / 4, 0]}>
        <group ref={rotor}>
          <Static moving single>
            <Cyl r={0.15} h={0.18} rot={[Math.PI / 2, 0, 0]} color={accent} center />
            {[0, 1, 2].map((i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI * 2) / 3]}>
                <Box size={[blade * 0.13, blade * 0.5, 0.05]} at={[0, 0.08, 0]} color="#f4f4f1" />
                <Box size={[blade * 0.08, blade * 0.5, 0.04]} at={[blade * 0.01, blade * 0.5, 0]} color="#f4f4f1" />
              </group>
            ))}
          </Static>
        </group>
      </group>
    </group>
  );
}
