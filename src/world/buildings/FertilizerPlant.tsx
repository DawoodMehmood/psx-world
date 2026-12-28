import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Object3D, type InstancedMesh } from 'three';
import { SITE_TIERS } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { SackTruck, Workers, type Lane } from '../agents';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Blob, Box, Cone, Cyl, GEO, mat, Roof, Rope } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { FERT } from './siteFootprints';
import { prillTowerBands, prillTowerHeight } from './sitePlan';
import type { ArchetypeProps } from './types';

/*
 * Fertilizer plant on the shared plan (see shared.tsx): origin at the lot's
 * back corner, rows growing toward the camera.
 *
 *   back corner     the prilling tower: molten urea is sprayed at the top and
 *                   falls as white pellets, seen through the slot in its side
 *   back edge       the ammonia plant, then a second, smaller tower (level 10)
 *   front of rows   bagging halls, with belts carrying sacks to the trucks
 *   back-left edge  ammonia spheres (tiers 2 and 3)
 *   the middle      stacked sacks (tier 2) and a test field (tier 3)
 *
 * Activity sets the falling pellets, the sacks on the belts, the lit
 * windows and the trucks. Decline shuts the newest hall and rusts the newest
 * sphere; struggling leaves one hall, a dry field and weeds.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a fertilizer site. */
const TALL_TOWER = 0;
const SECOND_CONVERTER = 1;
const SECOND_TOWER = 2;

const HALL_SLOT = [-1, 0, 2, 3];
const SPHERE_SLOT = [1, 4];
const { w: HALL_W, d: HALL_D, h: HALL_H } = FERT.hall;
const SACK = '#f6f3e8';
const STEEL = '#aeb9bd';

const LANES: Lane[][] = [
  [
    [11.15, 1.7, 11.15, 6.5],
    [3.5, 6.83, 10.6, 6.83],
  ],
  [
    [11.15, 7.3, 11.15, 9.6],
    [6.2, 7.55, 10.4, 7.55],
  ],
  [
    [11.15, 10.4, 11.15, 13.6],
    [6.2, 13.5, 10.4, 13.5],
  ],
];

const hallSlot = (index: number, crane: [number, number]): SlotDesign => {
  const [x, z] = FERT.halls[index];
  return {
    at: [x, z],
    w: HALL_W,
    d: HALL_D,
    h: HALL_H + 0.6,
    crane,
    built: (p) => <BaggingHall index={index} {...p} />,
    partial: () => (
      <group position={[x, 0, z]}>
        <Static>
          <Box size={[HALL_W, 0.15, HALL_D]} color="#a7a496" />
          {[-1.5, -0.5, 0.5, 1.5].map((dx) => (
            <Box key={dx} size={[0.12, 1.0, HALL_D - 0.2]} at={[dx, 0.15, 0]} color="#7c847f" />
          ))}
        </Static>
      </group>
    ),
  };
};

const sphereSlot = (index: number, crane: [number, number]): SlotDesign => {
  const [x, z] = FERT.spheres[index];
  return {
    at: [x, z],
    w: FERT.sphereR * 2,
    d: FERT.sphereR * 2,
    h: 2.7,
    crane,
    built: (p) => <Sphere index={index} {...p} />,
    partial: () => (
      <group position={[x, 0, z]}>
        <Static>
          <Cyl r={FERT.sphereR} h={0.12} color="#a7a496" />
          <SphereLegs />
        </Static>
      </group>
    ),
  };
};

const SLOTS: SlotDesign[] = [
  hallSlot(1, [5.3, 6.15]),
  sphereSlot(0, [3.55, 7.2]),
  hallSlot(2, [5.85, 7.4]),
  hallSlot(3, [5.95, 10.9]),
  sphereSlot(1, [3.5, 10.4]),
  {
    at: [FERT.field.at[0], FERT.field.at[1]],
    w: FERT.field.w,
    d: FERT.field.d,
    h: 0.7,
    crane: [5.95, 10.2],
    built: (p) => <TestField dry={HEALTH.indexOf(p.health) <= 0} />,
    partial: () => <TestField bare />,
  },
];

