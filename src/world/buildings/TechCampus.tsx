import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry, type Group, type Mesh } from 'three';
import { SITE_TIERS } from '../../config/companies';
import { HEALTH } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { OfficeWorker, Van, Workers, type Lane } from '../agents';
import { blink, wobble } from '../calm';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Box, Car, Cone, Cyl, GEO, mat, Rope, Tree, type Vec3 } from '../kit';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { CodingStudio, Pane, PhoneShop, RoofSign, ServerRacks } from './glassRooms';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, BUILD_W, ClosedBay, closedByDecline, isBuilt, openBays, Slots, TIER_BAYS, ToLet, upgradeDone, Weeds, type SlotDesign } from './shared';
import { TECH } from './siteFootprints';
import { STOREY, techFloors, techTowerHeight } from './sitePlan';
import type { ArchetypeProps } from './types';
import { Lone } from '../movers';

/*
 * Tech campus on the shared plan (see shared.tsx): origin at the lot's back
 * corner, rows growing toward the camera, all on a lawn.
 *
 *   back edge   the glass head office with a sign on its roof saying what the
 *               company does; a data center (level 2); the phone tower
 *   row 1       the coding studio: people at their screens behind glass
 *   row 2       a second office (level 4), and a phone shop, or a second studio
 *               for a software company (level 5); a café by the bays
 *   row 3       a second data center (7), satellite dishes (8) and a cricket
 *               pitch for the staff (9)
 *
 * Activity drives the coders and what they type, the servers' lights, the rings
 * of signal from the phone tower, shoppers and lit windows. Decline closes the
 * front-most buildings first. The head office and the first studio never close.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a tech campus. */
const TALL_HQ = 0;
const COOLING = 1;
const SKY_BRIDGE = 2;

const LAWN = '#9ed98a';
const PATH = '#e9e6da';
const GLASS_WALL = '#86cdee';
const PANE_DARK = '#5fa9cf';
const WHITE = '#f3f6f7';
const SHUT = '#a7a196';
const STEEL = '#aab4bc';
const DARK = '#2c3742';

const CARS = ['#e9e9ef', '#d65a5a', '#3a3f4a', '#f0c94a'];

const LANES: Lane[][] = [
  [
    [4.1, 3.1, 9.3, 3.1],
    [2.1, 4.1, 2.1, 5.8],
    [10.3, 2.3, 10.3, 5.8],
  ],
  [
    [4.0, 6.4, 9.3, 6.4],
    [3.8, 6.4, 3.8, 9.7],
  ],
  [
    [5.0, 10.6, 11.1, 10.6],
    [0.6, 10.0, 11.1, 10.0],
  ],
];

/** Slot buildings in the order they close when health falls: front-most first. */
const CLOSE_ORDER = [4, 3, 2, 1, 0];
const closed = (p: ArchetypeProps, slot: number) => closedByDecline(p, slot, CLOSE_ORDER);

const dataCenterSlot = (index: 0 | 1, slot: number, crane: [number, number]): SlotDesign => {
  const at = TECH.dataCenters[index];
  const { w, d, h } = TECH.dataCenter;
  return {
    at: [at[0], at[1]],
    w,
    d,
    h,
    crane,
    built: (p) => <DataCenter at={at} {...p} seed={p.seed + index * 5} closed={closed(p, slot)} />,
    partial: () => (
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.12, d]} color="#c3cbd0" />
          <Box size={[w, 1.0, 0.14]} at={[0, 0.12, -d / 2 + 0.07]} color={WHITE} />
          {[-0.45, -0.15, 0.15, 0.45].map((f) => (
            <Box key={f} size={[0.12, 1.35, d - 0.2]} at={[f * w, 0.12, 0]} color={STEEL} />
          ))}
        </Static>
      </group>
    ),
  };
};

