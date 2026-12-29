import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, ExtrudeGeometry, LatheGeometry, Object3D, Path, Shape, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS } from '../../config/companies';
import { HEALTH } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { CashVan, OfficeWorker, Workers, type Lane } from '../agents';
import { wobble } from '../calm';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Blob, Box, Car, Cyl, mat, Roof, TreeModel } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { BarPile, COIN, COIN_PAINT, CoinPile, CoinSign, GOLD, NotePile, NOTES } from './money';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, closedByDecline, openBays, Slots, TIER_BAYS, ToLet, upgradeDone, Weeds, type SlotDesign } from './shared';
import { BANK } from './siteFootprints';
import { BANK_LOBBY, bankFloors, bankWalls, STOREY } from './sitePlan';
import type { ArchetypeProps } from './types';
import { COIN_R, coinAt, COINS, doorAt, TRACK_LENGTH, trackAt, wheelAt } from './vault';
import { Many } from '../movers';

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
 * Behind them come two branches, a small garden (tier 2) and a regional
 * office (tier 3).
 *
 * Activity sets how often the vault opens, the lift, the queues, the lit
 * windows and how many cars and vans move. Decline closes the front-most
 * building first, with a TO LET board. A struggling bank keeps its head office,
 * but the vault stays shut, the garden dries out and the pallets nearly empty.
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
    built: (p) => <Garden {...p} />,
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
    at: [BANK.office.at[0], BANK.office.at[1]],
    w: BANK.office.w,
    d: BANK.office.d,
    h: 2.1,
    crane: [5.5, 13.3],
    built: (p) => <RegionalOffice {...p} closed={closed(p, 4)} />,
    partial: () => (
      <group position={[BANK.office.at[0], 0, BANK.office.at[1]]}>
        <Static>
          <Box size={[BANK.office.w, 0.05, BANK.office.d]} color={PAVING} shadow={false} />
          <Box size={[OFFICE.w, 0.9, OFFICE.d]} at={[0, 0.05, OFFICE.z]} color={STONE} />
          {[-1.6, -0.55, 0.55, 1.6].flatMap((x) => [-0.8, 0.8].map((z) => <Box key={`${x}${z}`} size={[0.12, 1.6, 0.12]} at={[x, 0.05, OFFICE.z + z]} color={STEEL_DARK} />))}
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
/** The room behind the opening, and the thickness of the wall in front of it. */
const ROOM = { w: 2.3, d: 1.4 };
const WALL = 0.12;
const PLATE = '#c4ccd3';
/** The strongroom's front wall with its round hole, standing on the ground, `WALL` thick. */
const VAULT_FRONT = (() => {
  const { w, h } = BANK.strongroom;
  const s = new Shape().moveTo(-w / 2, 0).lineTo(w / 2, 0).lineTo(w / 2, h).lineTo(-w / 2, h).closePath();
  s.holes.push(new Path().absarc(0, MOUTH.y, MOUTH.r + 0.01, 0, Math.PI * 2, true));
  return new ExtrudeGeometry(s, { depth: WALL, bevelEnabled: false, curveSegments: 24 });
})();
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
          {/* a hollow box: a front with a round hole in it, and a lit room behind */}
          <mesh geometry={VAULT_FRONT} material={mat(PLATE)} position={[0, 0, d / 2 - WALL]} castShadow receiveShadow />
          <Box size={[w, h, d - WALL - ROOM.d]} at={[0, 0, -(WALL + ROOM.d) / 2]} color={PLATE} />
          {[-1, 1].map((s) => (
            <Box key={s} size={[w / 2 - ROOM.w / 2, h, ROOM.d]} at={[(s * (w / 2 + ROOM.w / 2)) / 2, 0, d / 2 - WALL - ROOM.d / 2]} color={PLATE} />
          ))}
          <Box size={[ROOM.w, 0.14, ROOM.d]} at={[0, h - 0.14, d / 2 - WALL - ROOM.d / 2]} color={PLATE} />
          <Box size={[w + 0.02, TRACK_Y - 0.01, d + 0.02]} color={STEEL_DARK} shadow={false} />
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
        <mesh geometry={COLLAR} material={mat(STEEL_DARK)} position={[VX, MOUTH.y, FACE - 0.01]} scale={[1, 1, MOUTH.out]} castShadow receiveShadow />
        {/* the room: pale walls and floor under a lamp, gold bars stacked on shelves down the side the camera sees */}
        <group position={[VX, 0, FACE - WALL]}>
          <Box size={[ROOM.w, TRACK_Y, ROOM.d]} at={[0, 0, -ROOM.d / 2]} color="#b9c2ca" glow={0.45} shadow={false} />
          <Box size={[ROOM.w, 2, 0.02]} at={[0, TRACK_Y, -ROOM.d + 0.01]} color="#dfe4e8" glow={0.5} shadow={false} />
          <Box size={[0.02, 2, ROOM.d]} at={[-ROOM.w / 2 + 0.01, TRACK_Y, -ROOM.d / 2]} color="#cfd6dc" glow={0.45} shadow={false} />
          {[0, 1, 2].flatMap((column) =>
            [0, 1, 2, 3].flatMap((row) =>
              Array.from({ length: 6 - column * 2 - (row === 0 && column < 2 ? 1 : 0) }, (_, layer) => (
                <group key={`${column}${row}${layer}`} position={[-ROOM.w / 2 + 0.17 + column * 0.27, TRACK_Y + layer * 0.12, -0.2 - row * 0.3]}>
                  <Box size={[0.25, 0.105, 0.27]} color={GOLD.rim} glow={0.4} shadow={false} />
                  <Box size={[0.19, 0.012, 0.21]} at={[0, 0.105, 0]} color={GOLD.face} glow={0.5} shadow={false} />
                </group>
              )),
            ),
          )}
        </group>
        {/* the track: a groove between two curbs, along the front and in at the door */}
        <Box size={[sorter.at[0] - VX + track.w / 2, TRACK_Y, track.w]} at={[(sorter.at[0] + VX) / 2 - track.w / 4, 0, track.z]} color={STEEL_DARK} />
        <Box size={[track.w, TRACK_Y - 0.002, bend - FACE + 0.1]} at={[VX, 0, (bend + FACE) / 2]} color={STEEL_DARK} />
        <Box size={[sorter.at[0] - VX + track.w / 2, 0.09, 0.05]} at={[(sorter.at[0] + VX) / 2 - track.w / 4, TRACK_Y, track.z + track.w / 2 - 0.025]} color={accent} shadow={false} />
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
      <Many ref={coins} args={[COIN, COIN_PAINT, COINS]} castShadow frustumCulled={false} />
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

/** A branch: a small stone building with a glass front all lit inside, a glass door in the middle, and the bank's sign above. */
function Branch({ index, accent, closed: shut }: ArchetypeProps & { index: 0 | 1; closed: boolean }) {
  const { at, w, d } = BANK.branches[index];
  const h = 1.5;
  const depth = d - 0.4;
  const front = depth / 2 - 0.15;
  const side = w / 2 - 0.05;
  const lit = shut ? '#7f8a92' : '#ffeebc';
  const glow = shut ? 0 : 0.3;
  const pane = (w - 1.5) / 4;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color={PAVING} shadow={false} />
        <Box size={[w - 0.1, h - 0.05, depth]} at={[0, 0.05, -0.15]} color={shut ? '#cfc9bb' : STONE} />
        {/* two tall panes each side of the door, in dark frames */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (0.42 + pane), 0, front]}>
            <Box size={[pane * 2 + 0.06, 0.8, 0.04]} at={[0, 0.16, 0]} color={DARK} shadow={false} />
            {[-1, 1].map((o) => (
              <Box key={o} size={[pane - 0.05, 0.7, 0.05]} at={[(o * pane) / 2, 0.21, 0.005]} color={lit} glow={glow} shadow={false} />
            ))}
          </group>
        ))}
        <Box size={[0.64, 0.9, 0.05]} at={[0, 0.05, front]} color={DARK} shadow={false} />
        {[-0.145, 0.145].map((x) => (
          <Box key={x} size={[0.24, 0.8, 0.06]} at={[x, 0.08, front + 0.005]} color={shut ? '#5d6870' : PANE} shadow={false} />
        ))}
        {/* one wide pane round the corner */}
        <Box size={[0.04, 0.8, depth - 0.5]} at={[side, 0.16, -0.15]} color={DARK} shadow={false} />
        <Box size={[0.05, 0.7, depth - 0.6]} at={[side + 0.005, 0.21, -0.15]} color={lit} glow={glow} shadow={false} />
        {/* the sign: a band in the company's color, with a coin over the door */}
        <Box size={[w, 0.32, depth + 0.12]} at={[0, 1.08, -0.15]} color={shut ? SHUT : accent} />
        <CoinSign at={[0, 1.24, front + 0.1]} r={0.2} dull={shut} />
        <Box size={[w - 0.1, 0.12, depth]} at={[0, 1.42, -0.15]} color="#eeeae0" />
        <Box size={[w - 0.3, 0.02, depth - 0.2]} at={[0, 1.54, -0.15]} color={STONE_DARK} shadow={false} />
        {[-w / 2 + 0.6, -w / 2 + 1.15].map((x) => (
          <group key={x} position={[x, 1.55, -0.2]}>
            <Box size={[0.4, 0.22, 0.4]} color={STEEL} />
            <Cyl r={0.14} h={0.03} at={[0, 0.22, 0]} color={DARK} low shadow={false} />
          </group>
        ))}
      </Static>
      {shut && <ToLet at={[-1.3, 0.3, front + 0.1]} w={1.0} />}
    </group>
  );
}