/** How many of the units that take these slots stand on the site. */
const standing = (slots: SlotState[], of: number[]) => of.filter((s) => s < 0 || isBuilt(slots, s)).length;

export function FertilizerPlant(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { prill, secondPrill, ammonia } = FERT;
  const height = prillTowerHeight(scale, upgradeDone(props, TALL_TOWER));
  const second = prillTowerHeight(scale, false) * 0.68;
  return (
    <group>
      <PrillTower at={[prill.at[0], prill.at[1]]} r={prill.r} height={height} bands={prillTowerBands(scale)} accent={accent} onBelt />
      {upgradeDone(props, SECOND_TOWER) && <PrillTower at={[secondPrill.at[0], secondPrill.at[1]]} r={secondPrill.r} height={second} bands={1} accent={accent} />}
      <AmmoniaPlant accent={accent} second={upgradeDone(props, SECOND_CONVERTER)} />
      <PelletBelt accent={accent} />

      <UpgradeSite state={props.upgrades[TALL_TOWER]} at={[prill.at[0], prill.at[1]]} w={2.6} d={2.6} h={prillTowerHeight(scale, false) + 0.4} />
      <UpgradeSite state={props.upgrades[SECOND_CONVERTER]} at={[ammonia.at[0], ammonia.at[1]]} w={ammonia.w} d={ammonia.d} h={2.6} />
      <UpgradeSite state={props.upgrades[SECOND_TOWER]} at={[secondPrill.at[0], secondPrill.at[1]]} w={2} d={2} h={3} />

      <BaggingHall index={0} {...props} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => <SackTruck cab={i % 2 === 0 ? accent : '#f2b632'} />} />

      {tier >= 2 && <SackYard accent={accent} />}
      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.fertilizer[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── the prilling tower ───────────────────────────────────────────────────────

const PELLETS = 20;
const dummy = new Object3D();

/** A concrete shaft with the spray house on top. White pellets fall behind the dark slot that faces the camera, thicker and faster with Activity. */
function PrillTower({ at, r, height, bands, accent, onBelt = false }: { at: [number, number]; r: number; height: number; bands: number; accent: string; onBelt?: boolean }) {
  const motion = useMotion();
  const pellets = useRef<InstancedMesh>(null);
  const slotW = r * 0.62;
  // the slot ends above the belt's doorway, or just off the ground without one
  const foot = onBelt ? 1.3 : 0.7;
  const slotH = height - 0.8 - foot;
  useFrame(() => {
    const m = pellets.current;
    if (!m) return;
    m.count = agentCount(motion, PELLETS, 4);
    for (let i = 0; i < m.count; i++) {
      const p = (motion.t * 0.32 + i * 0.618) % 1;
      dummy.position.set((((i * 5) % 7) / 6 - 0.5) * slotW * 0.75, foot + 0.05 + slotH * (1 - p), r + 0.06);
      dummy.scale.setScalar(0.12 + (i % 3) * 0.02);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Cyl r={r + 0.15} h={0.25} color="#a19d8f" />
        <Cyl r={r} h={height} color="#e8e3d4" />
        {/* one band in the company's color for each step of its size */}
        {Array.from({ length: bands }, (_, i) => (
          <Cyl key={i} r={r + 0.04} h={0.2} at={[0, height - 0.55 - i * 0.48, 0]} color={accent} shadow={false} />
        ))}
        <Cyl r={r + 0.14} h={0.16} at={[0, height, 0]} color="#bdb8a8" />
        <Box size={[r * 1.35, 0.75, r * 1.35]} at={[0, height + 0.16, 0]} color="#cfd6d4" />
        <Box size={[r * 1.5, 0.14, r * 1.5]} at={[0, height + 0.91, 0]} color={accent} />
        <Cyl r={0.16} h={0.4} at={[-r * 0.3, height + 1.05, -r * 0.3]} color="#7d8789" low />
        <group rotation={[0, Math.PI / 4, 0]}>
          <Box size={[slotW + 0.16, slotH + 0.16, 0.1]} at={[0, foot - 0.08, r - 0.02]} color="#bdb8a8" shadow={false} />
          <Box size={[slotW, slotH, 0.06]} at={[0, foot, r + 0.02]} color="#5b8299" shadow={false} />
          {/* under the slot: the doorway the belt comes out of, or a heap where there is no belt */}
          {onBelt ? (
            <>
              <Box size={[slotW + 0.16, 0.95, 0.4]} at={[0, 0.2, r]} color="#bdb8a8" />
              <Box size={[slotW - 0.12, 0.66, 0.04]} at={[0, 0.3, r + 0.2]} color="#3f4548" shadow={false} />
            </>
          ) : (
            <Blob size={[slotW * 0.7, 0.22, 0.24]} at={[0, 0.3, r + 0.16]} color={SACK} shadow={false} />
          )}
        </group>
      </Static>
      <group rotation={[0, Math.PI / 4, 0]}>
        <instancedMesh ref={pellets} args={[GEO.ball, mat('#ffffff', 0.35), PELLETS]} frustumCulled={false} />
      </group>
    </group>
  );
}

const LOADS = 9;

/** The belt's path on the ground: out of the tower's doorway, round a bend, along x, then into the back wall of the first bagging hall. */
const BELT: [number, number][] = (() => {
  const { at, r } = FERT.prill;
  const { bend, turn, to } = FERT.feed;
  const door = (r + 0.1) * Math.SQRT1_2;
  return [[at[0] + door, at[1] + door], [bend[0], bend[1]], [turn, bend[1]], [turn, to]];
})();
const BELT_LEGS = BELT.slice(1).map(([x1, z1], i) => {
  const [x0, z0] = BELT[i];
  return { x0, z0, x1, z1, length: Math.hypot(x1 - x0, z1 - z0), yaw: Math.atan2(-(z1 - z0), x1 - x0) };
});
const BELT_LENGTH = BELT_LEGS.reduce((n, l) => n + l.length, 0);

/** The belt that takes the pellets from the tower to the first bagging hall. */
function PelletBelt({ accent }: { accent: string }) {
  const motion = useMotion();
  const loads = useRef<InstancedMesh>(null);
  const { bend, turn, to, w } = FERT.feed;
  useFrame(() => {
    const m = loads.current;
    if (!m) return;
    m.count = agentCount(motion, LOADS, 3);
    for (let i = 0; i < m.count; i++) {
      let d = ((motion.t * 0.1 + i / m.count) % 1) * BELT_LENGTH;
      let leg = 0;
      while (leg < BELT_LEGS.length - 1 && d > BELT_LEGS[leg].length) d -= BELT_LEGS[leg++].length;
      const { x0, z0, x1, z1, length } = BELT_LEGS[leg];
      dummy.position.set(x0 + ((x1 - x0) * d) / length, 0.5, z0 + ((z1 - z0) * d) / length);
      dummy.scale.set(0.17, 0.11, 0.14);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const end = turn + w / 2;
  return (
    <>
      <Static>
        {BELT_LEGS.map((l, i) => (
          <Box key={i} size={[l.length + (i === 1 ? w / 2 : 0), 0.1, w]} at={[(l.x0 + l.x1) / 2 + (i === 1 ? w / 4 : 0), 0.36, (l.z0 + l.z1) / 2]} rot={[0, l.yaw, 0]} color="#4b4f52" />
        ))}
        {/* fills the wedge between the two legs at the bend */}
        <Cyl r={w / 2} h={0.1} at={[bend[0], 0.36, bend[1]]} color="#4b4f52" shadow={false} />
        <Box size={[end - bend[0] - 0.08, 0.07, 0.05]} at={[(bend[0] + 0.08 + end) / 2, 0.45, bend[1] - w / 2]} color={accent} shadow={false} />
        <Box size={[0.05, 0.07, to - bend[1] + w / 2]} at={[end, 0.45, (bend[1] - w / 2 + to) / 2]} color={accent} shadow={false} />
        {[bend[0] + 0.1, (bend[0] + turn) / 2, turn].map((x) => (
          <Box key={x} size={[0.08, 0.36, w - 0.08]} at={[x, 0, bend[1]]} color="#7c847f" />
        ))}
        {/* the opening in the hall's back wall */}
        <Box size={[w + 0.16, 0.5, 0.06]} at={[turn, 0.3, to]} color="#3f4548" shadow={false} />
      </Static>
      <instancedMesh ref={loads} args={[GEO.blob, mat('#ffffff', 0.15), LOADS]} frustumCulled={false} />
    </>
  );
}

// ── the ammonia plant ────────────────────────────────────────────────────────

/** Reformer furnace with its stack, and tall steel converters joined by pipes. The level-6 upgrade adds a third converter and a gas drum. */
function AmmoniaPlant({ accent, second }: { accent: string; second: boolean }) {
  const { at, w, d } = FERT.ammonia;
  const converter = (x: number, z: number, r: number, h: number) => (
    <group key={x} position={[x, 0.08, z]}>
      <Cyl r={r} h={h} color={STEEL} />
      <Ball r={r} at={[0, h, 0]} color={STEEL} />
      <Cyl r={r + 0.02} h={0.16} at={[0, h * 0.62, 0]} color={accent} shadow={false} />
      <Cyl r={r + 0.14} h={0.06} at={[0, h * 0.42, 0]} color="#d9a531" shadow={false} />
      <Cyl r={r + 0.14} h={0.06} at={[0, h * 0.82, 0]} color="#d9a531" shadow={false} />
    </group>
  );
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.08, d]} color="#a8a59a" shadow={false} />
        <Box size={[1.1, 1.5, 1.3]} at={[-1.1, 0.08, -0.05]} color="#b06a4a" rounded={0.05} />
        <Box size={[1.18, 0.14, 1.38]} at={[-1.1, 1.58, -0.05]} color="#7f4c38" />
        <Box size={[0.7, 0.4, 0.05]} at={[-1.1, 0.35, 0.62]} color="#ffb35a" glow={0.8} shadow={false} />
        <Cyl r={0.17} h={2.6} at={[-1.35, 1.7, -0.35]} color="#cfc9ba" />
        <Cyl r={0.185} h={0.25} at={[-1.35, 3.9, -0.35]} color="#d8463b" shadow={false} />
        {converter(0.05, -0.35, 0.3, 3.4)}
        {converter(0.75, -0.4, 0.24, 2.6)}
        {second && converter(1.4, -0.35, 0.3, 3.9)}
        {second && (
          <>
            <Cyl r={0.3} h={1.5} at={[0.85, 0.5, 0.6]} rot={[0, 0, Math.PI / 2]} color="#eceae2" center />
            <Cyl r={0.31} h={0.14} at={[0.85, 0.5, 0.6]} rot={[0, 0, Math.PI / 2]} color={accent} center shadow={false} />
          </>
        )}
        <Rope from={[-0.6, 1.2, -0.3]} to={[0.05, 1.2, -0.35]} color="#d9a531" r={0.07} />
        <Rope from={[0.05, 2.3, -0.3]} to={[0.75, 2.3, -0.4]} color="#d9a531" r={0.06} />
        {second && <Rope from={[0.75, 1.7, -0.4]} to={[1.4, 1.7, -0.35]} color="#d9a531" r={0.06} />}
      </Static>
    </group>
  );
}

// ── bagging halls ────────────────────────────────────────────────────────────

/** One bagging hall in build order. The halls beside the truck strip send their sacks out on a belt; the one behind them has a dust vent instead. The newest are shut down first when health falls. */
function BaggingHall({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const [x, z] = FERT.halls[index];
  const running = index < runningCount(HEALTH.indexOf(health), standing(slots, HALL_SLOT));
  return (
    <group position={[x, 0, z]}>
      <Static>
        <Box size={[HALL_W, HALL_H, HALL_D]} color={running ? '#ece7d6' : '#aeaba1'} />
        <group position={[0, HALL_H, 0]} rotation={[0, Math.PI / 2, 0]}>
          <Roof w={HALL_D + 0.2} d={HALL_W + 0.15} h={0.6} color={running ? accent : '#83868a'} />
        </group>
        {!running && (
          <group position={[-1.2, 0, HALL_D / 2 + 0.15]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={HALL_W} d={HALL_D} floors={1} floorHeight={0.9} baseHeight={0.35} cols={4} seed={seed + index} closed={!running} />
      {index === 1 ? <DustVent y={HALL_H + 0.4} running={running} /> : <SackBelt from={HALL_W / 2} to={FERT.beltEnd - x} running={running} accent={accent} />}
    </group>
  );
}

const DUST = 5;

/** A round metal vent on the roof ridge, puffing white fertilizer dust while the hall runs, more of it with Activity. */
function DustVent({ y, running }: { y: number; running: boolean }) {
  const motion = useMotion();
  const dust = useRef<InstancedMesh>(null);
  useFrame(() => {
    const m = dust.current;
    if (!m) return;
    m.count = running ? agentCount(motion, DUST, 2) : 0;
    for (let i = 0; i < m.count; i++) {
      const p = (motion.t * 0.22 + i / m.count) % 1;
      dummy.position.set(p * p * 0.5 + Math.sin(i * 2.4) * 0.06, y + 0.75 + p * 0.9, Math.cos(i * 2.4) * 0.06 - p * 0.2);
      dummy.scale.setScalar(Math.max(0.001, (0.12 + p * 0.14) * Math.sin(Math.PI * Math.min(1, 0.2 + p * 0.8))));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        <Cyl r={0.24} h={0.5} at={[0, y, 0]} color={STEEL} />
        <Cyl r={0.17} h={0.1} at={[0, y + 0.5, 0]} color="#5d686c" shadow={false} />
        <Cone r={0.36} h={0.2} at={[0, y + 0.58, 0]} color="#8f9b9f" />
      </Static>
      <instancedMesh ref={dust} args={[GEO.blob, mat('#fbfaf4', 0.12), DUST]} frustumCulled={false} />
    </>
  );
}

const SACKS = 3;

/** A short belt from a hall's end wall to the truck strip, with sacks riding on it. */
function SackBelt({ from, to, running, accent }: { from: number; to: number; running: boolean; accent: string }) {
  const motion = useMotion();
  const sacks = useRef<InstancedMesh>(null);
  // a sack is 0.34 long, so a short belt carries fewer
  const room = Math.min(SACKS, Math.floor((to - from - 0.3) / 0.34));
  useFrame(() => {
    const m = sacks.current;
    if (!m) return;
    m.count = running ? agentCount(motion, room, 1) : 0;
    for (let i = 0; i < m.count; i++) {
      const p = (motion.t * 0.22 + i / room) % 1;
      dummy.position.set(from + 0.1 + (to - from - 0.3) * p, 0.6, 0);
      dummy.scale.set(0.34, 0.2, 0.3);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const mid = (from + to) / 2;
  return (
    <>
      <Static>
        <Box size={[to - from, 0.1, 0.44]} at={[mid, 0.38, 0]} color="#4b4f52" />
        <Box size={[to - from, 0.06, 0.06]} at={[mid, 0.46, 0.22]} color={accent} shadow={false} />
        {[from + 0.25, to - 0.15].map((x) => (
          <Box key={x} size={[0.08, 0.38, 0.36]} at={[x, 0, 0]} color="#7c847f" />
        ))}
      </Static>
      <instancedMesh ref={sacks} args={[GEO.box, mat(SACK), SACKS]} frustumCulled={false} />
    </>
  );
}

// ── storage and the yard ─────────────────────────────────────────────────────

const SPHERE_Y = 1.5;
const SPHERE_R = 1.08;

function SphereLegs() {
  return (
    <>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const a = (i / 6) * Math.PI * 2 + 0.26;
        return <Rope key={i} from={[Math.cos(a) * 1.08, 0, Math.sin(a) * 1.08]} to={[Math.cos(a) * 0.98, SPHERE_Y, Math.sin(a) * 0.98]} color="#7c8a8e" r={0.06} />;
      })}
    </>
  );
}

/** An ammonia sphere on legs. The newest is left to rust first when health falls. */
function Sphere({ index, accent, health, slots }: ArchetypeProps & { index: number }) {
  const [x, z] = FERT.spheres[index];
  const h = HEALTH.indexOf(health);
  // counted with the plant itself, which never closes, so a struggling site idles both spheres
  const used = index + 1 < runningCount(h, standing(slots, SPHERE_SLOT) + 1);
  return (
    <group position={[x, 0, z]}>
      <Static>
        <Cyl r={FERT.sphereR} h={0.12} color="#a7a496" />
        <SphereLegs />
        <Ball r={SPHERE_R} at={[0, SPHERE_Y, 0]} color={used ? '#f4f3ee' : '#b98a6a'} />
        <Cyl r={SPHERE_R + 0.03} h={0.2} at={[0, SPHERE_Y - 0.1, 0]} color={used ? accent : '#8d6a54'} shadow={false} />
        <Cyl r={0.3} h={0.16} at={[0, SPHERE_Y + SPHERE_R - 0.06, 0]} color="#7c8a8e" />
        <Cyl r={0.05} h={0.35} at={[0, SPHERE_Y + SPHERE_R + 0.08, 0]} color="#7c8a8e" low />
      </Static>
    </group>
  );
}

/** Pallets of white sacks waiting for a truck. */
function SackYard({ accent }: { accent: string }) {
  const { at } = FERT.sacks;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        {(
          [
            [0, -0.52, 3],
            [0, 0.48, 2],
          ] as const
        ).map(([x, z, layers]) => (
          <group key={`${x}${z}`} position={[x, 0, z]}>
            <Box size={[0.8, 0.08, 0.86]} color="#a87d4d" shadow={false} />
            {Array.from({ length: layers }, (_, i) => (
              <Box key={i} size={[0.74 - i * 0.06, 0.24, 0.8 - i * 0.06]} at={[0, 0.08 + i * 0.26, 0]} color={i % 2 ? '#e6e1d0' : SACK} />
            ))}
            <Box size={[0.2, 0.02, 0.82 - (layers - 1) * 0.06]} at={[0, 0.06 + layers * 0.26, 0]} color={accent} shadow={false} />
          </group>
        ))}
      </Static>
    </group>
  );
}

/** Rows of crops grown on the plant's own fertilizer; `bare` is just the ploughed soil, `dry` the withered crop of a struggling company. */
function TestField({ bare = false, dry = false }: { bare?: boolean; dry?: boolean }) {
  const { at, w, d } = FERT.field;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.1, d]} color="#8a6238" shadow={false} />
        {[-0.52, 0, 0.52].map((x, row) => (
          <group key={x}>
            <Box size={[0.3, 0.06, d - 0.2]} at={[x, 0.1, 0]} color="#75512d" shadow={false} />
            {!bare &&
              Array.from({ length: 7 }, (_, i) => <Cone key={i} r={0.17} h={dry ? 0.32 : 0.5 + ((i + row) % 3) * 0.08} at={[x, 0.14, -1.32 + i * 0.44]} color={dry ? '#b59a55' : row % 2 ? '#e3bd3c' : '#4fa83d'} />)}
          </group>
        ))}
      </Static>
    </group>
  );
}