const SLOTS: SlotDesign[] = [
  dataCenterSlot(0, 0, [4.15, 3.1]),
  {
    at: [TECH.office.at[0], TECH.office.at[1]],
    w: TECH.office.w,
    d: TECH.office.d,
    h: 4,
    crane: [3.9, 6.3],
    built: (p) => <SecondOffice {...p} closed={closed(p, 1)} />,
    partial: () => (
      <group position={[TECH.office.at[0], 0, TECH.office.at[1]]}>
        <Static>
          {[0, 1, 2].map((f) => (
            <Box key={f} size={[2.6, 0.12, 3.0]} at={[0, 0.4 + f * STOREY, 0]} color="#d5dadd" />
          ))}
          {[-1.15, 1.15].flatMap((x) => [-1.35, 0, 1.35].map((z) => <Box key={`${x}${z}`} size={[0.14, 2.5, 0.14]} at={[x, 0, z]} color="#b9c2c8" />))}
        </Static>
      </group>
    ),
  },
  {
    at: [TECH.shop.at[0], TECH.shop.at[1]],
    w: TECH.shop.w,
    d: TECH.shop.d,
    h: 1.4,
    crane: [4.1, 9.7],
    built: (p) => (
      <>
        {p.tech === 'telecom' || p.tech === 'phones' ? (
          <PhoneShop at={TECH.shop.at} accent={p.accent} dull={closed(p, 2)} />
        ) : (
          <CodingStudio at={[TECH.shop.at[0], TECH.shop.at[1]]} accent={p.accent} seed={p.seed + 4} dull={closed(p, 2)} />
        )}
        {closed(p, 2) && <ToLet at={[TECH.shop.at[0] - 1.2, 0.35, TECH.shop.at[1] + TECH.shop.d / 2 + 0.04]} w={1.2} />}
      </>
    ),
    partial: () => (
      <group position={[TECH.shop.at[0], 0, TECH.shop.at[1]]}>
        <Static>
          <Box size={[TECH.shop.w, 0.08, TECH.shop.d]} color="#c3cbd0" />
          {[-2.3, -1.15, 0, 1.15, 2.3].flatMap((x) => [-1, 1].map((s) => <Box key={`${x}${s}`} size={[0.09, 1.2, 0.09]} at={[x, 0, s * 0.95]} color={WHITE} />))}
        </Static>
      </group>
    ),
  },
  dataCenterSlot(1, 3, [4.6, 10.4]),
  {
    at: [TECH.dishes.at[0], TECH.dishes.at[1]],
    w: TECH.dishes.w,
    d: TECH.dishes.d,
    h: 1.8,
    crane: [10.4, 10.6],
    built: (p) => <Dishes {...p} closed={closed(p, 4)} />,
    partial: () => (
      <group position={[TECH.dishes.at[0], 0, TECH.dishes.at[1]]}>
        <Static>
          {[-0.6, 0.6].map((z) => (
            <Cyl key={z} r={0.4} h={0.25} at={[0, 0, z]} color="#b9c2c8" />
          ))}
        </Static>
      </group>
    ),
  },
  {
    at: [TECH.cricket.at[0], TECH.cricket.at[1]],
    w: TECH.cricket.w,
    d: TECH.cricket.d,
    h: 0.5,
    crane: [4.9, 13.5],
    built: (p) => <CricketPitch playing={HEALTH.indexOf(p.health) > 0} />,
    partial: () => (
      <group position={[TECH.cricket.at[0], 0, TECH.cricket.at[1]]}>
        <Static>
          <Box size={[3.0, 0.06, 0.6]} color="#d8c08a" shadow={false} />
        </Static>
      </group>
    ),
  },
];