// ── the garden ───────────────────────────────────────────────────────────────

/** Where the trees stand, and their size. */
const TREES: [number, number, number][] = [
  [-1.6, -0.95, 0.72],
  [-0.65, -1.05, 0.6],
  [0.35, -0.95, 0.75],
  [1.4, -1.0, 0.62],
  [-1.65, 0.1, 0.58],
];

function GardenBeds() {
  const { w, d } = BANK.garden;
  return (
    <>
      <Box size={[w, 0.05, d]} color={PAVING} shadow={false} />
      <Box size={[w - 0.2, 0.08, 1.2]} at={[0, 0.03, -0.85]} color="#86bf62" shadow={false} />
      <Box size={[0.9, 0.08, 1.6]} at={[-w / 2 + 0.55, 0.029, 0.5]} color="#86bf62" shadow={false} />
    </>
  );
}

/** A small garden for customers and staff: trees, benches and a bed of flowers. It dries out when the bank is struggling. */
function Garden({ health, accent }: ArchetypeProps) {
  const { at } = BANK.garden;
  const tended = HEALTH.indexOf(health) > 0;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <GardenBeds />
        {TREES.map(([x, z, size], i) => (
          <group key={i} position={[x, 0.1, z]} scale={size}>
            <TreeModel color={tended ? (i % 2 ? '#5fb04a' : '#4fa83d') : '#a8955a'} />
          </group>
        ))}
        {[-0.35, 1.25].map((x) => (
          <group key={x} position={[x, 0.05, 0.05]}>
            <Box size={[1.0, 0.06, 0.28]} at={[0, 0.2, 0]} color="#a37444" />
            {[-0.38, 0.38].map((o) => (
              <Box key={o} size={[0.06, 0.2, 0.24]} at={[o, 0, 0]} color={STEEL_DARK} shadow={false} />
            ))}
          </group>
        ))}
        <Cyl r={0.48} h={0.2} at={[0.5, 0.05, 0.9]} color={STONE} />
        <Cyl r={0.4} h={0.02} at={[0.5, 0.25, 0.9]} color={tended ? '#6b8f45' : '#8a7a5a'} shadow={false} />
        {tended &&
          Array.from({ length: 7 }, (_, i) => {
            const a = (i / 6) * Math.PI * 2;
            const r = i === 6 ? 0 : 0.25;
            return <Ball key={i} r={0.09} at={[0.5 + Math.cos(a) * r, 0.33, 0.9 + Math.sin(a) * r]} color={i % 2 ? '#ffffff' : accent} shadow={false} />;
          })}
      </Static>
    </group>
  );
}

