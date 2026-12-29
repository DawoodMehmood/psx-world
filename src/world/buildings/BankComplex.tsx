import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, LatheGeometry, Object3D, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS } from '../../config/companies';
import { HEALTH } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { CashVan, OfficeWorker, Workers, type Lane } from '../agents';
import { wobble } from '../calm';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Blob, Box, Car, Cone, Cyl, mat, Roof } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { BarPile, COIN, COIN_PAINT, CoinPile, CoinSign, GOLD, NotePile, NOTES } from './money';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, closedByDecline, openBays, Slots, TIER_BAYS, ToLet, upgradeDone, Weeds, type SlotDesign } from './shared';
import { BANK } from './siteFootprints';
import { BANK_LOBBY, bankFloors, bankWalls, STOREY } from './sitePlan';
import type { ArchetypeProps } from './types';
import { COIN_R, coinAt, COINS, doorAt, TRACK_LENGTH, trackAt, wheelAt } from './vault';

/*
 * Bank on the shared plan (see shared.tsx): origin at the lot's back corner,
 * rows growing toward the camera. The site shows money at work:
 *
 *   back edge   the head office, a glass tower with a coin turning on its roof;
 *               the strongroom with its round door; the clock tower (level 6);
 *               the banking hall (level 2)
 *   in front    big coins roll from the counting machine into the vault
 *   front row   cash machines, then pallets of gold, notes and coins beside
 *               the cash vans; all low
 *
 * Behind them come two branches, a savings garden where coins grow on trees
 * (tier 2) and a cash machine as tall as a house (tier 3).
 *
 * Activity sets how often the vault opens, the lift, the queues, the lit
 * windows and how many cars and vans move. Decline closes the front-most
 * building first, with a TO LET board. A struggling bank keeps its head office,
 * but the vault stays shut, the trees are bare and the pallets nearly empty.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a bank site. */
const TALLER_HQ = 0;
const CLOCK_TOWER = 1;
const HELIPAD = 2;

const STONE = '#f3ead6';
const STONE_DARK = '#d8ccb2';
const PAVING = '#e6dfd0';
const STEEL = '#a9b4bf';
const STEEL_DARK = '#66727f';
const GLASS = '#6288a8';
const PANE = '#8fb4d0';
const DARK = '#26323d';
const SHUT = '#a7a196';
const LEAF = '#55a94e';

const CARS = ['#e9e9ef', '#f0c94a', '#3a3f4a', '#c94a4a'];

const LANES: Lane[][] = [
  [
    [0.6, 3.3, 3.6, 3.3],
    [11.25, 3.4, 11.25, 5.75],
    [0.6, 5.8, 10.7, 5.8],
  ],
  [
    [11.2, 6.6, 11.2, 9.6],
    [0.6, 6.4, 10.6, 6.4],
  ],
  [
    [11.2, 10.4, 11.2, 13.6],
    [0.7, 10.08, 10.6, 10.08],
  ],
];

const dummy = new Object3D();

const branchSlot = (index: 0 | 1, slot: number, crane: [number, number]): SlotDesign => {
  const { at, w, d } = BANK.branches[index];
  return {
    at: [at[0], at[1]],
    w,
    d,
    h: 1.5,
    crane,
    built: (p) => <Branch index={index} {...p} closed={closed(p, slot)} />,
    partial: () => (
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.12, d]} color={PAVING} />
          <Box size={[w, 0.7, 0.14]} at={[0, 0.12, -d / 2 + 0.07]} color={STONE} />
          {[-0.45, -0.15, 0.15, 0.45].map((f) => (
            <Box key={f} size={[0.1, 1.0, d - 0.2]} at={[f * w, 0.12, 0]} color={STEEL_DARK} />
          ))}
        </Static>
      </group>
    ),
  };
};

const SLOTS: SlotDesign[] = [
  {
    at: [BANK.hall.at[0], BANK.hall.at[1]],
    w: BANK.hall.w,
    d: BANK.hall.d,
    h: 2.6,
    crane: [7.4, 2.7],
    built: (p) => <BankingHall {...p} closed={closed(p, 0)} />,
    partial: () => (
      <group position={[BANK.hall.at[0], 0, BANK.hall.at[1]]}>
        <Static>
          <Box size={[BANK.hall.w, 0.24, BANK.hall.d]} color={STONE_DARK} />
          <Box size={[2.7, 1.0, 1.5]} at={[0, 0.24, -0.35]} color={STONE} />
          {[-1.2, -0.4, 0.4, 1.2].map((x, i) => (
            <Cyl key={x} r={0.13} h={0.6 + i * 0.3} at={[x, 0.24, 0.72]} color="#fffaf0" low />
          ))}
        </Static>
      </group>
    ),
  },
  branchSlot(0, 1, [5.1, 7.2]),
  {
    at: [BANK.garden.at[0], BANK.garden.at[1]],
    w: BANK.garden.w,
    d: BANK.garden.d,
    h: 0.8,
    crane: [5.1, 9.6],
    built: (p) => <SavingsGarden {...p} />,
    partial: () => (
      <group position={[BANK.garden.at[0], 0, BANK.garden.at[1]]}>
        <Static>
          <GardenBeds />
        </Static>
      </group>
    ),
  },
  branchSlot(1, 3, [5.55, 10.4]),
  {
    at: [BANK.machine.at[0], BANK.machine.at[1]],
    w: BANK.machine.w,
    d: BANK.machine.d,
    h: 2.4,
    crane: [5.5, 13.3],
    built: (p) => <GiantMachine {...p} closed={closed(p, 4)} />,
    partial: () => (
      <group position={[BANK.machine.at[0], 0, BANK.machine.at[1]]}>
        <Static>
          <Box size={[BANK.machine.w, 0.06, BANK.machine.d]} color={PAVING} shadow={false} />
          <Box size={[1.9, 1.1, 1.0]} at={[0, 0.06, -0.8]} color={STEEL_DARK} />
        </Static>
      </group>
    ),
  },
  {
    at: [BANK.pallets[1].at[0], BANK.pallets[1].at[1]],
    w: BANK.pallets[1].w,
    d: BANK.pallets[1].d,
    h: 0.7,
    crane: [11.0, 12.3],
    built: (p) => <Riches index={1} {...p} />,
    partial: () => <PalletRow index={1} />,
  },
];

/** Buildings in the order they close when health falls: the front-most first. The head office is not among them, so it never closes. */
const CLOSE_ORDER = [4, 3, 1, 0];
const closed = (p: ArchetypeProps, slot: number) => closedByDecline(p, slot, CLOSE_ORDER);