export function TechCampus(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier, slots } = props;
  const h = HEALTH.indexOf(health);
  const depth = SITE_TIERS.tech[tier - 1].depth;
  const floors = techFloors(scale, upgradeDone(props, TALL_HQ));
  const towerH = techTowerHeight(floors);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { hq, mast, office, cafe } = TECH;
  return (
    <group>
      {/* lawn over the build area, with paths between the buildings */}
      <Static>
        <Box size={[BUILD_W - 0.2, 0.04, depth - 0.2]} at={[BUILD_W / 2, 0, depth / 2]} color={LAWN} shadow={false} />
        <Box size={[7.3, 0.06, 0.7]} at={[7.6, 0, 3.1]} color={PATH} shadow={false} />
        <Box size={[0.9, 0.06, 2.0]} at={[hq.at[0], 0, 4.85]} color={PATH} shadow={false} />
        {tier >= 2 && <Box size={[BUILD_W - 0.4, 0.06, 0.6]} at={[BUILD_W / 2, 0, 6.05]} color={PATH} shadow={false} />}
        {tier >= 3 && <Box size={[BUILD_W - 0.4, 0.06, 0.6]} at={[BUILD_W / 2, 0, 10.05]} color={PATH} shadow={false} />}
      </Static>

      <GlassTower at={hq.at} w={3.4} d={3.4} floors={floors} accent={accent} seed={seed} cols={4}>
        <group position={[0.75, towerH + 0.2, 0.75]} rotation={[0, Math.PI / 4, 0]}>
          <RoofSign kind={props.tech ?? 'software'} accent={accent} off={h <= 0} />
        </group>
      </GlassTower>
      <CodingStudio at={TECH.studio.at} accent={accent} seed={seed} />

      <Antenna at={[mast.at[0], mast.at[1]]} height={mastHeight(props)} />
      <Signal at={[mast.at[0], mastHeight(props) - 0.3, mast.at[1]]} accent={accent} on={h > 0} />
      {upgradeDone(props, SKY_BRIDGE) && isBuilt(slots, 1) && <SkyBridge accent={accent} />}

      <UpgradeSite state={props.upgrades[TALL_HQ]} at={[hq.at[0], hq.at[1]]} w={3.7} d={3.7} h={Math.max(3, towerH - 1)} />
      <UpgradeSite state={props.upgrades[COOLING]} at={[TECH.dataCenters[0][0], TECH.dataCenters[0][1]]} w={TECH.dataCenter.w} d={TECH.dataCenter.d} h={2.1} />
      <UpgradeSite state={props.upgrades[SKY_BRIDGE]} at={[office.at[0], (BRIDGE.from + BRIDGE.to) / 2]} w={1.3} d={2.2} h={2.7} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} color="#f7f4ec" />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => (i % 2 === 0 ? <Van color={accent} /> : <Car color={CARS[(i + seed) % CARS.length]} />)} />

      <Tree at={[0.85, 0, 5.1]} size={0.62} color="#3fa66b" />
      {tier >= 2 && (
        <>
          <Cafe at={[cafe.at[0], cafe.at[1]]} accent={accent} closed={h <= 0} />
          <Tree at={[3.75, 0, 8.6]} size={0.6} color="#3fa66b" />
        </>
      )}

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} office />
      {h <= 0 && <Weeds depth={depth} seed={seed} colors={['#b5c76a', '#a3b85a', '#c3d27a']} />}
    </group>
  );
}

const mastHeight = (p: ArchetypeProps) => MAST_H + (upgradeDone(p, TALL_HQ) ? 1.4 : 0);

// ── offices ──────────────────────────────────────────────────────────────────

/** An office of glass floors between thin white slabs, over a lobby you can see into. Children stand on it, from its middle on the ground. */
function GlassTower({ at, w, d, floors, accent, seed, cols, shut = false, children }: { at: readonly [number, number]; w: number; d: number; floors: number; accent: string; seed: number; cols: number; shut?: boolean; children?: ReactNode }) {
  const top = techTowerHeight(floors);
  const lobby = 0.4 + STOREY;
  return (
    <>
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w + 0.1, 0.08, d + 0.1]} color={PATH} shadow={false} />
          <Box size={[w - 0.5, lobby, d - 0.5]} color={shut ? '#8b9aa3' : '#ffeebb'} glow={shut ? 0 : 0.25} />
          {/* the lobby's columns and door */}
          {[-1, 0, 1].flatMap((i) => [
            <Box key={`z${i}`} size={[0.14, lobby, 0.14]} at={[i * (w / 2 - 0.12), 0, d / 2 - 0.12]} color={WHITE} />,
            <Box key={`x${i}`} size={[0.14, lobby, 0.14]} at={[w / 2 - 0.12, 0, i * (d / 2 - 0.12)]} color={WHITE} />,
          ])}
          {[-1, 1].flatMap((s) => [
            <Box key={`z${s}`} size={[0.05, lobby, 0.03]} at={[s * w * 0.25, 0, d / 2 - 0.24]} color={DARK} shadow={false} />,
            <Box key={`x${s}`} size={[0.03, lobby, 0.05]} at={[w / 2 - 0.24, 0, s * d * 0.25]} color={DARK} shadow={false} />,
          ])}
          <Box size={[0.62, 0.86, 0.04]} at={[-w * 0.125, 0.06, d / 2 - 0.23]} color={shut ? '#6b777e' : '#3f86ad'} shadow={false} />
          <Box size={[1.0, 0.09, 0.5]} at={[-w * 0.125, 0.98, d / 2 + 0.05]} color={shut ? SHUT : accent} />
          <Box size={[w - 0.06, top - lobby, d - 0.06]} at={[0, lobby, 0]} color={GLASS_WALL} />
          {Array.from({ length: floors }, (_, f) => (
            <Box key={f} size={[w + 0.1, 0.11, d + 0.1]} at={[0, lobby + f * STOREY - 0.055, 0]} color={WHITE} />
          ))}
          <Box size={[w + 0.12, 0.18, d + 0.12]} at={[0, top, 0]} color={shut ? SHUT : accent} />
          <Box size={[w - 0.1, 0.02, d - 0.1]} at={[0, top + 0.18, 0]} color="#e6ebec" shadow={false} />
          {/* on the roof: the stairs' hut and cooling */}
          <Box size={[1.0, 0.45, 0.8]} at={[-w / 2 + 0.75, top + 0.18, -d / 2 + 0.65]} color={WHITE} />
          <Box size={[0.5, 0.26, 0.5]} at={[w / 2 - 0.5, top + 0.18, -d / 2 + 0.55]} color={STEEL} />
          <Cyl r={0.18} h={0.03} at={[w / 2 - 0.5, top + 0.44, -d / 2 + 0.55]} color={DARK} low shadow={false} />
          {children}
        </Static>
      </group>
      <ActivityWindows at={[at[0], 0, at[1]]} w={w - 0.04} d={d - 0.04} floors={floors - 1} floorHeight={STOREY} baseHeight={lobby + 0.2} cols={cols} fill={0.88} tall={0.5} seed={seed} closed={shut} litColor="#fff0b0" darkColor={PANE_DARK} />
    </>
  );
}

