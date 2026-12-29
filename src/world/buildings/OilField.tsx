import { Fragment, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshStandardMaterial, type Group, type Mesh } from 'three';
import { SITE_TIERS } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { Tanker, Workers, type Lane } from '../agents';
import { Ball, Box, Cone, Cyl, GEO, mat, Roof, Rope, type Vec3 } from '../kit';
import { Static } from '../Static';
import { useMotion } from '../motion';
import { BAY_Z, BayLines, BayVehicles, BUILD_W, ClosedBay, DOCK_X, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { UpgradeSite } from '../construction/UpgradeSite';
import { OIL, OIL_PIPES } from './siteFootprints';
import { derrickBands, derrickHeight, flareHeight, RIG_FLOOR } from './sitePlan';
import { crewMax } from '../../engine/visual';
import { wobble } from '../calm';
import type { ArchetypeProps } from './types';
import { Lone } from '../movers';

/*
 * Oil field on the shared plan (see shared.tsx): origin at the lot's back
 * corner, rows growing toward the camera.
 *
 *   back corner     the drilling rig (tallest)
 *   back edge       control hut and the flare stack
 *   front-right     the first tank, beside the tanker bays
 *   front of rows   pumpjacks: two in row 1 (one a tier-1 pad), one more in each later row
 *   back-left edge  a separator (tier 2) and the gas processing unit (tier 3, tall)
 *   toward the front tank pairs (tiers 2 and 3)
 *
 * Pipes (OIL_PIPES in siteFootprints.ts) join every well to a tank, and the
 * tanks to the loading arms.
 *
 * Activity sets the pumpjacks' pace, how fast the rig drills, the flare's size and the tanker traffic.
 * Decline shuts in the newest pumpjacks first; struggling puts the flare out,
 * rusts the tanks and lets dry scrub into the yard.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on an oil site. */
const TALL_DERRICK = 0;
const BIG_FLARE = 1;
const CONTROL_CENTRE = 2;

/** Pumpjacks in build order: the first is there from the start, then slots 0, 1 and 3. */
const PUMPJACKS = OIL.pumpjacks.map(([x, z]): [number, number] => [x, z]);
const PUMPJACK_SLOT = [-1, 0, 1, 3];
const DRY_SCRUB = ['#b8a55a', '#a39248', '#c7b46a'];
const PROCESSING: [number, number] = [2.2, 11.4];

const LANES: Lane[][] = [
  [
    [10.9, 0.5, 10.9, 5.6],
    [1.2, 5.8, 10.6, 5.8],
  ],
  [
    [10.9, 6.4, 10.9, 9.6],
    [2.4, 9.9, 10.6, 9.9],
  ],
  [
    [10.9, 10.4, 10.9, 13.6],
    [3.8, 13.8, 10.6, 13.8],
  ],
];

const SLOTS: SlotDesign[] = [
  {
    at: PUMPJACKS[1],
    w: 2.2,
    d: 1.0,
    h: 1.8,
    crane: [7.4, 3.0],
    built: (p) => <PumpjackUnit index={1} {...p} />,
    partial: () => <PumpjackBase at={PUMPJACKS[1]} />,
  },
  {
    at: PUMPJACKS[2],
    w: 2.2,
    d: 1.0,
    h: 1.8,
    crane: [2.8, 7.0],
    built: (p) => <PumpjackUnit index={2} {...p} />,
    partial: () => <PumpjackBase at={PUMPJACKS[2]} />,
  },
  {
    at: [8.2, 8.4],
    w: 4.6,
    d: 2.1,
    h: 2.2,
    crane: [10.6, 6.8],
    built: (p) => <TankPair at={[8.2, 8.4]} {...p} />,
    partial: () => <TankPair at={[8.2, 8.4]} bare />,
  },
  {
    at: PUMPJACKS[3],
    w: 2.2,
    d: 1.0,
    h: 1.8,
    crane: [5.0, 10.8],
    built: (p) => <PumpjackUnit index={3} {...p} />,
    partial: () => <PumpjackBase at={PUMPJACKS[3]} />,
  },
  {
    at: PROCESSING,
    w: 2.6,
    d: 3.8,
    h: 4.5,
    crane: [4.4, 10.2],
    built: (p) => <ProcessingUnit {...p} />,
    partial: () => (
      <group position={[PROCESSING[0], 0, PROCESSING[1]]}>
        <Box size={[2.4, 0.3, 3.6]} color="#9a948a" />
        {[1.0, -0.4].map((z) => (
          <Cyl key={z} r={0.42} h={1.8} at={[-0.4, 0.3, z]} color="#cfc8ba" />
        ))}
      </group>
    ),
  },
  {
    at: [8.4, 12.4],
    w: 4.6,
    d: 2.1,
    h: 2.2,
    crane: [10.8, 10.6],
    built: (p) => <TankPair at={[8.4, 12.4]} {...p} />,
    partial: () => <TankPair at={[8.4, 12.4]} bare />,
  },
];

function builtPumpjacks(slots: SlotState[]): number {
  return PUMPJACK_SLOT.filter((s) => s < 0 || isBuilt(slots, s)).length;
}

export function OilField(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier } = props;
  const h = HEALTH.indexOf(health);
  const derrickH = derrickHeight(scale, upgradeDone(props, TALL_DERRICK));
  const centre = upgradeDone(props, CONTROL_CENTRE);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  return (
    <group>
      <DrillingRig h={derrickH} sections={derrickBands(scale)} accent={accent} drilling={h >= 1} />

      {/* control hut and flare stack along the back edge */}
      <Static>
        {/* the last upgrade turns the control hut into a two-storey control centre with a radio mast */}
        <Box size={centre ? [2.4, 1.3, 1.6] : [1.8, 1.3, 1.2]} at={[5.6, 0, 1.2]} color="#ece3cf" rounded={0.08} />
        {centre && <Box size={[2.1, 1.0, 1.4]} at={[5.6, 1.3, 1.2]} color="#f4ecdc" rounded={0.08} />}
        <Roof w={centre ? 2.5 : 2.0} d={centre ? 1.8 : 1.4} h={0.5} at={[5.6, centre ? 2.3 : 1.3, 1.2]} color={accent} />
        <Box size={[centre ? 1.6 : 1.0, 0.4, 0.06]} at={[5.6, 0.6, centre ? 2.02 : 1.82]} color={h <= 0 ? '#5a554e' : '#8fb4cf'} shadow={false} />
        {centre && (
          <>
            <Box size={[1.4, 0.4, 0.06]} at={[5.6, 1.7, 1.92]} color={h <= 0 ? '#5a554e' : '#8fb4cf'} shadow={false} />
            <Cyl r={0.04} h={1.6} at={[5.0, 2.8, 1.0]} color="#cfd8dc" low />
            <Cyl r={0.04} h={1.0} at={[6.2, 2.8, 1.0]} color="#cfd8dc" low />
          </>
        )}
      </Static>
      <Flare at={[OIL.flare.at[0], OIL.flare.at[1]]} lit={h >= 1} big={upgradeDone(props, BIG_FLARE)} />
      {/* level 10: floodlights round the yard */}
      {centre && OIL.floodlights.filter(([, z]) => z < SITE_TIERS.oil[tier - 1].depth - 0.6).map(([x, z]) => <Floodlight key={`${x}${z}`} at={[x, z]} />)}
      <UpgradeSite state={props.upgrades[TALL_DERRICK]} at={[OIL.derrick.at[0], OIL.derrick.at[1]]} w={2.9} d={2.9} h={derrickHeight(scale, false) - 0.4} />
      <UpgradeSite state={props.upgrades[BIG_FLARE]} at={[OIL.flare.at[0], OIL.flare.at[1]]} w={1.3} d={1.3} h={flareHeight(false) - 0.3} />
      <UpgradeSite state={props.upgrades[CONTROL_CENTRE]} at={[OIL.hut.at[0], OIL.hut.at[1]]} w={2.6} d={1.8} h={1.5} />

      {/* the first tank, beside the tanker bays */}
      <Tank at={[9.7, 3.6]} accent={accent} rusty={h <= 0} />

      <Static>
        {OIL_PIPES.filter((p) => p.tier <= tier && (p.slot === undefined || isBuilt(props.slots, p.slot))).map((p) => (
          <Pipe key={p.name} path={p.path} />
        ))}
        {/* the header the loading arms draw from */}
        <Pipe
          path={[
            [OIL.headerX, 0.12, bays[0] - 0.5],
            [OIL.headerX, 0.12, bays[bays.length - 1] - 0.5],
          ]}
        />
      </Static>

      <PumpjackUnit index={0} {...props} />

      {/* tanker bays with a loading arm over each */}
      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          <Box size={[0.16, 1.9, 0.16]} at={[BUILD_W + 0.15, 0, z - 0.5]} color="#7b7368" />
          <Box size={[DOCK_X - BUILD_W - 0.15, 0.12, 0.12]} at={[(BUILD_W + 0.15 + DOCK_X) / 2, 1.85, z - 0.5]} color="#c9a347" />
          <Cyl r={0.05} h={0.5} at={[DOCK_X, 1.35, z - 0.5]} color="#5f584f" low />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => <Tanker cab={i % 2 === 0 ? accent : '#f2b632'} />} />

      {tier >= 2 && (
        <Static>
          {/* the rack that carries the pipe across the yard, and the separator on the back-left edge */}
          {[2.4, 4.6, 8.4].map((x) => (
            <Box key={x} size={[0.12, 0.84, 0.5]} at={[x, 0, 6.3]} color="#7b7368" />
          ))}
          <group position={[1.2, 0, 7.6]}>
            <Box size={[1.4, 0.6, 0.3]} at={[0, 0, -0.7]} color="#7b7368" />
            <Box size={[1.4, 0.6, 0.3]} at={[0, 0, 0.7]} color="#7b7368" />
            <Cyl r={0.55} h={2.2} at={[0, 0.95, 0]} rot={[Math.PI / 2, 0, 0]} color={h <= 0 ? '#b9a48f' : '#e8e6e1'} center />
          </group>
        </Static>
      )}
      {tier >= 3 && <Barrels at={[9.9, 10.6]} />}

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.oil[tier - 1].depth} seed={seed} colors={DRY_SCRUB} />}
    </group>
  );
}