export function BankComplex(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier } = props;
  const h = HEALTH.indexOf(health);
  const floors = bankFloors(scale, upgradeDone(props, TALLER_HQ));
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { hq, clock, strongroom } = BANK;
  return (
    <group>
      <HeadOffice floors={floors} accent={accent} seed={seed} />
      <Strongroom accent={accent} working={h > 0} />
      {upgradeDone(props, HELIPAD) && <Helicopter accent={accent} working={h > 0} />}
      {upgradeDone(props, CLOCK_TOWER) && <ClockTower accent={accent} />}
      <CountingMachine accent={accent} working={h > 0} />
      <CashMachines accent={accent} out={h <= 0} />
      <Riches index={0} {...props} />

      <UpgradeSite state={props.upgrades[TALLER_HQ]} at={[hq.at[0], hq.at[1]]} w={hq.w} d={hq.d} h={bankWalls(floors) + 0.4} />
      <UpgradeSite state={props.upgrades[CLOCK_TOWER]} at={[clock.at[0], clock.at[1]]} w={clock.w} d={clock.d} h={3.4} />
      <UpgradeSite state={props.upgrades[HELIPAD]} at={[strongroom.at[0], strongroom.at[1]]} w={strongroom.w} d={strongroom.d} h={strongroom.h + 0.5} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} color="#f7f4ec" />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => (i % 2 === 0 ? <CashVan stripe={accent} /> : <Car color={CARS[(i + seed) % CARS.length]} />)} />

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(5 + tier * 3, h)} office />
      {h <= 0 && <Weeds depth={SITE_TIERS.bank[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── the head office ──────────────────────────────────────────────────────────

/** Four sides, wider at the top: half a unit from the middle to each side at the foot. */
const FLARE = new CylinderGeometry(Math.SQRT1_2 * 1.2, Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
const TOWER = { x: -0.1, z: -0.08, w: 2.6, d: 2.1 };
const LIFT = 0.56;
const COIN_SIZE = 0.78;

/** The head office, always there and never shut: a glass tower between stone fins, one floor more for each step of size, a lift up its corner and a coin turning on its roof. */
function HeadOffice({ floors, accent, seed }: { floors: number; accent: string; seed: number }) {
  const motion = useMotion();
  const cab = useRef<Group>(null);
  const coin = useRef<Group>(null);
  const { at, w, d } = BANK.hq;
  const walls = bankWalls(floors);
  const shaft = walls - BANK_LOBBY;
  const [lx, lz] = [TOWER.x + TOWER.w / 2 + 0.1, TOWER.z + TOWER.d / 2 + 0.1];
  useFrame(() => {
    // up, a stop, down, a stop
    const p = (motion.t * 0.09 + seed * 0.13) % 1;
    const f = p < 0.4 ? p / 0.4 : p < 0.5 ? 1 : p < 0.9 ? 1 - (p - 0.5) / 0.4 : 0;
    if (cab.current) cab.current.position.y = 0.1 + f * f * (3 - 2 * f) * (walls - 0.75);
    if (coin.current) {
      // it turns quickly past its thin edge and lingers when it faces the camera
      const a = motion.t * 0.7 + seed;
      coin.current.rotation.y = Math.PI / 4 + a - 0.4 * Math.sin(a * 2);
    }
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        {/* the lobby: a stone frame round tall panes, lit from inside */}
        <Box size={[w - 0.3, 0.1, d]} at={[-0.1, 0, 0]} color={STONE_DARK} />
        <Box size={[TOWER.w + 0.25, BANK_LOBBY - 0.1, TOWER.d + 0.25]} at={[TOWER.x, 0.1, TOWER.z]} color={GLASS} />
        <Box size={[TOWER.w + 0.4, 0.2, TOWER.d + 0.4]} at={[TOWER.x, BANK_LOBBY - 0.1, TOWER.z]} color={STONE} />
        {[-1.2, -0.7, 0.45].map((x) => (
          <Box key={x} size={[0.4, 0.66, 0.04]} at={[TOWER.x + x + 0.1, 0.18, TOWER.z + TOWER.d / 2 + 0.13]} color="#ffe9a8" glow={0.35} shadow={false} />
        ))}
        {[-0.72, -0.1, 0.5].map((z) => (
          <Box key={z} size={[0.04, 0.66, 0.4]} at={[TOWER.x + TOWER.w / 2 + 0.13, 0.18, TOWER.z + z]} color="#ffe9a8" glow={0.35} shadow={false} />
        ))}
        {/* the way in, under a canopy */}
        <Box size={[0.64, 0.78, 0.05]} at={[TOWER.x - 0.05, 0.1, TOWER.z + TOWER.d / 2 + 0.13]} color={PANE} shadow={false} />
        <Box size={[1.0, 0.09, 0.42]} at={[TOWER.x - 0.05, 0.92, TOWER.z + TOWER.d / 2 + 0.3]} color={accent} />
        {/* the tower, with fins of stone standing out between the windows */}
        <Box size={[TOWER.w, shaft, TOWER.d]} at={[TOWER.x, BANK_LOBBY, TOWER.z]} color={GLASS} />
        {[0, 1, 2, 3, 4].map((i) => (
          <Box key={`f${i}`} size={[0.13, shaft, 0.14]} at={[TOWER.x + (i / 4 - 0.5) * (TOWER.w - 0.1), BANK_LOBBY, TOWER.z + TOWER.d / 2 + 0.05]} color={STONE} />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <Box key={`s${i}`} size={[0.14, shaft, 0.13]} at={[TOWER.x + TOWER.w / 2 + 0.05, BANK_LOBBY, TOWER.z + (i / 3 - 0.5) * (TOWER.d - 0.1)]} color={STONE} />
        ))}
        {/* the crown opens outward, and the coin stands on it */}
        <mesh geometry={FLARE} material={mat(accent)} position={[TOWER.x, walls + 0.25, TOWER.z]} scale={[TOWER.w + 0.2, 0.5, TOWER.d + 0.2]} castShadow receiveShadow />
        <Box size={[(TOWER.w + 0.2) * 1.2 + 0.08, 0.1, (TOWER.d + 0.2) * 1.2 + 0.08]} at={[TOWER.x, walls + 0.5, TOWER.z]} color={STONE} />
        <Box size={[(TOWER.w + 0.2) * 1.2 - 0.2, 0.03, (TOWER.d + 0.2) * 1.2 - 0.2]} at={[TOWER.x, walls + 0.6, TOWER.z]} color={accent} shadow={false} />
        <Cyl r={0.46} h={0.14} at={[TOWER.x, walls + 0.6, TOWER.z]} color={STONE} />
        {/* the lift's shaft up the near corner */}
        <Box size={[LIFT, walls + 0.2, LIFT]} at={[lx, 0, lz]} color={accent} />
        <Box size={[LIFT + 0.08, 0.1, LIFT + 0.08]} at={[lx, walls + 0.2, lz]} color={STONE} />
        <Box size={[0.32, walls - 0.1, 0.02]} at={[lx, 0.1, lz + LIFT / 2]} color="#d5e6f0" shadow={false} />
        <Box size={[0.02, walls - 0.1, 0.32]} at={[lx + LIFT / 2, 0.1, lz]} color="#d5e6f0" shadow={false} />
      </Static>
      <ActivityWindows at={[TOWER.x, BANK_LOBBY, TOWER.z]} w={TOWER.w} d={TOWER.d} floors={floors} floorHeight={STOREY} baseHeight={0.27} cols={4} seed={seed} darkColor={PANE} />
      <group ref={cab} position={[lx, 0.1, lz]}>
        <Static moving single>
          <Box size={[LIFT + 0.08, 0.52, 0.3]} color={GOLD.rim} glow={0.25} />
          <Box size={[0.3, 0.52, LIFT + 0.08]} color={GOLD.rim} glow={0.25} />
        </Static>
      </group>
      <group ref={coin} position={[TOWER.x, walls + 0.7 + COIN_SIZE, TOWER.z]}>
        <mesh geometry={COIN} material={COIN_PAINT} scale={COIN_SIZE} castShadow />
      </group>
    </group>
  );
}

// ── the vault ────────────────────────────────────────────────────────────────

const [VX, VZ] = BANK.strongroom.at;
const FACE = VZ + BANK.strongroom.d / 2;
/** The round opening: its middle's height, and how far its steel collar stands out from the wall. */
const MOUTH = { y: 1.2, r: 0.98, out: 0.32 };
/** The collar, closed all round so its inside shows too; its axis along z. */
const COLLAR = new LatheGeometry([[MOUTH.r, 0], [MOUTH.r + 0.2, 0], [MOUTH.r + 0.2, 1], [MOUTH.r, 1], [MOUTH.r, 0]].map(([r, y]) => new Vector2(r, y)), 24).rotateX(Math.PI / 2);
const WHEEL = new TorusGeometry(0.36, 0.055, 6, 16);
const TRACK_Y = 0.2;

/** The sector's story: a strongroom with a round steel door. It unlocks, swings open on a heap of gold, takes in the coins waiting outside and shuts. */
function Strongroom({ accent, working }: { accent: string; working: boolean }) {
  const motion = useMotion();
  const door = useRef<Group>(null);
  const wheel = useRef<Group>(null);
  const coins = useRef<InstancedMesh>(null);
  const { w, d, h } = BANK.strongroom;
  const { sorter, track } = BANK;
  useFrame(() => {
    const p = working ? (motion.t * 0.055) % 1 : 0;
    if (door.current) door.current.rotation.y = -doorAt(p) * 1.85;
    if (wheel.current) wheel.current.rotation.z = wheelAt(p) * Math.PI * 2;
    const m = coins.current;
    if (!m) return;
    for (let i = 0; i < COINS; i++) {
      const s = coinAt(i, p);
      const at = trackAt(Math.max(0, Math.min(TRACK_LENGTH, s)));
      dummy.position.set(at.x, TRACK_Y + COIN_R, at.z);
      dummy.rotation.set(0, at.turn, s / COIN_R, 'YXZ');
      dummy.scale.setScalar(working && s > 0 && s < TRACK_LENGTH ? COIN_R : 0.0001);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const bend = trackAt(0).z - track.w / 2;
  return (
    <>
      <Static>
        <group position={[VX, 0, VZ]}>
          <Box size={[w, h, d]} color="#c4ccd3" />
          <Box size={[w + 0.02, 0.24, d + 0.02]} color={STEEL_DARK} shadow={false} />
          {/* thick corners, riveted plates and a band in the company's color */}
          {[-1, 1].map((s) => (
            <Box key={s} size={[0.24, h, 0.1]} at={[s * (w / 2 - 0.12), 0, d / 2 + 0.03]} color={STEEL} />
          ))}
          {[-0.75, 0, 0.75].map((z) => (
            <Box key={z} size={[0.08, h - 0.3, 0.2]} at={[w / 2 + 0.02, 0.2, z]} color={STEEL} shadow={false} />
          ))}
          {[-0.75, 0, 0.75].flatMap((z) => [0.5, 1.1, 1.7].map((y) => <Ball key={`${z}${y}`} r={0.045} at={[w / 2 + 0.07, y, z]} color={STEEL_DARK} shadow={false} />))}
          <Box size={[w + 0.12, 0.2, d + 0.12]} at={[0, h - 0.06, 0]} color={accent} />
          <Box size={[w - 0.1, 0.03, d - 0.1]} at={[0, h + 0.13, 0]} color="#dbe0e4" shadow={false} />
        </group>
        {/* the opening, with gold stacked on both sides of the way in */}
        <mesh geometry={COLLAR} material={mat(STEEL_DARK)} position={[VX, MOUTH.y, FACE - 0.01]} scale={[1, 1, MOUTH.out]} castShadow receiveShadow />
        <Cyl r={MOUTH.r + 0.02} h={0.02} at={[VX, MOUTH.y, FACE + 0.01]} rot={[Math.PI / 2, 0, 0]} color="#3d2c18" center shadow={false} />
        {[-1, 1].flatMap((s) =>
          Array.from({ length: 9 }, (_, row) => {
            const y = 0.4 + row * 0.13;
            const reach = Math.sqrt(MOUTH.r ** 2 - (Math.max(Math.abs(y - MOUTH.y), Math.abs(y + 0.12 - MOUTH.y))) ** 2) - 0.03;
            const inner = 0.3 + Math.max(0, row - 5) * 0.1;
            if (reach - inner < 0.12) return null;
            return (
              <group key={`${s}${row}`}>
                <Box size={[reach - inner, 0.115, 0.14 + (row % 2) * 0.03]} at={[VX + (s * (reach + inner)) / 2, y, FACE + 0.08]} color={row % 2 ? GOLD.face : GOLD.rim} glow={0.2} shadow={false} />
              </group>
            );
          }),
        )}
        {/* the track: a groove between two curbs, along the front and in at the door */}
        <Box size={[sorter.at[0] - VX, TRACK_Y, track.w]} at={[(sorter.at[0] + VX) / 2 - track.w / 4, 0, track.z]} color={STEEL_DARK} />
        <Box size={[track.w, TRACK_Y - 0.002, bend - FACE + 0.1]} at={[VX, 0, (bend + FACE) / 2]} color={STEEL_DARK} />
        <Box size={[sorter.at[0] - VX, 0.09, 0.05]} at={[(sorter.at[0] + VX) / 2 - track.w / 4, TRACK_Y, track.z + track.w / 2 - 0.025]} color={accent} shadow={false} />
        <Box size={[sorter.at[0] - VX - track.w, 0.09, 0.05]} at={[(sorter.at[0] + VX + track.w) / 2, TRACK_Y, track.z - track.w / 2 + 0.025]} color={accent} shadow={false} />
        <Box size={[0.05, 0.09, bend - FACE - MOUTH.out]} at={[VX + track.w / 2 - 0.025, TRACK_Y, (bend + FACE + MOUTH.out) / 2]} color={accent} shadow={false} />
        <Box size={[0.05, 0.09, track.z + track.w / 2 - FACE - MOUTH.out]} at={[VX - track.w / 2 + 0.025, TRACK_Y, (track.z + track.w / 2 + FACE + MOUTH.out) / 2]} color={accent} shadow={false} />
      </Static>
      <group ref={door} position={[VX - MOUTH.r - 0.16, MOUTH.y, FACE + MOUTH.out + 0.02]}>
        <group position={[MOUTH.r + 0.16, 0, 0.11]}>
          <Static moving single>
            <Cyl r={MOUTH.r + 0.12} h={0.2} rot={[Math.PI / 2, 0, 0]} color={STEEL} center />
            <Cyl r={MOUTH.r - 0.12} h={0.26} rot={[Math.PI / 2, 0, 0]} color="#d3dae0" center />
            <Cyl r={MOUTH.r - 0.34} h={0.3} rot={[Math.PI / 2, 0, 0]} color={accent} center />
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2;
              return <Cyl key={i} r={0.07} h={0.32} at={[Math.cos(a) * (MOUTH.r - 0.02), Math.sin(a) * (MOUTH.r - 0.02), 0]} rot={[Math.PI / 2, 0, 0]} color={STEEL_DARK} low center />;
            })}
            {/* the hinge */}
            <Cyl r={0.09} h={1.1} at={[-MOUTH.r - 0.16, 0, -0.06]} color={STEEL_DARK} low center />
            {[-0.35, 0.35].map((y) => (
              <Box key={y} size={[0.4, 0.14, 0.12]} at={[-MOUTH.r - 0.02, y - 0.07, 0.02]} color={STEEL_DARK} />
            ))}
          </Static>
          <group ref={wheel} position={[0, 0, 0.24]}>
            <Static moving single>
              <mesh geometry={WHEEL} material={mat(GOLD.rim)} castShadow />
              {[0, 1, 2].map((i) => (
                <Cyl key={i} r={0.035} h={0.9} rot={[0, 0, (i * Math.PI) / 3]} color={GOLD.rim} low center />
              ))}
              <Cyl r={0.12} h={0.16} at={[0, 0, -0.02]} rot={[Math.PI / 2, 0, 0]} color={GOLD.deep} low center />
            </Static>
          </group>
        </group>
      </group>
      <instancedMesh ref={coins} args={[COIN, COIN_PAINT, COINS]} castShadow frustumCulled={false} />
    </>
  );
}

/** The machine that counts the cash the vans bring: loose coins in at the top, and out along the track one by one. */
function CountingMachine({ accent, working }: { accent: string; working: boolean }) {
  const { at, w, d } = BANK.sorter;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.95, d]} color="#eef1f3" />
        <Box size={[w + 0.03, 0.16, d + 0.03]} color={STEEL_DARK} shadow={false} />
        <Box size={[w + 0.05, 0.1, d + 0.05]} at={[0, 0.95, 0]} color={accent} />
        <Box size={[0.04, 0.6, 0.42]} at={[-w / 2 - 0.005, 0.18, 0]} color={DARK} shadow={false} />
        {/* what it has counted */}
        <Box size={[0.52, 0.3, 0.04]} at={[-0.14, 0.48, d / 2 + 0.01]} color={working ? '#bfeaff' : '#4a5560'} glow={working ? 0.35 : 0} shadow={false} />
        {working && [0.08, 0.13, 0.19].map((bar, i) => <Box key={i} size={[0.09, bar, 0.02]} at={[-0.29 + i * 0.15, 0.51, d / 2 + 0.04]} color={accent} shadow={false} />)}
        <Ball r={0.06} at={[0.32, 0.64, d / 2 + 0.02]} color={working ? '#58c26a' : '#8a8a86'} glow={working ? 0.5 : 0} shadow={false} />
        <mesh geometry={FLARE} material={mat(STEEL)} position={[0.05, 1.22, 0]} scale={[0.72, 0.34, 0.56]} castShadow />
        {working &&
          [
            [-0.18, 0.02, 0.1],
            [0.05, 0.08, -0.08],
            [0.26, 0.02, 0.1],
            [0.08, 0.1, 0.12],
          ].map(([x, y, z], i) => <Cyl key={i} r={0.17} h={0.06} at={[x, 1.36 + y, z]} rot={[0.5 * (i % 2 ? 1 : -1), i, 0.4]} color={i % 2 ? GOLD.face : GOLD.rim} center />)}
      </Static>
    </group>
  );
}

const FLIGHT = { y: BANK.strongroom.h + 0.17, up: 3.1, r: 2.7 };

/** The level-10 upgrade: a landing pad on the strongroom's roof, and a helicopter that lifts off, flies a round and comes back. */
function Helicopter({ accent, working }: { accent: string; working: boolean }) {
  const motion = useMotion();
  const craft = useRef<Group>(null);
  const rotor = useRef<Group>(null);
  useFrame(() => {
    // a struggling bank's stays on the ground
    const p = working ? (motion.t * 0.03) % 1 : 0;
    const ease = (a: number, b: number) => {
      const f = Math.min(1, Math.max(0, (p - a) / (b - a)));
      return f * f * (3 - 2 * f);
    };
    const lift = ease(0.4, 0.52) - ease(0.86, 0.98);
    const round = ease(0.5, 0.88) * Math.PI * 2;
    const flying = lift > 0.001;
    if (craft.current) {
      // the round starts and ends over the pad, and keeps to the side away from the tower
      craft.current.position.set(VX + FLIGHT.r - Math.cos(round) * FLIGHT.r, FLIGHT.y + lift * FLIGHT.up + (flying ? wobble(Math.sin(motion.t * 2)) * 0.05 * lift : 0), VZ + Math.sin(round) * FLIGHT.r * 0.8);
      craft.current.rotation.y = -Math.PI / 2 + round;
    }
    if (rotor.current) rotor.current.rotation.y = working ? motion.t * (flying ? 14 : 3) : 0.6;
  });
  return (
    <>
      <Static>
        <Cyl r={0.95} h={0.05} at={[VX, FLIGHT.y - 0.05, VZ]} color="#4d5862" />
        <Cyl r={0.84} h={0.01} at={[VX, FLIGHT.y, VZ]} color="#f7f4ec" shadow={false} />
        <Cyl r={0.76} h={0.012} at={[VX, FLIGHT.y + 0.002, VZ]} color="#4d5862" shadow={false} />
      </Static>
      <group ref={craft} position={[VX, FLIGHT.y, VZ]}>
        <Static moving single>
          <Blob size={[0.46, 0.27, 0.27]} at={[0.1, 0.36, 0]} color={accent} />
          <Box size={[0.24, 0.2, 0.32]} at={[0.36, 0.34, 0]} color="#cfe9f7" rounded={0.06} />
          <Box size={[0.72, 0.09, 0.09]} at={[-0.58, 0.38, 0]} color={accent} />
          <Box size={[0.16, 0.3, 0.04]} at={[-0.92, 0.38, 0]} color="#ffffff" />
          <Cyl r={0.03} h={0.14} at={[0.05, 0.58, 0]} color={STEEL_DARK} low />
          {[-0.2, 0.2].map((z) => (
            <group key={z}>
              <Box size={[0.8, 0.04, 0.05]} at={[0.08, 0.02, z]} color={STEEL_DARK} />
              {[-0.15, 0.3].map((x) => (
                <Box key={x} size={[0.04, 0.16, 0.04]} at={[x, 0.05, z]} color={STEEL_DARK} />
              ))}
            </group>
          ))}
        </Static>
        <group ref={rotor} position={[0.05, 0.72, 0]}>
          <Static moving single>
            <Box size={[1.5, 0.025, 0.09]} color="#3a434c" />
            <Box size={[0.09, 0.025, 1.5]} color="#3a434c" />
          </Static>
        </group>
      </group>
    </>
  );
}

// ── the clock tower and the banking hall ─────────────────────────────────────

const CLOCK_Y = 2.95;

/** The level-6 upgrade: a stone clock tower, its hands going round on the two sides the camera sees. */
function ClockTower({ accent }: { accent: string }) {
  const motion = useMotion();
  const hands = useRef<(Group | null)[]>([]);
  useFrame(() => {
    hands.current.forEach((g, i) => {
      if (g) g.rotation.z = -motion.t * (i % 2 ? 0.05 : 0.6);
    });
  });
  const { at, w } = BANK.clock;
  const faces: [number, number, number, number][] = [
    [0, 0, w / 2 - 0.04, 0],
    [1, w / 2 - 0.04, 0, Math.PI / 2],
  ];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.3, w]} color={STONE_DARK} />
        <Box size={[w - 0.2, 2.2, w - 0.2]} at={[0, 0.3, 0]} color={STONE} />
        {[-0.2, 0.2].flatMap((o) => [
          <Box key={`z${o}`} size={[0.12, 1.5, 0.03]} at={[o, 0.65, w / 2 - 0.1]} color={PANE} shadow={false} />,
          <Box key={`x${o}`} size={[0.03, 1.5, 0.12]} at={[w / 2 - 0.1, 0.65, o]} color={PANE} shadow={false} />,
        ])}
        <Box size={[w, 0.12, w]} at={[0, 2.38, 0]} color={STONE_DARK} />
        <Box size={[w - 0.08, 0.9, w - 0.08]} at={[0, 2.5, 0]} color={STONE} />
        <Box size={[w + 0.08, 0.1, w + 0.08]} at={[0, 3.4, 0]} color={STONE_DARK} />
        <mesh geometry={PYRAMID} material={mat(accent)} position={[0, 3.85, 0]} scale={[w, 0.7, w]} castShadow />
        <Ball r={0.08} at={[0, 4.24, 0]} color={GOLD.rim} shadow={false} />
        {faces.map(([k, x, z, turn]) => (
          <group key={k} position={[x, CLOCK_Y, z]} rotation={[0, turn, 0]}>
            <Cyl r={0.38} h={0.05} rot={[Math.PI / 2, 0, 0]} color={GOLD.rim} center shadow={false} />
            <Cyl r={0.32} h={0.07} rot={[Math.PI / 2, 0, 0]} color="#fffdf4" center shadow={false} />
            {[0, 1, 2, 3].map((i) => (
              <Box key={i} size={[i % 2 ? 0.08 : 0.04, i % 2 ? 0.04 : 0.08, 0.02]} at={[Math.cos((i * Math.PI) / 2 + Math.PI / 2) * 0.25, Math.sin((i * Math.PI) / 2 + Math.PI / 2) * 0.25 - (i % 2 ? 0.02 : 0.04), 0.035]} color={DARK} shadow={false} />
            ))}
          </group>
        ))}
      </Static>
      {faces.map(([k, x, z, turn]) => (
        <group key={k} position={[x, CLOCK_Y, z]} rotation={[0, turn, 0]}>
          {[0.25, 0.17].map((len, i) => (
            <group
              key={len}
              position={[0, 0, 0.05 + i * 0.012]}
              ref={(el) => {
                hands.current[k * 2 + i] = el;
              }}
            >
              <Box size={[i ? 0.05 : 0.035, len, 0.012]} color={DARK} shadow={false} />
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
/** A roof with four slopes, half a unit from the middle to each side at the foot. */
const PYRAMID = new CylinderGeometry(0, Math.SQRT1_2 * 1.1, 1, 4).rotateY(Math.PI / 4);

const SHIRTS = ['#4f7fd1', '#e8e3d6', '#d65a5a', '#3f9a7a', '#f0b84a', '#8a6ad1'];
const HAIR = ['#3a2a20', '#1f1a18', '#6b4a30'];

/** People standing in line at these spots, facing `turn`. The line grows with Activity. */
function Queue({ spots, turn, min = 1, seed }: { spots: readonly (readonly [number, number])[]; turn: number; min?: number; seed: number }) {
  const motion = useMotion();
  const people = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const n = agentCount(motion, spots.length, min);
    people.current.forEach((g, i) => {
      if (!g) return;
      g.visible = i < n;
      // now and then someone shifts their weight
      g.rotation.y = turn + wobble(Math.sin(motion.t * 0.8 + i * 2.1)) * 0.25;
    });
  });
  return (
    <>
      {spots.map(([x, z], i) => (
        <group
          key={i}
          position={[x, 0, z]}
          ref={(el) => {
            people.current[i] = el;
          }}
        >
          <OfficeWorker shirt={SHIRTS[(i * 5 + seed) % 6]} hair={HAIR[(i + seed) % 3]} />
        </group>
      ))}
    </>
  );
}

/** The banking hall, slot 0: columns, steps and a coin in its gable, with customers waiting at the door. */
function BankingHall({ accent, seed, closed: shut }: ArchetypeProps & { closed: boolean }) {
  const { at, w, d } = BANK.hall;
  const front = d / 2;
  return (
    <>
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.12, d]} color={STONE_DARK} />
          <Box size={[w - 0.16, 0.12, d - 0.2]} at={[0, 0.12, -0.06]} color="#e6dcc4" />
          <Box size={[w - 0.4, 1.55, d - 0.95]} at={[0, 0.24, -0.4]} color={STONE} />
          {[-1.25, -0.75, -0.25, 0.25, 0.75, 1.25].map((x) => (
            <group key={x} position={[x, 0.24, front - 0.42]}>
              <Box size={[0.3, 0.08, 0.3]} color="#fffaf0" shadow={false} />
              <Cyl r={0.105} h={1.4} at={[0, 0.08, 0]} color="#fffaf0" low />
              <Box size={[0.3, 0.08, 0.3]} at={[0, 1.47, 0]} color="#fffaf0" shadow={false} />
            </group>
          ))}
          {/* warm light from tall windows on both sides of the door */}
          {[-1.0, -0.5, 0.5, 1.0].map((x) => (
            <Box key={x} size={[0.26, 0.86, 0.04]} at={[x, 0.5, front - 0.83]} color={shut ? '#7b776d' : '#ffe39a'} glow={shut ? 0 : 0.4} shadow={false} />
          ))}
          <Box size={[0.46, 0.98, 0.05]} at={[0, 0.24, front - 0.83]} color={shut ? '#6f6a5f' : '#7a4a28'} shadow={false} />
          <Box size={[w - 0.1, 0.22, d - 0.3]} at={[0, 1.79, -0.05]} color="#e6dcc4" />
          <Roof w={w} d={d - 0.25} h={0.72} at={[0, 2.01, -0.05]} color={shut ? SHUT : accent} />
          <Roof w={w - 0.5} d={0.06} h={0.52} at={[0, 2.05, front - 0.16]} color="#fffaf0" />
          <CoinSign at={[0, 2.24, front - 0.12]} r={0.19} dull={shut} />
        </Static>
        {shut && (
          <>
            <Box size={[w - 0.4, 0.05, 0.05]} at={[0, 0.66, front - 0.1]} color="#e8c547" shadow={false} />
            <ToLet at={[0, 0.9, front - 0.22]} w={1.3} />
          </>
        )}
      </group>
      {!shut && <Queue spots={HALL_QUEUE} turn={Math.PI / 2} seed={seed} />}
    </>
  );
}
const HALL_QUEUE = [0, 1, 2, 3, 4].map((i) => [9.55 - i * 0.36, 3.05] as const);

// ── along the front ──────────────────────────────────────────────────────────

const ATM_X = [-0.72, 0, 0.72];

/** Three cash machines under a canopy, each with someone at it when it is busy. Out of order when the bank is struggling. */
function CashMachines({ accent, out }: { accent: string; out: boolean }) {
  const { at, w, d } = BANK.atm;
  return (
    <>
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.05, d]} color={PAVING} shadow={false} />
          {ATM_X.map((x) => (
            <group key={x} position={[x, 0.05, -0.12]}>
              <Box size={[0.52, 0.98, 0.42]} color={out ? SHUT : accent} />
              <Box size={[0.4, 0.8, 0.03]} at={[0, 0.1, 0.21]} color="#f3f5f6" shadow={false} />
              <Box size={[0.3, 0.24, 0.03]} at={[0, 0.58, 0.225]} color={out ? '#3a3f4a' : '#aee4ff'} glow={out ? 0 : 0.45} shadow={false} />
              <Box size={[0.2, 0.12, 0.03]} at={[-0.04, 0.38, 0.225]} color={STEEL_DARK} shadow={false} />
              <Box size={[0.28, 0.06, 0.05]} at={[0, 0.22, 0.225]} color={DARK} shadow={false} />
              {!out && <Box size={[0.2, 0.015, 0.12]} at={[0, 0.24, 0.28]} color={NOTES[0]} shadow={false} />}
            </group>
          ))}
          <Box size={[w, 0.08, 0.7]} at={[0, 1.2, -0.02]} color="#f7f4ec" />
          <Box size={[w + 0.02, 0.07, 0.72]} at={[0, 1.27, -0.02]} color={out ? SHUT : accent} />
          {[-1, 1].map((s) => (
            <Box key={s} size={[0.07, 1.16, 0.4]} at={[s * (w / 2 - 0.05), 0.05, -0.12]} color={STEEL} />
          ))}
        </Static>
      </group>
      {!out && <Queue spots={ATM_X.map((x) => [at[0] + x, at[1] + 0.62] as const)} turn={Math.PI} seed={2} />}
    </>
  );
}

const PALLETS = [-1.8, -0.6, 0.6, 1.8];

function PalletRow({ index }: { index: 0 | 1 }) {
  const { at, w, d } = BANK.pallets[index];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#cfc8b8" shadow={false} />
        {PALLETS.map((x) => (
          <Box key={x} size={[1.02, 0.08, 1.0]} at={[(x * w) / 4.8, 0.05, 0]} color={STEEL_DARK} shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Pallets of gold bars, banknotes and coins beside the cash vans. A weak bank has fewer, a struggling one next to nothing. */
function Riches({ index, seed, health }: ArchetypeProps & { index: 0 | 1 }) {
  const { at, w } = BANK.pallets[index];
  const h = HEALTH.indexOf(health);
  const full = h <= 0 ? 1 : h === 1 ? 3 : 4;
  return (
    <>
      <PalletRow index={index} />
      <group position={[at[0], 0.13, at[1]]}>
        <Static>
          {PALLETS.slice(0, full).map((x, i) => {
            const kind = (i + index + seed) % 4;
            return (
              <group key={x} position={[(x * w) / 4.8, 0, 0]}>
                {kind === 0 ? <BarPile /> : kind === 2 ? <CoinPile seed={seed + i} /> : <NotePile color={NOTES[(i + seed + index) % NOTES.length]} />}
              </group>
            );
          })}
        </Static>
      </group>
    </>
  );
}

// ── branches ─────────────────────────────────────────────────────────────────

/** A branch: a low building with a glass front under a striped awning, and a coin over the door. */
function Branch({ index, accent, seed, closed: shut }: ArchetypeProps & { index: 0 | 1; closed: boolean }) {
  const { at, w, d } = BANK.branches[index];
  const h = 1.15;
  const depth = d - 0.45;
  const stripes = Math.round(w / 0.28);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color={PAVING} shadow={false} />
        <Box size={[w - 0.1, h, depth]} at={[0, 0.05, -0.2]} color={shut ? '#cfc9bb' : STONE} />
        <Box size={[w, 0.16, depth + 0.1]} at={[0, h, -0.2]} color={shut ? SHUT : accent} />
        <Box size={[w - 0.2, 0.03, depth - 0.1]} at={[0, h + 0.15, -0.2]} color="#eeeae0" shadow={false} />
        {/* the awning over the glass */}
        {Array.from({ length: stripes }, (_, i) => (
          <Box key={i} size={[(w - 0.1) / stripes, 0.04, 0.42]} at={[-w / 2 + 0.05 + ((i + 0.5) * (w - 0.1)) / stripes, 0.9, depth / 2 - 0.02]} rot={[0.32, 0, 0]} color={i % 2 ? '#ffffff' : shut ? SHUT : accent} shadow={i % 2 === 0} />
        ))}
        {/* the door */}
        <Box size={[0.56, 0.78, 0.07]} at={[w / 2 - 0.62, 0.05, depth / 2 - 0.2]} color={shut ? '#6f6a5f' : '#7a4a28'} shadow={false} />
        {/* on the roof: cooling, and sun panels */}
        {[-1.7, -1.1].map((x) => (
          <group key={x} position={[x, h + 0.17, -0.25]}>
            <Box size={[0.42, 0.24, 0.42]} color={STEEL} />
            <Cyl r={0.15} h={0.03} at={[0, 0.24, 0]} color={DARK} low shadow={false} />
          </group>
        ))}
        {[-0.3, 0.35, 1.0].map((x) => (
          <Box key={x} size={[0.56, 0.04, 0.62]} at={[x, h + 0.28, -0.25]} rot={[0.35, 0, 0]} color="#2f5f9e" />
        ))}
        <group position={[w / 2 - 0.42, h + 0.16, -0.05]} rotation={[0, Math.PI / 4, 0]}>
          <Box size={[0.08, 0.16, 0.08]} color={STEEL_DARK} shadow={false} />
          <CoinSign at={[0, 0.44, 0]} r={0.32} dull={shut} />
        </group>
      </Static>
      <ActivityWindows at={[-0.45, 0.05, -0.2]} w={w - 1.05} d={depth} floors={1} floorHeight={1.24} baseHeight={0.14} cols={6} seed={seed + index} closed={shut} darkColor={PANE} />
      {shut && <ToLet at={[-0.5, 0.22, depth / 2 + 0.2]} w={1.0} />}
    </group>
  );
}

// ── the savings garden ───────────────────────────────────────────────────────

/** The trees, each taller than the one before: x, and height. */
const TREES: [number, number][] = [
  [-1.62, 0.62],
  [-0.92, 0.92],
  [-0.12, 1.26],
  [0.74, 1.62],
  [1.58, 2.0],
];
const TREE_Z = -0.55;
const FALLING = 6;

function GardenBeds() {
  const { w, d } = BANK.garden;
  return (
    <>
      <Box size={[w, 0.05, d]} color={PAVING} shadow={false} />
      <Box size={[w - 0.2, 0.12, 1.5]} at={[0, 0.04, TREE_Z]} color={STONE_DARK} shadow={false} />
      <Box size={[w - 0.36, 0.03, 1.34]} at={[0, 0.15, TREE_Z]} color="#86bf62" shadow={false} />
    </>
  );
}

/** Savings that grow: a row of trees from a seedling to a full-grown one, with coins for fruit. Bare when the bank is struggling. */
function SavingsGarden({ health, accent }: ArchetypeProps) {
  const motion = useMotion();
  const fruit = useRef<InstancedMesh>(null);
  const { at, d } = BANK.garden;
  const tended = HEALTH.indexOf(health) > 0;
  useFrame(() => {
    const m = fruit.current;
    if (!m) return;
    for (let i = 0; i < FALLING; i++) {
      const [x, h] = TREES[2 + (i % 3)];
      const p = (motion.t * 0.16 + i * 0.41) % 1;
      const fall = Math.max(0, (p - 0.6) / 0.25);
      const from = h * 0.62;
      const a = Math.PI / 4 + Math.sin(i * 2.7) * 0.9;
      const r = h * 0.3;
      dummy.position.set(x + Math.cos(a) * r, Math.max(0.24, 0.17 + from - fall * fall * from), TREE_Z + Math.sin(a) * r);
      dummy.rotation.set(0, Math.PI / 4 + fall * 3, 0);
      dummy.scale.setScalar(p > 0.9 ? 0.0001 : 0.09);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <GardenBeds />
        {TREES.map(([x, h], t) => (
          <group key={x} position={[x, 0.17, TREE_Z]}>
            <Cyl r={0.035 + h * 0.03} h={h * 0.5} color="#8a5a34" low />
            {tended ? (
              <>
                <Blob size={[h * 0.33, h * 0.32, h * 0.33]} at={[0, h * 0.68, 0]} rot={[0, t, 0]} color={LEAF} />
                <Blob size={[h * 0.2, h * 0.2, h * 0.2]} at={[h * 0.12, h * 0.94, 0.02]} rot={[0.4, t, 0]} color="#6cbc5c" />
                {Array.from({ length: 2 + t * 2 }, (_, i) => {
                  const a = Math.PI / 4 + (((i * 0.618 + 0.3) % 1) - 0.5) * 2.8;
                  const rise = -0.35 + ((i * 0.37 + 0.2) % 1) * 1.25;
                  const out = Math.cos(rise) * h * 0.31;
                  return (
                    <group key={i} position={[Math.cos(a) * out, h * (0.68 + Math.sin(rise) * 0.3), Math.sin(a) * out]} rotation={[0, Math.PI / 2 - a, 0]}>
                      <Cyl r={0.085} h={0.04} rot={[Math.PI / 2, 0, 0]} color={GOLD.rim} low center shadow={false} />
                      <Cyl r={0.055} h={0.05} rot={[Math.PI / 2, 0, 0]} color={GOLD.face} low center shadow={false} />
                    </group>
                  );
                })}
              </>
            ) : (
              [0.5, -0.5].map((lean) => <Cyl key={lean} r={0.03} h={h * 0.45} at={[lean * h * 0.24, h * 0.6, 0]} rot={[0, 0, -lean]} color="#8a6a4a" low center />)
            )}
          </group>
        ))}
        {/* a bench each side of a bed of flowers */}
        {[-1.35, 1.35].map((x) => (
          <group key={x} position={[x, 0.05, d / 2 - 0.42]}>
            <Box size={[1.0, 0.06, 0.28]} at={[0, 0.2, 0]} color="#a37444" />
            {[-0.38, 0.38].map((o) => (
              <Box key={o} size={[0.06, 0.2, 0.24]} at={[o, 0, 0]} color={STEEL_DARK} shadow={false} />
            ))}
          </group>
        ))}
        <Cyl r={0.42} h={0.2} at={[0, 0.05, d / 2 - 0.5]} color={STONE} />
        <Cyl r={0.35} h={0.02} at={[0, 0.25, d / 2 - 0.5]} color={tended ? '#6b8f45' : '#8a7a5a'} shadow={false} />
        {tended &&
          Array.from({ length: 7 }, (_, i) => {
            const a = (i / 6) * Math.PI * 2;
            const r = i === 6 ? 0 : 0.23;
            return <Cone key={i} r={0.09} h={0.2} at={[Math.cos(a) * r, 0.26, d / 2 - 0.5 + Math.sin(a) * r]} color={i % 2 ? '#ffffff' : accent} />;
          })}
      </Static>
      {tended && <instancedMesh ref={fruit} args={[COIN, COIN_PAINT, FALLING]} frustumCulled={false} />}
    </group>
  );
}

// ── the giant cash machine ───────────────────────────────────────────────────

const MACHINE = { w: 2.0, h: 2.3, d: 1.0, z: -0.8 };

/** A cash machine as tall as a house: a card goes in, a banknote as big as a door comes out, and people line up for it. */
function GiantMachine({ accent, seed, closed: shut }: ArchetypeProps & { closed: boolean }) {
  const motion = useMotion();
  const note = useRef<Group>(null);
  const card = useRef<Group>(null);
  const { at, w, d } = BANK.machine;
  const front = MACHINE.z + MACHINE.d / 2;
  useFrame(() => {
    const p = (motion.t * 0.09) % 1;
    const ease = (a: number, b: number) => {
      const f = Math.min(1, Math.max(0, (p - a) / (b - a)));
      return f * f * (3 - 2 * f);
    };
    // the card goes in, the note slides out and is taken, the card comes back
    if (card.current) card.current.position.z = front + 0.2 - 0.36 * (ease(0.04, 0.16) - ease(0.8, 0.92));
    if (note.current) {
      note.current.position.z = front - 0.38 + ease(0.3, 0.5) * 0.62 + ease(0.66, 0.74) * 0.25;
      note.current.visible = p > 0.28 && p < 0.74;
    }
  });
  return (
    <>
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.06, d]} color={shut ? '#bdb8ac' : PAVING} shadow={false} />
          <group position={[0, 0.06, MACHINE.z]}>
            <Box size={[MACHINE.w, MACHINE.h, MACHINE.d]} color={shut ? SHUT : accent} rounded={0.08} />
            <Box size={[MACHINE.w - 0.24, MACHINE.h - 0.5, 0.05]} at={[0, 0.16, MACHINE.d / 2]} color="#f3f5f6" shadow={false} />
            <Box size={[MACHINE.w + 0.1, 0.16, MACHINE.d + 0.1]} at={[0, MACHINE.h - 0.04, 0]} color="#f3f5f6" />
            {/* the screen, with savings going up on it */}
            <Box size={[1.06, 0.74, 0.05]} at={[-0.24, 1.14, MACHINE.d / 2 + 0.02]} color={DARK} shadow={false} />
            <Box size={[0.96, 0.64, 0.05]} at={[-0.24, 1.19, MACHINE.d / 2 + 0.03]} color={shut ? '#48515a' : '#aee4ff'} glow={shut ? 0 : 0.4} shadow={false} />
            {!shut && [0.14, 0.24, 0.34, 0.48].map((bar, i) => <Box key={i} size={[0.14, bar, 0.03]} at={[-0.57 + i * 0.22, 1.24, MACHINE.d / 2 + 0.06]} color={i === 3 ? GOLD.rim : accent} shadow={false} />)}
            {/* the card's slot and the keys */}
            <Box size={[0.4, 0.08, 0.06]} at={[0.6, 1.5, MACHINE.d / 2 + 0.02]} color={DARK} shadow={false} />
            {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <Box key={`${r}${c}`} size={[0.1, 0.08, 0.05]} at={[0.46 + c * 0.14, 1.14 + r * 0.11, MACHINE.d / 2 + 0.02]} color={STEEL_DARK} shadow={false} />))}
            {/* where the money comes out, over a shelf */}
            <Box size={[1.3, 0.16, 0.06]} at={[0, 0.7, MACHINE.d / 2 + 0.02]} color={DARK} shadow={false} />
            <Box size={[1.4, 0.06, 0.3]} at={[0, 0.6, MACHINE.d / 2 + 0.14]} color={STEEL} />
            <CoinSign at={[0, MACHINE.h + 0.42, 0]} r={0.34} dull={shut} />
          </group>
          {[-1.7, 1.7].map((x) => (
            <group key={x} position={[x, 0.06, MACHINE.z]}>
              <Box size={[0.5, 0.26, 0.5]} color={STONE} />
              <Ball r={0.27} at={[0, 0.42, 0]} color={shut ? '#9a8a5c' : LEAF} />
            </group>
          ))}
        </Static>
        {!shut && (
          <>
            <group ref={card} position={[0.6, 1.6, front]}>
              <Static moving single>
                <Box size={[0.3, 0.03, 0.4]} color={accent} />
                <Box size={[0.305, 0.032, 0.08]} at={[0, 0, 0.1]} color={GOLD.face} />
              </Static>
            </group>
            <group ref={note} position={[0, 0.8, front]}>
              <Static moving single>
                <Box size={[1.1, 0.03, 0.6]} color={NOTES[0]} />
                <Box size={[0.98, 0.034, 0.48]} color="#bfe0bd" />
                <Cyl r={0.15} h={0.036} color={NOTES[0]} />
              </Static>
            </group>
          </>
        )}
        {shut && <ToLet at={[0, 0.9, front + 0.12]} w={1.5} />}
      </group>
      {!shut && <Queue spots={MACHINE_QUEUE} turn={Math.PI} seed={seed} />}
    </>
  );
}
const MACHINE_QUEUE = [
  [2.6, 12.35],
  [2.75, 12.75],
  [2.55, 13.15],
  [3.0, 13.3],
  [3.4, 13.2],
  [3.8, 13.3],
] as const;