function SecondOffice({ scale, accent, seed, closed: shut }: ArchetypeProps & { closed: boolean }) {
  const { at } = TECH.office;
  return (
    <>
      <GlassTower at={at} w={2.6} d={3.0} floors={Math.round(3 + scale * 2)} accent={accent} seed={seed + 3} cols={3} shut={shut} />
      {shut && <ToLet at={[at[0] + 0.35, 0.3, at[1] + 1.56]} w={1.0} />}
    </>
  );
}

/** The bridge runs from the head office's front to the second office's back. */
const BRIDGE = { from: TECH.hq.at[1] + 1.7, to: TECH.office.at[1] - 1.5, y: 1.95, h: 0.95 };

/** The level-10 upgrade: a glass bridge between the two offices, with people crossing it. */
function SkyBridge({ accent }: { accent: string }) {
  const motion = useMotion();
  const people = useRef<(Group | null)[]>([]);
  const x = TECH.office.at[0];
  const len = BRIDGE.to - BRIDGE.from;
  const mid = (BRIDGE.from + BRIDGE.to) / 2;
  useFrame(() => {
    people.current.forEach((g, i) => {
      if (!g) return;
      const p = (motion.t * 0.07 + i * 0.5) % 1;
      const out = p < 0.5;
      const f = out ? p * 2 : 2 - p * 2;
      // they walk on out of sight into each building before they turn round
      g.position.set(x + (i ? 0.17 : -0.17), BRIDGE.y + 0.06, BRIDGE.from - 0.35 + f * (len + 0.7));
      g.rotation.y = out ? 0 : Math.PI;
    });
  });
  return (
    <>
      <Static>
        <Box size={[0.95, 0.08, len + 0.1]} at={[x, BRIDGE.y, mid]} color={WHITE} />
        <Box size={[0.95, 0.07, len + 0.1]} at={[x, BRIDGE.y + BRIDGE.h, mid]} color={accent} />
        {[-1, 1].flatMap((s) => [0, 1, 2, 3].map((i) => <Box key={`${s}${i}`} size={[0.05, BRIDGE.h, 0.05]} at={[x + s * 0.44, BRIDGE.y, BRIDGE.from + 0.1 + (i * (len - 0.2)) / 3]} color={WHITE} shadow={false} />))}
        <Pane size={[0.02, BRIDGE.h, len]} at={[x + 0.45, BRIDGE.y, mid]} />
      </Static>
      {[0, 1].map((i) => (
        <group
          key={i}
          ref={(el) => {
            people.current[i] = el;
          }}
        >
          <OfficeWorker shirt={i ? '#d65a5a' : '#4f7fd1'} />
        </group>
      ))}
    </>
  );
}

// ── data centers ─────────────────────────────────────────────────────────────