/** A pipe through each point of `path`, with a collar wherever it turns. */
function Pipe({ path }: { path: readonly Vec3[] }) {
  return (
    <>
      {path.slice(1).map((to, i) => (
        <Fragment key={i}>
          <Rope from={path[i]} to={to} r={0.08} color="#c9a347" shadow />
          {i > 0 && <Ball r={0.12} at={path[i]} color="#b08d35" shadow={false} />}
        </Fragment>
      ))}
    </>
  );
}

/** Half the derrick's width at its foot and at its top. */
const FOOT = 0.77;
const TOP = 0.24;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

/**
 * The drilling rig: an open derrick on a working floor. Inside it a block runs
 * down on its cables, turning the drill pipe into the ground, then goes back up
 * for the next length of pipe. `h` is the derrick's height above 0.5.
 */
function DrillingRig({ h, sections, accent, drilling }: { h: number; sections: number; accent: string; drilling: boolean }) {
  const motion = useMotion();
  const block = useRef<Group>(null);
  const pipe = useRef<Mesh>(null);
  const cables = useRef<Group>(null);
  const table = useRef<Group>(null);
  const top = 0.5 + h;
  const tall = top - RIG_FLOOR;
  const half = (f: number) => FOOT + (TOP - FOOT) * f;
  useFrame(() => {
    const p = drilling ? (motion.t * 0.09) % 1 : 0.6;
    // slowly down as the hole gets deeper, quickly up again
    const down = p < 0.85 ? p / 0.85 : 1 - ((p - 0.85) / 0.15) ** 2 * (3 - (2 * (p - 0.85)) / 0.15);
    const y = RIG_FLOOR + tall * 0.7 - down * (tall * 0.7 - 0.7);
    if (block.current) block.current.position.y = y;
    if (pipe.current) {
      pipe.current.position.y = (y + 0.2) / 2;
      pipe.current.scale.y = y - 0.2;
      if (drilling && p < 0.85) pipe.current.rotation.y = motion.t * 3;
      if (table.current) table.current.rotation.y = pipe.current.rotation.y;
    }
    if (cables.current) {
      cables.current.position.y = (top + y + 0.4) / 2;
      cables.current.scale.y = top - y - 0.4;
    }
  });
  return (
    <group position={[OIL.derrick.at[0], 0, OIL.derrick.at[1]]}>
      <Static>
        <Box size={[2.9, 0.12, 2.9]} color="#a1978a" />
        {/* the working floor on its legs, and the valves on the well below it */}
        {CORNERS.map(([sx, sz]) => (
          <Box key={`${sx}${sz}`} size={[0.2, RIG_FLOOR - 0.2, 0.2]} at={[sx * 1.02, 0.12, sz * 1.02]} color="#5f584f" />
        ))}
        <Rope from={[-1.02, 0.14, 1.04]} to={[0, RIG_FLOOR - 0.1, 1.04]} r={0.04} color="#5f584f" />
        <Rope from={[1.02, 0.14, 1.04]} to={[0, RIG_FLOOR - 0.1, 1.04]} r={0.04} color="#5f584f" />
        <Rope from={[1.04, 0.14, -1.02]} to={[1.04, RIG_FLOOR - 0.1, 0]} r={0.04} color="#5f584f" />
        <Rope from={[1.04, 0.14, 1.02]} to={[1.04, RIG_FLOOR - 0.1, 0]} r={0.04} color="#5f584f" />
        <Cyl r={0.24} h={0.55} at={[0, 0.12, 0]} color="#d8463b" low />
        <Box size={[0.75, 0.16, 0.16]} at={[0, 0.3, 0]} color="#e8e2d4" shadow={false} />
        <Box size={[2.3, 0.1, 2.3]} at={[0, RIG_FLOOR - 0.1, 0]} color="#8d8478" />
        {/* a rail round it, and stairs up the side */}
        {[-1.1, -0.37, 0.37, 1.1].map((o) => (
          <Box key={o} size={[0.05, 0.36, 0.05]} at={[o, RIG_FLOOR, 1.12]} color="#e8c547" shadow={false} />
        ))}
        <Box size={[2.25, 0.05, 0.05]} at={[0, RIG_FLOOR + 0.34, 1.12]} color="#e8c547" shadow={false} />
        {[-1.1, -0.37, 0.37].map((o) => (
          <Box key={o} size={[0.05, 0.36, 0.05]} at={[1.12, RIG_FLOOR, o]} color="#e8c547" shadow={false} />
        ))}
        <Box size={[0.05, 0.05, 1.5]} at={[1.12, RIG_FLOOR + 0.34, -0.36]} color="#e8c547" shadow={false} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Box key={i} size={[0.28, 0.06, 0.2]} at={[1.3, 0.16 + i * 0.12, -0.35 + i * 0.2]} color="#c3bbad" />
        ))}
      </Static>
      {/* everything on the floor is turned to face the camera, so the pipe is seen through one side and not behind a leg */}
      <group rotation={[0, Math.PI / 4, 0]}>
      <Static>
        {/* the derrick: four legs and crossed braces, a section at a time. The side to the camera has single braces, and none at the bottom, where the pipe comes in. */}
        {Array.from({ length: sections }, (_, s) => {
          const [y0, y1] = [RIG_FLOOR + (tall * s) / sections, RIG_FLOOR + (tall * (s + 1)) / sections];
          const [r0, r1] = [half(s / sections), half((s + 1) / sections)];
          const color = s % 2 ? '#f4f1ea' : '#d8463b';
          return CORNERS.map(([ax, az], c) => {
            const [bx, bz] = CORNERS[(c + 1) % 4];
            const front = c === 2;
            return (
              <Fragment key={`${s}${c}`}>
                <Rope from={[ax * r0, y0, az * r0]} to={[ax * r1, y1, az * r1]} r={0.075} color={color} shadow />
                <Rope from={[ax * r1, y1, az * r1]} to={[bx * r1, y1, bz * r1]} r={0.045} color={color} />
                {(!front || (s > 0 && s % 2 === 1)) && <Rope from={[ax * r0, y0, az * r0]} to={[bx * r1, y1, bz * r1]} r={0.032} color={color} />}
                {(!front || (s > 0 && s % 2 === 0)) && <Rope from={[bx * r0, y0, bz * r0]} to={[ax * r1, y1, az * r1]} r={0.032} color={color} />}
              </Fragment>
            );
          });
        })}
        {/* lengths of pipe standing ready in the back corner */}
        {[0, 1, 2, 3].map((i) => (
          <Rope key={i} from={[-0.55 + i * 0.1, RIG_FLOOR, -0.55]} to={[-0.42 + i * 0.07, RIG_FLOOR + tall * 0.42, -0.42]} r={0.04} color="#9aa3a8" />
        ))}
        <Box size={[0.86, 0.1, 0.86]} at={[0, top, 0]} color="#5f584f" />
        <Box size={[0.62, 0.4, 0.62]} at={[0, top + 0.1, 0]} color={accent} rounded={0.05} />
      </Static>
      <group ref={cables}>
        <Static moving single>
          {[-0.1, 0.1].map((x) => (
            <Box key={x} size={[0.025, 1, 0.025]} at={[x, -0.5, 0]} color="#3f3a35" shadow={false} />
          ))}
        </Static>
      </group>
      <group ref={block}>
        <Static moving single>
          <Box size={[0.36, 0.4, 0.3]} color="#f2b632" />
          <Box size={[0.38, 0.09, 0.32]} at={[0, 0.16, 0]} color="#3f3a35" />
        </Static>
      </group>
      {/* square, so you can see it turn */}
      <Lone ref={pipe} geometry={GEO.box} material={mat('#dfe4e6')} scale={[0.11, 1, 0.11]} castShadow />
      <group ref={table} position={[0, RIG_FLOOR, 0]}>
        <Static moving single>
          <Cyl r={0.34} h={0.06} color="#3f3a35" low />
          <Box size={[0.6, 0.03, 0.1]} at={[0, 0.06, 0]} color="#f2b632" />
          <Box size={[0.1, 0.03, 0.6]} at={[0, 0.06, 0]} color="#f2b632" />
        </Static>
      </group>
      </group>
    </group>
  );
}