// ── the regional office ──────────────────────────────────────────────────────

/** Its walls, and where they stand on the slot. */
const OFFICE = { w: 3.5, d: 1.9, floors: 2, z: -0.4 };
const OFFICE_H = 0.25 + OFFICE.floors * STOREY;

/** The regional office: two plain storeys of windows with a flat roof, lower than the banking hall. */
function RegionalOffice({ accent, seed, closed: shut }: ArchetypeProps & { closed: boolean }) {
  const { at, w, d } = BANK.office;
  const front = OFFICE.z + OFFICE.d / 2;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color={shut ? '#bdb8ac' : PAVING} shadow={false} />
        <Box size={[OFFICE.w, OFFICE_H, OFFICE.d]} at={[0, 0.05, OFFICE.z]} color={shut ? '#cfc9bb' : STONE} />
        <Box size={[OFFICE.w + 0.04, 0.12, OFFICE.d + 0.04]} at={[0, 0.05, OFFICE.z]} color={STONE_DARK} shadow={false} />
        <Box size={[OFFICE.w + 0.12, 0.2, OFFICE.d + 0.12]} at={[0, OFFICE_H + 0.05, OFFICE.z]} color={shut ? SHUT : accent} />
        <Box size={[OFFICE.w - 0.1, 0.02, OFFICE.d - 0.1]} at={[0, OFFICE_H + 0.25, OFFICE.z]} color="#eeeae0" shadow={false} />
        {/* on the roof: the stairs' hut, and cooling */}
        <Box size={[0.8, 0.42, 0.7]} at={[-1.0, OFFICE_H + 0.25, OFFICE.z - 0.3]} color={STONE} />
        {[0.4, 1.05].map((x) => (
          <group key={x} position={[x, OFFICE_H + 0.26, OFFICE.z - 0.25]}>
            <Box size={[0.42, 0.24, 0.42]} color={STEEL} />
            <Cyl r={0.15} h={0.03} at={[0, 0.24, 0]} color={DARK} low shadow={false} />
          </group>
        ))}
        {/* the door in its porch */}
        <Box size={[0.95, 1.05, 0.3]} at={[0, 0.05, front + 0.1]} color={STONE_DARK} />
        <Box size={[1.05, 0.08, 0.42]} at={[0, 1.1, front + 0.14]} color={shut ? SHUT : accent} />
        <Box size={[0.6, 0.86, 0.04]} at={[0, 0.05, front + 0.25]} color={shut ? '#5d6870' : PANE} shadow={false} />
        {[-1.35, 1.35].map((x) => (
          <group key={x} position={[x, 0.05, d / 2 - 0.5]}>
            <Box size={[1.0, 0.18, 0.4]} color={STONE_DARK} />
            {[-0.28, 0, 0.28].map((o) => (
              <Ball key={o} r={0.17} at={[o, 0.26, 0]} color={shut ? '#a8955a' : '#55a94e'} />
            ))}
          </group>
        ))}
      </Static>
      <ActivityWindows at={[0, 0.05, OFFICE.z]} w={OFFICE.w - 0.02} d={OFFICE.d - 0.02} floors={OFFICE.floors} floorHeight={STOREY} baseHeight={0.27} cols={4} seed={seed + 3} closed={shut} darkColor={PANE} />
      {shut && <ToLet at={[-1.12, 0.6, front + 0.12]} w={1.0} />}
    </group>
  );
}