/** A data center: a plain white hall with one long window onto its racks of servers. */
function DataCenter({ at, accent, seed, closed: shut, upgrades }: ArchetypeProps & { at: readonly [number, number]; closed: boolean }) {
  const { w, d, h } = TECH.dataCenter;
  const room = 0.62;
  const inside = w - 0.5;
  const front = d / 2;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d - room]} at={[0, 0, -room / 2]} color={shut ? '#cfd2cf' : WHITE} />
        {[-1, 1].map((s) => (
          <Box key={s} size={[0.25, h, room]} at={[s * (w / 2 - 0.125), 0, front - room / 2]} color={shut ? '#cfd2cf' : WHITE} />
        ))}
        <Box size={[inside, 0.1, room]} at={[0, 0, front - room / 2]} color={shut ? '#8a9298' : '#7cc4e8'} glow={shut ? 0 : 0.35} shadow={false} />
        <Box size={[w + 0.1, 0.22, d + 0.1]} at={[0, h - 0.05, 0]} color={shut ? SHUT : accent} />
        <Box size={[w - 0.15, 0.02, d - 0.15]} at={[0, h + 0.17, 0]} color="#dfe5e8" shadow={false} />
        <Pane size={[inside, h - 0.1, 0.02]} at={[0, 0.05, front - 0.05]} dull={shut} />
        {/* the side the camera sees: a steel door, and louvers that let the heat out */}
        <Box size={[0.04, 0.9, 0.5]} at={[w / 2, 0.02, -0.55]} color={STEEL} shadow={false} />
        {[0, 1, 2, 3, 4].map((i) => (
          <Box key={i} size={[0.05, 0.06, 0.8]} at={[w / 2, 0.5 + i * 0.16, 0.35]} color="#8e9aa3" shadow={false} />
        ))}
      </Static>
      <ServerRacks at={[0, 0.1, front - 0.36]} w={inside} dark={shut} seed={seed} />
      {upgradeDone({ upgrades }, COOLING) && <CoolingFans at={h + 0.18} stopped={shut} />}
      {shut && <ToLet at={[-0.9, 0.35, front + 0.02]} w={1.5} />}
    </group>
  );
}

/** The level-6 upgrade: big cooling units along every data center's roof, their fans turning. */
function CoolingFans({ at, stopped }: { at: number; stopped: boolean }) {
  const motion = useMotion();
  const fans = useRef<(Group | null)[]>([]);
  useFrame(() => {
    fans.current.forEach((g, i) => {
      if (g) g.rotation.y = stopped ? i : motion.t * (3 + i * 0.4) + i;
    });
  });
  const spots = [-1.5, -0.5, 0.5, 1.5];
  return (
    <group position={[0, at, -0.1]}>
      <Static>
        {spots.map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <Box size={[0.84, 0.36, 1.0]} color={STEEL} />
            <Cyl r={0.36} h={0.06} at={[0, 0.36, 0]} color="#dfe5e8" />
            <Cyl r={0.31} h={0.01} at={[0, 0.42, 0]} color={DARK} shadow={false} />
          </group>
        ))}
      </Static>
      {spots.map((x, i) => (
        <group
          key={x}
          position={[x, 0.44, 0]}
          ref={(el) => {
            fans.current[i] = el;
          }}
        >
          <Static moving single>
            <Box size={[0.58, 0.02, 0.12]} color="#cfd8dd" />
            <Box size={[0.12, 0.02, 0.58]} color="#cfd8dd" />
          </Static>
        </group>
      ))}
    </group>
  );
}

// ── the phone tower and the dishes ───────────────────────────────────────────

const RING = new TorusGeometry(1, 0.035, 4, 28).rotateX(Math.PI / 2);
const RINGS = 3;

/** Rings of signal spreading from the top of the phone tower and fading, more often the busier the company. */
function Signal({ at, accent, on }: { at: Vec3; accent: string; on: boolean }) {
  const motion = useMotion();
  const rings = useRef<(Mesh | null)[]>([]);
  const paints = useMemo(() => Array.from({ length: RINGS }, () => new MeshBasicMaterial({ color: accent, transparent: true, depthWrite: false, toneMapped: false })), [accent]);
  useEffect(() => () => paints.forEach((m) => m.dispose()), [paints]);
  useFrame(() => {
    rings.current.forEach((m, i) => {
      if (!m) return;
      const p = (motion.t * 0.3 + i / RINGS) % 1;
      const r = 0.4 + p * 1.5;
      m.visible = on;
      m.scale.set(r, 1, r);
      paints[i].opacity = 0.9 * (1 - p) * Math.min(1, p * 6);
    });
  });
  return (
    <>
      {paints.map((paint, i) => (
        <mesh
          key={i}
          ref={(el) => {
            rings.current[i] = el;
          }}
          geometry={RING}
          material={paint}
          position={at}
        />
      ))}
    </>
  );
}