/** One pumpjack in build order; the newest are shut in first when health falls. */
function PumpjackUnit({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const shutIn = index >= runningCount(HEALTH.indexOf(health), builtPumpjacks(slots));
  return <Pumpjack at={[PUMPJACKS[index][0], 0, PUMPJACKS[index][1]]} accent={accent} phase={seed + index * 1.9} shutIn={shutIn} />;
}

function PumpjackBase({ at }: { at: [number, number] }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[2, 0.2, 0.7]} color="#6e675e" />
        <Box size={[0.18, 1.0, 0.18]} at={[0, 0.2, 0]} color="#5b554d" />
      </Static>
    </group>
  );
}

/**
 * Nodding pumpjack; its pace follows the plot's motion clock. A shut-in one
 * stands still with its head down, painted grey, with a red tag on the post.
 */
function Pumpjack({ at, accent, phase, shutIn }: { at: Vec3; accent: string; phase: number; shutIn: boolean }) {
  const motion = useMotion();
  const beam = useRef<Group>(null);
  const rod = useRef<Mesh>(null);
  useFrame(() => {
    const a = shutIn ? -0.22 : Math.sin(motion.t * 1.6 + phase) * 0.28;
    if (beam.current) beam.current.rotation.z = a;
    // the rod hangs from the head straight down into the well
    const head = 1.35 + Math.sin(a) * 0.95 - 0.25;
    if (rod.current) {
      rod.current.position.y = (head + 0.75) / 2;
      rod.current.scale.y = Math.max(0.01, head - 0.75);
    }
  });
  return (
    <group position={at}>
      <Static>
        <Box size={[2, 0.2, 0.7]} color="#6e675e" />
        <Box size={[0.18, 1.2, 0.18]} at={[0, 0.2, -0.22]} rot={[0.18, 0, 0]} color="#5b554d" />
        <Box size={[0.18, 1.2, 0.18]} at={[0, 0.2, 0.22]} rot={[-0.18, 0, 0]} color="#5b554d" />
        {/* the wellhead, with its red valve */}
        <Cyl r={0.09} h={0.55} at={[0.95, 0.2, 0]} color="#3f3a35" low />
        <Box size={[0.3, 0.14, 0.14]} at={[0.95, 0.42, 0]} color="#d8463b" shadow={false} />
        {shutIn && (
          <group position={[-0.6, 0, 0.36]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <Lone ref={rod} geometry={GEO.cylLow} material={mat('#cfd4d6')} position={[0.95, 0.9, 0]} scale={[0.03, 0.3, 0.03]} />
      <group ref={beam} position={[0, 1.35, 0]}>
        <Static moving single>
          <Box size={[1.9, 0.18, 0.2]} at={[0, -0.09, 0]} color={shutIn ? '#9a948a' : accent} />
          <Box size={[0.25, 0.55, 0.26]} at={[0.95, -0.35, 0]} color="#3f3a35" rounded={0.05} />
          <Box size={[0.35, 0.3, 0.3]} at={[-0.85, -0.3, 0]} color="#3f3a35" />
        </Static>
      </group>
    </group>
  );
}

function Tank({ at, accent, rusty = false, bare = false }: { at: [number, number]; accent: string; rusty?: boolean; bare?: boolean }) {
  const [x, z] = at;
  return (
    <Static>
      <group position={[x, 0, z]}>
      <Cyl r={0.9} h={bare ? 0.8 : 1.8} color={bare ? '#cfc8ba' : '#f1eee6'} />
      {!bare && (
        <>
          <Cyl r={0.92} h={0.25} at={[0, 1.1, 0]} color={rusty ? '#a8835e' : accent} />
          <Cone r={0.9} h={0.35} at={[0, 1.8, 0]} color="#dcd7cb" />
          {rusty &&
            [0.4, -0.5].map((a) => (
              <Box key={a} size={[0.16, 0.8, 0.04]} at={[Math.sin(a) * 0.9, 0.3, Math.cos(a) * 0.9]} rot={[0, a, 0]} color="#a8835e" shadow={false} />
            ))}
        </>
      )}
      </group>
    </Static>
  );
}

function TankPair({ at, accent = '#999', health, bare = false }: Partial<ArchetypeProps> & { at: [number, number]; bare?: boolean }) {
  const rusty = health === 'STRUGGLING';
  const [x, z] = at;
  return (
    <group>
      <Tank at={[x - 1.2, z]} accent={accent} rusty={rusty} bare={bare} />
      <Tank at={[x + 1.2, z]} accent={accent} rusty={rusty} bare={bare} />
    </group>
  );
}

/** Gas processing unit: two tall columns with platforms, a heater and a steam plume while running. */
function ProcessingUnit({ accent, health }: ArchetypeProps) {
  const running = HEALTH.indexOf(health) >= 2;
  return (
    <group position={[PROCESSING[0], 0, PROCESSING[1]]}>
      <Static>
      <Box size={[2.4, 0.3, 3.6]} color="#9a948a" />
      {[
        [-0.4, 1.0, 4.2],
        [-0.4, -0.4, 3.4],
      ].map(([x, z, ht]) => (
        <group key={z}>
          <Cyl r={0.42} h={ht} at={[x, 0.3, z]} color="#e8e6e1" />
          {[0.35, 0.7].map((f) => (
            <Cyl key={f} r={0.58} h={0.08} at={[x, 0.3 + ht * f, z]} color={accent} shadow={false} />
          ))}
          <Cone r={0.42} h={0.3} at={[x, 0.3 + ht, z]} color="#cfc8ba" />
        </group>
      ))}
      <Box size={[1.2, 1.2, 1.0]} at={[0.5, 0.3, -1.2]} color="#d8d0c0" rounded={0.06} />
      <Cyl r={0.15} h={1.2} at={[0.7, 1.5, -1.4]} color="#8a8174" low />
      </Static>
      {running && <Steam at={[0.7, 2.75, -1.4]} />}
    </group>
  );
}

function Steam({ at }: { at: Vec3 }) {
  const motion = useMotion();
  const puffs = useRef<(Mesh | null)[]>([]);
  useFrame(() => {
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const p = (motion.t * 0.25 + i / 4) % 1;
      m.position.set(p * 0.4, p * 1.8, 0);
      m.scale.setScalar((0.15 + p * 0.35) * Math.sin(Math.PI * Math.min(1, p * 1.15)));
    });
  });
  return (
    <group position={at}>
      {Array.from({ length: 4 }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            puffs.current[i] = el;
          }}
        >
          <icosahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#f4f2ee" flatShading />
        </mesh>
      ))}
    </group>
  );
}