const BOWL = new MeshStandardMaterial({ color: '#f4f6f7', roughness: 0.85, flatShading: true, side: DoubleSide });

/** Two satellite dishes that turn slowly to follow what they listen to; they rest looking up when closed. */
function Dishes({ accent, closed: shut }: ArchetypeProps & { closed: boolean }) {
  const motion = useMotion();
  const heads = useRef<(Group | null)[]>([]);
  useFrame(() => {
    heads.current.forEach((g, i) => {
      if (g) g.rotation.y = Math.PI / 4 + (shut ? 0 : wobble(Math.sin(motion.t * 0.25 + i * 1.3)) * 0.6);
    });
  });
  const { at } = TECH.dishes;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[TECH.dishes.w, 0.06, TECH.dishes.d]} color="#cfd5d8" shadow={false} />
        {[-0.6, 0.6].map((z) => (
          <group key={z} position={[0, 0.06, z]}>
            <Cyl r={0.36} h={0.16} color="#98a4ac" />
            <Cyl r={0.12} h={0.62} at={[0, 0.16, 0]} color={STEEL} low />
          </group>
        ))}
      </Static>
      {[-0.6, 0.6].map((z, i) => (
        <group
          key={z}
          position={[0, 0.95, z]}
          ref={(el) => {
            heads.current[i] = el;
          }}
        >
          <group rotation={[shut ? -1.4 : -0.55, 0, 0]}>
            <Static moving>
              <Box size={[0.2, 0.2, 0.24]} at={[0, -0.1, -0.02]} color="#8e9aa3" />
              <mesh geometry={GEO.dome} material={BOWL} position={[0, 0, 0.36]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.62, 0.3, 0.62]} castShadow />
              {[0, 1, 2].map((k) => {
                const a = (k / 3) * Math.PI * 2 + 0.5;
                return <Rope key={k} from={[Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.34]} to={[0, 0, 0.74]} r={0.014} color="#8e9aa3" />;
              })}
              <Ball r={0.07} at={[0, 0, 0.74]} color={shut ? '#8e9aa3' : accent} shadow={false} />
            </Static>
          </group>
        </group>
      ))}
    </group>
  );
}

// ── cricket ──────────────────────────────────────────────────────────────────

/** Where the fielders stand: the batter hits to each in turn. */
const FIELDERS: [number, number][] = [
  [-0.3, 1.1],
  [0.4, -1.15],
];
const BOWL_X = -1.35;
const BAT_X = 1.3;

/** The staff's cricket pitch: someone runs in and bowls, the batter hits it, a fielder takes it and throws it back. */
function CricketPitch({ playing }: { playing: boolean }) {
  const motion = useMotion();
  const bowler = useRef<Group>(null);
  const bat = useRef<Group>(null);
  const ball = useRef<Mesh>(null);
  useFrame(() => {
    const turn = motion.t * 0.11;
    const p = turn % 1;
    const [fx, fz] = FIELDERS[Math.floor(turn) % 2];
    const part = (a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));
    if (bowler.current) {
      const x = -1.95 + (part(0, 0.18) - part(0.8, 1)) * 0.55;
      bowler.current.position.set(x, 0.06 + Math.abs(wobble(Math.sin(part(0, 0.18) * 9))) * 0.05, 0.12);
    }
    if (bat.current) bat.current.rotation.y = -0.6 + 2.1 * part(0.29, 0.34) - 2.1 * part(0.5, 0.65);
    const b = ball.current;
    if (!b) return;
    if (p < 0.18) b.position.set(-1.95 + part(0, 0.18) * 0.55 + 0.12, 0.62, 0.2);
    else if (p < 0.32) {
      // it pitches in front of the batter and comes up to the bat
      const f = part(0.18, 0.32);
      const y = f < 0.7 ? 0.72 * (1 - (f / 0.7) ** 2) + 0.1 : 0.1 + (f - 0.7) * 1.1;
      b.position.set(BOWL_X + (BAT_X - 0.15 - BOWL_X) * f, y, 0.2 * (1 - f) - 0.05 * f);
    } else if (p < 0.52) {
      const f = part(0.32, 0.52);
      b.position.set(BAT_X - 0.15 + (fx - BAT_X + 0.15) * f, 0.42 + Math.sin(f * Math.PI) * 1.0, -0.05 + (fz * 0.86 + 0.05) * f);
    } else if (p < 0.6) b.position.set(fx, 0.42, fz * 0.86);
    else {
      const f = part(0.6, 0.76);
      b.position.set(fx + (-1.28 - fx) * f, 0.42 + 0.2 * f + Math.sin(f * Math.PI) * 0.5, fz * 0.86 + (0.2 - fz * 0.86) * f);
      if (p > 0.8) b.position.x = -1.28 - part(0.8, 1) * 0.55;
    }
  });
  const { at, w, d } = TECH.cricket;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color={playing ? '#7fca6a' : '#b9c27a'} shadow={false} />
        <Box size={[3.1, 0.06, 0.62]} color="#dcc48e" shadow={false} />
        {[-1.2, 1.15].map((x) => (
          <Box key={x} size={[0.04, 0.065, 0.62]} at={[x, 0, 0]} color="#ffffff" shadow={false} />
        ))}
        {[-1.42, 1.5].flatMap((x) => [-0.08, 0, 0.08].map((z) => <Cyl key={`${x}${z}`} r={0.02} h={0.36} at={[x, 0.05, z]} color="#f6e7c4" low shadow={false} />))}
        {/* the rope round the edge */}
        {[-1, 1].flatMap((s) => [
          <Box key={`z${s}`} size={[w - 0.1, 0.07, 0.05]} at={[0, 0.03, s * (d / 2 - 0.06)]} color="#ffffff" shadow={false} />,
          <Box key={`x${s}`} size={[0.05, 0.07, d - 0.1]} at={[s * (w / 2 - 0.06), 0.03, 0]} color="#ffffff" shadow={false} />,
        ])}
      </Static>
      {playing && (
        <>
          <group ref={bowler} position={[-1.95, 0.06, 0.12]}>
            <OfficeWorker shirt="#f6f3ea" />
          </group>
          <group position={[BAT_X, 0.06, -0.2]}>
            <OfficeWorker shirt="#f6f3ea" hair="#2f7a4d" />
            <group ref={bat} position={[0, 0.3, 0.05]}>
              <Box size={[0.09, 0.34, 0.05]} at={[-0.1, -0.26, 0.16]} rot={[0.3, 0, 0]} color="#e0b878" shadow={false} />
            </group>
          </group>
          {FIELDERS.map(([x, z], i) => (
            <group key={x} position={[x, 0.05, z]}>
              <OfficeWorker shirt={i ? '#4f7fd1' : '#d65a5a'} />
            </group>
          ))}
          <Lone ref={ball} geometry={GEO.ball} material={mat('#d6322f', 0.2)} scale={0.06} />
        </>
      )}
    </group>
  );
}

const MAST_H = 5.4;
const MAST_SECTIONS = 6;
const MAST_BASE = 0.55;
const MAST_TOP = 0.16;

/**
 * Telecom mast: an open lattice in red and white bands, tapering up to a work
 * platform with panel antennas, a microwave dish on a bracket off the front
 * face, and a blinking red light on top. An equipment cabinet stands at its foot.
 */