/** Flare stack: the flame grows with Activity; out when struggling. */
function Flare({ at, lit, big = false }: { at: [number, number]; lit: boolean; big?: boolean }) {
  const motion = useMotion();
  const flame = useRef<Group>(null);
  const glow = useMemo(() => new MeshStandardMaterial({ color: '#ffb340', emissive: '#ff7a1a', emissiveIntensity: 1.2, flatShading: true }), []);
  useFrame(({ clock }) => {
    if (!flame.current) return;
    const flicker = 1 + wobble(Math.sin(clock.elapsedTime * 9)) * 0.08;
    const size = motion.halted ? 0.2 : (0.35 + motion.intensity * 0.9) * flicker;
    const grow = big ? 1.45 : 1;
    flame.current.scale.set(size * grow, size * 1.6 * grow, size * grow);
  });
  const [x, z] = at;
  const top = flareHeight(big);
  return (
    <group position={[x, 0, z]}>
      <Static>
        <Box size={[0.8, 0.3, 0.8]} color="#7b7368" />
        <Cyl r={0.16} h={top} at={[0, 0.3, 0]} color="#d8d0c0" />
        {[0.32, 0.64].map((f) => (
          <Cyl key={f} r={0.2} h={0.2} at={[0, 0.3 + top * f, 0]} color="#d8463b" shadow={false} />
        ))}
        {/* the level-6 upgrade also gives it a bigger burner head */}
        <Cyl r={big ? 0.4 : 0.24} h={big ? 0.32 : 0.2} at={[0, 0.3 + top, 0]} color="#5f584f" />
        {big && <Cone r={0.4} h={0.3} at={[0, 0.3 + top + 0.32, 0]} color="#7b7368" />}
      </Static>
      {lit && (
        <group ref={flame} position={[0, top + 0.4 + (big ? 0.3 : 0), 0]}>
          <mesh material={glow} position={[0, 0.4, 0]}>
            <coneGeometry args={[0.35, 0.8, 6]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function Barrels({ at }: { at: [number, number] }) {
  const spots: [number, number, string][] = [
    [0, 0, '#3d7fd9'],
    [0.5, 0.1, '#d8463b'],
    [0.2, 0.5, '#3d7fd9'],
    [-0.4, 0.4, '#f2b632'],
  ];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        {spots.map(([x, z, c]) => (
          <Cyl key={`${x}${z}`} r={0.2} h={0.5} at={[x, 0, z]} color={c} low />
        ))}
      </Static>
    </group>
  );
}

/** A floodlight pole with a lamp head and a pool of light round its foot (level 10). */
function Floodlight({ at }: { at: [number, number] }) {
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Cyl r={0.12} h={0.2} color="#5f584f" />
        <Cyl r={0.05} h={3.0} at={[0, 0.2, 0]} color="#8a8174" low />
        <Box size={[0.6, 0.18, 0.3]} at={[0, 3.2, 0]} color="#3f3a35" />
        <Box size={[0.5, 0.06, 0.24]} at={[0, 3.2, 0.14]} color="#fff3b0" glow={1.2} shadow={false} />
      </Static>
    </group>
  );
}