export function Antenna({ at, height = MAST_H }: { at: [number, number]; height?: number }) {
  const sections = useMemo(() => {
    const out: { from: Vec3; to: Vec3; r: number; color: string }[] = [];
    const half = (y: number) => MAST_BASE + (MAST_TOP - MAST_BASE) * (y / height);
    const corners: [number, number][] = [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ];
    for (let i = 0; i < MAST_SECTIONS; i++) {
      const y0 = (i * height) / MAST_SECTIONS;
      const y1 = ((i + 1) * height) / MAST_SECTIONS;
      const a0 = half(y0);
      const a1 = half(y1);
      const color = i % 2 === 0 ? '#e2463e' : '#f4f1ea';
      corners.forEach(([sx, sz], c) => {
        const [nx, nz] = corners[(c + 1) % 4];
        // leg, ring at the top of the section, and one diagonal brace per face
        out.push({ from: [sx * a0, y0, sz * a0], to: [sx * a1, y1, sz * a1], r: 0.045, color });
        out.push({ from: [sx * a1, y1, sz * a1], to: [nx * a1, y1, nz * a1], r: 0.03, color });
        out.push({ from: [sx * a0, y0, sz * a0], to: [nx * a1, y1, nz * a1], r: 0.022, color });
      });
    }
    return out;
  }, [height]);
  const beacon = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (beacon.current) beacon.current.visible = blink(clock.elapsedTime % 1.6 < 0.8);
  });
  const deck = height - 0.9;
  const dishY = deck - 0.8;
  const faceZ = MAST_BASE + (MAST_TOP - MAST_BASE) * (dishY / height);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
      <Box size={[1.4, 0.2, 1.4]} color="#b9bfc2" />
      {/* equipment cabinet */}
      <Box size={[0.5, 0.6, 0.35]} at={[0.35, 0.2, 0.75]} color="#d8dde0" rounded={0.04} />
      <Box size={[0.3, 0.06, 0.02]} at={[0.35, 0.55, 0.93]} color="#5cf2a0" glow={0.8} shadow={false} />

      <group position={[0, 0.2, 0]}>
        {sections.map((m, i) => (
          <Rope key={i} from={m.from} to={m.to} r={m.r} color={m.color} />
        ))}
        {/* work platform with three panel antennas */}
        <Box size={[0.75, 0.06, 0.75]} at={[0, deck, 0]} color="#8e9a9f" shadow={false} />
        {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((a) => (
          <group key={a} rotation={[0, a + Math.PI / 4, 0]}>
            <Box size={[0.08, 0.65, 0.24]} at={[0.36, deck + 0.1, 0]} color="#f7f7f7" rounded={0.02} />
          </group>
        ))}
        {/* microwave dish on a bracket, standing off the front face so it clears the legs */}
        <group position={[0, dishY, 0]}>
          {[-0.12, 0.12].map((y) => (
            <Box key={y} size={[0.06, 0.06, 0.42]} at={[0, y - 0.03, faceZ + 0.18]} color="#8e9a9f" shadow={false} />
          ))}
          <Box size={[0.1, 0.36, 0.08]} at={[0, -0.18, faceZ + 0.38]} color="#8e9a9f" shadow={false} />
          {/* bowl: a shallow hemisphere, back toward the mast, opening outward */}
          <mesh geometry={GEO.dome} position={[0, 0, faceZ + 0.62]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.36, 0.2, 0.36]} castShadow>
            <meshStandardMaterial color="#f4f6f7" roughness={0.85} flatShading side={DoubleSide} />
          </mesh>
          <Cyl r={0.37} h={0.04} at={[0, 0, faceZ + 0.62]} rot={[Math.PI / 2, 0, 0]} color="#d8dde0" center shadow={false} />
          {/* feed horn on three struts */}
          {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((a) => (
            <Rope key={a} from={[Math.cos(a) * 0.32, Math.sin(a) * 0.32, faceZ + 0.63]} to={[0, 0, faceZ + 0.9]} r={0.012} color="#8e9a9f" />
          ))}
          <Box size={[0.08, 0.08, 0.08]} at={[0, -0.04, faceZ + 0.92]} color="#5f6a70" shadow={false} />
        </group>
        {/* top spike and light */}
        <Cyl r={0.03} h={0.7} at={[0, height, 0]} color="#cfd8dc" low />
      </group>
      </Static>
      <Lone ref={beacon} geometry={GEO.ball} material={mat('#ff3b30', 1.6)} position={[0, 0.2 + height + 0.75, 0]} scale={0.09} />
    </group>
  );
}

/** A small café with a striped awning and parasols; closed (awning grey) when struggling. */
function Cafe({ at, accent, closed }: { at: [number, number]; accent: string; closed: boolean }) {
  const [x, z] = at;
  return (
    <group position={[x, 0, z]}>
      <Static>
      <Box size={[1.5, 1.2, 1.2]} color="#f4ecdc" rounded={0.08} />
      <Box size={[1.6, 0.1, 0.6]} at={[0, 1.1, 0.85]} rot={[0.3, 0, 0]} color={closed ? '#a7a196' : accent} shadow={false} />
      <Box size={[1.0, 0.5, 0.05]} at={[0, 0.3, 0.61]} color={closed ? '#5a554e' : '#cfe9f7'} shadow={false} />
      {!closed &&
        [-0.4, 0.4].map((px) => (
          <group key={px} position={[px, 0, 1.6]}>
            <Cyl r={0.03} h={1.0} color="#8e9a9f" low shadow={false} />
            <Cone r={0.37} h={0.25} at={[0, 0.95, 0]} color={accent} />
            <Cyl r={0.22} h={0.05} at={[0, 0.45, 0]} color="#f7f7f7" low shadow={false} />
          </group>
        ))}
      </Static>
    </group>
  );
}
