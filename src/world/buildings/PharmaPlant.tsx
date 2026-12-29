import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshStandardMaterial, Object3D, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS, type Doses } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { OfficeWorker, PharmaVan, Workers, type Lane } from '../agents';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Blob, Box, Cone, Cyl, GEO, mat, type Vec3 } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { CROSS_GREEN, Pack, PACK_PAINT, packShape, type PackKind } from './packs';
import { PalletBase, Pallets } from './pallets';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { PHARMA } from './siteFootprints';
import { BELT_Y, capsuleHeight, labFloors } from './sitePlan';
import type { ArchetypeProps } from './types';

/*
 * Pharmaceutical plant on the shared plan (see shared.tsx): origin at the
 * lot's back corner, rows growing toward the camera. The work runs from left
 * to right:
 *
 *   front row       drums of what the medicine is made from, then pallets of
 *                   cartons next to the trucks; all low
 *   in front        the flasks, bubbling; past the tower, the belt with the
 *                   filler and the boxer
 *   back edge       the laboratory, the capsule tower with granules swirling
 *                   behind its glass, the sterile lab (level 6), the first hall
 *
 * Behind them come more halls, a garden of medicinal herbs (tier 2) and a
 * pharmacy (tier 3).
 *
 * Activity sets the bubbles, the granules, the belt, the pharmacy's queue, the
 * lit windows and how many vans move. Decline shuts the newest halls and bays;
 * a struggling plant keeps one flask going, with unsold cartons under sheets,
 * bare beds, a shut pharmacy and weeds.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a pharmaceutical site. */
const TALL_CAPSULE = 0;
const STERILE_LAB = 1;
const HELIX = 2;

const HALL_SLOT = [0, 1, 3];
const WALL = '#fafcfc';
const BASE = '#bcd5d6';
const STEEL = '#d3dce0';
const STEEL_DARK = '#8f9ba1';
const ROOF = '#dfe7e8';
const IDLE = '#b1b3b2';
const CONCRETE = '#c4c8c4';
const DARK_GLASS = '#3f6f80';
const LEAF = '#4fa35a';

const GLASS = new MeshStandardMaterial({ color: '#d8f3f8', transparent: true, opacity: 0.32, depthWrite: false, roughness: 0.3, flatShading: true });

const LANES: Lane[][] = [
  [
    [11.15, 3.6, 11.15, 5.8],
    [1.2, 4.38, 10.6, 4.38],
  ],
  [
    [11.15, 6.6, 11.15, 9.6],
    [5.0, 6.6, 10.4, 6.6],
  ],
  [
    [11.15, 10.4, 11.15, 13.6],
    [6.3, 12.2, 10.6, 12.2],
  ],
];

const dummy = new Object3D();

const hallSlot = (index: number, crane: [number, number]): SlotDesign => {
  const { at, w, d, h } = PHARMA.halls[index];
  return {
    at: [at[0], at[1]],
    w,
    d,
    h: h + 0.4,
    crane,
    built: (p) => <Hall index={index} {...p} />,
    partial: () => (
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.15, d]} color={CONCRETE} />
          <Box size={[w, h * 0.5, 0.14]} at={[0, 0.15, -d / 2 + 0.07]} color={WALL} />
          {[-0.45, -0.15, 0.15, 0.45].map((f) => (
            <Box key={f} size={[0.1, h, d - 0.2]} at={[f * w, 0.15, 0]} color={STEEL_DARK} />
          ))}
        </Static>
      </group>
    ),
  };
};

const SLOTS: SlotDesign[] = [
  hallSlot(0, [8.15, 2.95]),
  hallSlot(1, [5.1, 7.2]),
  {
    at: [PHARMA.garden.at[0], PHARMA.garden.at[1]],
    w: PHARMA.garden.w,
    d: PHARMA.garden.d,
    h: 0.7,
    crane: [4.75, 9.5],
    built: (p) => <Garden {...p} />,
    partial: () => (
      <group position={[PHARMA.garden.at[0], 0, PHARMA.garden.at[1]]}>
        <Static>
          <Beds />
        </Static>
      </group>
    ),
  },
  hallSlot(2, [5.95, 10.3]),
  {
    at: [PHARMA.pharmacy.at[0], PHARMA.pharmacy.at[1]],
    w: PHARMA.pharmacy.w,
    d: PHARMA.pharmacy.d,
    h: 1.6,
    crane: [5.95, 13.4],
    built: (p) => <Pharmacy {...p} />,
    partial: () => (
      <group position={[PHARMA.pharmacy.at[0], 0, PHARMA.pharmacy.at[1]]}>
        <Static>
          <Box size={[PHARMA.pharmacy.w, 0.06, PHARMA.pharmacy.d]} color={CONCRETE} shadow={false} />
          <Box size={[3.2, 0.5, 0.12]} at={[-0.4, 0.06, -1.4]} color={WALL} />
          <Box size={[0.12, 0.5, 1.4]} at={[-1.95, 0.06, -0.7]} color={WALL} />
        </Static>
      </group>
    ),
  },
  {
    at: [PHARMA.pallets[1].at[0], PHARMA.pallets[1].at[1]],
    w: PHARMA.pallets[1].w,
    d: PHARMA.pallets[1].d,
    h: 0.7,
    crane: [10.95, 12.3],
    built: (p) => <Pallets site={PHARMA.pallets[1]} index={1} kind={p.doses ?? 'pills'} carton="medicines" {...p} />,
    partial: () => <PalletBase site={PHARMA.pallets[1]} />,
  },
];

export function PharmaPlant(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier, doses = 'pills' } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { tower, sterile, lab } = PHARMA;
  const top = capsuleHeight(scale, upgradeDone(props, TALL_CAPSULE));
  const floors = labFloors(scale);
  return (
    <group>
      <Laboratory floors={floors} accent={accent} seed={seed} />
      {upgradeDone(props, HELIX) && <Helix y={labHeight(floors) + 0.1} accent={accent} />}
      <Flasks accent={accent} working={h <= 0 ? 1 : 3} />
      <CapsuleTower top={top} accent={accent} />
      <Line accent={accent} />
      <Riders doses={doses} accent={accent} />
      {upgradeDone(props, STERILE_LAB) && <SterileLab accent={accent} />}
      <Drums accent={accent} />
      <Pallets site={PHARMA.pallets[0]} index={0} kind={doses} carton="medicines" {...props} />

      <UpgradeSite state={props.upgrades[TALL_CAPSULE]} at={[tower.at[0], tower.at[1]]} w={2.1} d={2.1} h={capsuleHeight(scale, true) + 0.3} />
      <UpgradeSite state={props.upgrades[STERILE_LAB]} at={[sterile.at[0], sterile.at[1]]} w={sterile.w} d={sterile.d} h={2} />
      <UpgradeSite state={props.upgrades[HELIX]} at={[lab.at[0], lab.at[1]]} w={lab.w} d={lab.d} h={labHeight(floors) + 1.6} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => <PharmaVan cab={i % 2 === 0 ? accent : '#fafcfc'} accent={accent} doses={doses} />} />

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.pharma[tier - 1].depth} seed={seed} />}
    </group>
  );
}

/** The green cross of a pharmacy, standing on `at` and facing +z. Not the red one: that is a protected emblem. */
export function GreenCross({ at, size = 0.5, glow = 0.35 }: { at: Vec3; size?: number; glow?: number }) {
  return (
    <group position={at}>
      <Box size={[size, size * 0.34, 0.06]} at={[0, size * 0.33, 0]} color={CROSS_GREEN} glow={glow} shadow={false} />
      <Box size={[size * 0.34, size, 0.07]} color={CROSS_GREEN} glow={glow} shadow={false} />
    </group>
  );
}

// ── the laboratory ───────────────────────────────────────────────────────────

const FLOOR_H = 0.82;
const labHeight = (floors: number) => 0.32 + floors * FLOOR_H;

/** The laboratory, always there and never shut: white, with a band in the company's color, one floor more for each step of size. */
function Laboratory({ floors, accent, seed }: { floors: number; accent: string; seed: number }) {
  const { at, w, d } = PHARMA.lab;
  const h = labHeight(floors);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={WALL} />
        <Box size={[w + 0.05, 0.3, d + 0.05]} color={BASE} shadow={false} />
        {Array.from({ length: floors - 1 }, (_, i) => (
          <Box key={i} size={[w + 0.06, 0.05, d + 0.06]} at={[0, 0.26 + (i + 1) * FLOOR_H, 0]} color={BASE} shadow={false} />
        ))}
        {/* a stair tower in the company's color up the near corner */}
        <Box size={[0.5, h + 0.28, 0.5]} at={[w / 2 - 0.22, 0, d / 2 - 0.22]} color={accent} />
        <Box size={[w + 0.1, 0.12, d + 0.1]} at={[0, h - 0.04, 0]} color={accent} />
        <Box size={[w - 0.06, 0.03, d - 0.06]} at={[0, h + 0.07, 0]} color={ROOF} shadow={false} />
        {[-1.05, -0.55].map((x) => (
          <group key={x} position={[x, h + 0.1, -0.6]}>
            <Cyl r={0.12} h={0.34} color={STEEL} low />
            <Cyl r={0.17} h={0.07} at={[0, 0.34, 0]} color={STEEL_DARK} low />
          </group>
        ))}
      </Static>
      <ActivityWindows at={[-0.24, 0, 0]} w={w - 0.48} d={d} floors={floors} floorHeight={FLOOR_H} baseHeight={0.42} cols={3} seed={seed} />
    </group>
  );
}

const RUNGS = 9;

/** The level-10 upgrade: a strand of DNA turning on the laboratory's roof. */
function Helix({ y, accent }: { y: number; accent: string }) {
  const motion = useMotion();
  const strand = useRef<Group>(null);
  useFrame(() => {
    if (strand.current) strand.current.rotation.y = motion.t * 0.5;
  });
  return (
    <group position={[PHARMA.lab.at[0] - 0.05, y, PHARMA.lab.at[1] + 0.05]}>
      <Static>
        <Cyl r={0.55} h={0.1} color={STEEL_DARK} />
        <Cyl r={0.48} h={0.14} color={ROOF} />
      </Static>
      <group ref={strand} position={[0, 0.2, 0]}>
        <Static moving single>
          <Cyl r={0.03} h={RUNGS * 0.19} color={STEEL} low />
          {Array.from({ length: RUNGS }, (_, i) => (
            <group key={i} position={[0, 0.1 + i * 0.19, 0]} rotation={[0, i * 0.55, 0]}>
              <Box size={[0.76, 0.045, 0.045]} color={STEEL} />
              <Blob size={[0.12, 0.12, 0.12]} at={[0.4, 0.02, 0]} color={accent} />
              <Blob size={[0.12, 0.12, 0.12]} at={[-0.4, 0.02, 0]} color="#ffffff" />
            </group>
          ))}
        </Static>
      </group>
    </group>
  );
}

const LIQUIDS = ['#2cc4ae', '#f0629a', '#f7b52c'];
const FLASK_Y = 0.16;
const FLASK_H = 0.86;
const BUBBLES = 5;

/** Three flasks as tall as a person, each with its own bright liquid, bubbling out of their necks; piped into the capsule tower. */
function Flasks({ accent, working }: { accent: string; working: number }) {
  const motion = useMotion();
  const { x, z, r } = PHARMA.flasks;
  const [tx, tz] = PHARMA.tower.at;
  const bubbles = useRef<(InstancedMesh | null)[]>([]);
  const mouth = FLASK_Y + FLASK_H + 0.06;
  useFrame(() => {
    bubbles.current.forEach((m, f) => {
      if (!m) return;
      const amount = 0.5 + motion.intensity * 0.6;
      for (let i = 0; i < BUBBLES; i++) {
        const p = (motion.t * 0.3 + i / BUBBLES + f * 0.29) % 1;
        dummy.position.set(x[f] + Math.sin(i * 2.6 + p * 4) * 0.13 * p, mouth + p * 0.95 * amount, z + Math.cos(i * 2.6 + p * 3) * 0.1 * p);
        // it grows as it rises, then pops
        dummy.scale.setScalar(p > 0.93 ? 0.0001 : (0.045 + p * 0.075) * (0.7 + amount * 0.5));
        dummy.rotation.set(0, i, 0);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      <Static>
        {x.map((px, i) => {
          const color = i < working ? LIQUIDS[i] : '#a9b2b2';
          return (
            <group key={px} position={[px, 0, z]}>
              <Cyl r={r} h={0.1} color={STEEL_DARK} />
              <Cyl r={r - 0.04} h={0.06} at={[0, 0.1, 0]} color={accent} shadow={false} />
              <Cyl r={r - 0.05} h={0.1} at={[0, FLASK_Y, 0]} color={color} />
              <Cone r={r - 0.05} h={FLASK_H} at={[0, FLASK_Y + 0.1, 0]} color={color} />
              {/* above the liquid it is only glass, up to the rim */}
              <Cone r={(r - 0.05) * 0.53} h={FLASK_H * 0.5} at={[0, FLASK_Y + 0.1 + FLASK_H * 0.5, 0]} color="#e2f3f6" shadow={false} />
              <Cyl r={0.12} h={0.36} at={[0, FLASK_Y + FLASK_H - 0.3, 0]} color="#e2f3f6" low />
              <Cyl r={0.16} h={0.06} at={[0, mouth - 0.05, 0]} color="#ffffff" low shadow={false} />
            </group>
          );
        })}
        {/* from the flasks along behind them, and up the side of the tower into its glass */}
        {x.map((px) => (
          <Cyl key={px} r={0.05} h={0.3} at={[px, 0.26, z - r - 0.02]} rot={[Math.PI / 2, 0, 0]} color={STEEL_DARK} low center shadow={false} />
        ))}
        <Cyl r={0.07} h={tx - 0.55 - x[0]} at={[(tx - 0.55 + x[0]) / 2, 0.26, 3.1]} rot={[0, 0, Math.PI / 2]} color={accent} low center />
        <Cyl r={0.07} h={3.1 - tz - 0.75} at={[tx - 0.55, 0.26, (3.1 + tz + 0.75) / 2]} rot={[Math.PI / 2, 0, 0]} color={accent} low center />
        <Cyl r={0.07} h={1.35} at={[tx - 0.55, 0.2, tz + 0.75]} color={accent} low />
      </Static>
      {x.map((px, i) =>
        i < working ? (
          <instancedMesh
            key={px}
            ref={(el) => {
              bubbles.current[i] = el;
            }}
            args={[GEO.blob, mat(LIQUIDS[i], 0.15), BUBBLES]}
            frustumCulled={false}
          />
        ) : null,
      )}
    </>
  );
}

// ── the capsule tower ────────────────────────────────────────────────────────

const [TX, TZ] = PHARMA.tower.at;
const BODY = PHARMA.tower.body;
const LEGS = 0.62;
const GRANULES = 54;

/** Where the glass half begins, and where the straight part of the capsule ends. */
const seam = (top: number) => LEGS + BODY + (top - LEGS - BODY * 2) * 0.36;
const shoulder = (top: number) => top - BODY;

/** The sector's signature: a capsule standing on legs, its lower half in the company's color, its upper half glass, with granules whirling behind it. */
function CapsuleTower({ top, accent }: { top: number; accent: string }) {
  const motion = useMotion();
  const granules = useRef<InstancedMesh>(null);
  const [mid, high] = [seam(top), shoulder(top)];
  const shape = useMemo(() => packShape('loose', accent), [accent]);
  useEffect(() => () => shape.dispose(), [shape]);
  useFrame(() => {
    const m = granules.current;
    if (!m) return;
    const room = high + BODY * 0.45 - mid;
    // blown up through the middle and down round the glass, always turning; they lie low when it is quiet
    const lift = 0.45 + Math.min(1, motion.intensity) * 0.55;
    for (let i = 0; i < GRANULES; i++) {
      const p = (motion.t * (0.16 + (i % 5) * 0.012) + i * 0.618) % 1;
      const up = Math.sin(p * Math.PI);
      const y = mid + 0.1 + room * lift * up * (0.55 + 0.45 * ((i * 0.37) % 1));
      const inner = 0.16 + 0.44 * Math.abs(Math.cos(p * Math.PI));
      const r = Math.min(inner, y > high ? Math.sqrt(Math.max(0, (BODY - 0.12) ** 2 - (y - high) ** 2)) : inner);
      const a = i * 2.4 + motion.t * 1.5;
      dummy.position.set(TX + Math.cos(a) * r, y, TZ + Math.sin(a) * r);
      dummy.rotation.set(i, a, motion.t * 2 + i);
      dummy.scale.setScalar(1.05);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group position={[TX, 0, TZ]}>
        <Static>
          <Cyl r={PHARMA.tower.r} h={0.14} color={CONCRETE} />
          {[0, 1, 2, 3].map((i) => {
            const a = Math.PI / 4 + (i * Math.PI) / 2;
            return <Cyl key={i} r={0.07} h={LEGS + BODY * 0.9} at={[Math.cos(a) * (BODY - 0.03), 0.1, Math.sin(a) * (BODY - 0.03)]} color={STEEL_DARK} low />;
          })}
          <Ball r={BODY} at={[0, LEGS + BODY, 0]} color={accent} />
          <Cyl r={BODY} h={mid - LEGS - BODY} at={[0, LEGS + BODY, 0]} color={accent} />
          <Cyl r={BODY + 0.05} h={0.14} at={[0, mid - 0.05, 0]} color="#ffffff" />
          <Cyl r={BODY - 0.05} h={0.03} at={[0, mid + 0.08, 0]} color="#eef3f4" shadow={false} />
          {/* the chute the pills leave by */}
          <Cyl r={0.2} h={LEGS - 0.2} at={[0, 0.3, 0]} color={STEEL} low />
          <Cyl r={0.02} h={0.4} at={[0, top - 0.02, 0]} color={STEEL_DARK} low shadow={false} />
          <Ball r={0.07} at={[0, top + 0.4, 0]} color="#ff5a4a" glow={0.6} shadow={false} />
        </Static>
        <mesh geometry={GEO.cyl} material={GLASS} position={[0, (mid + high) / 2 + 0.04, 0]} scale={[BODY, high - mid - 0.08, BODY]} castShadow />
        <mesh geometry={GEO.dome} material={GLASS} position={[0, high, 0]} scale={BODY} castShadow />
      </group>
      <instancedMesh key={accent} ref={granules} args={[shape, PACK_PAINT, GRANULES]} frustumCulled={false} />
    </>
  );
}

// ── the line ─────────────────────────────────────────────────────────────────

const BELT_BACK = TZ + 0.55;

/** From under the tower to the front, then along it: through the filler, and through the boxer to the machine that stacks the pallets. */
function Line({ accent }: { accent: string }) {
  const { z, filler, boxer, end, w } = PHARMA.belt;
  const leg = (x: number, lz: number) => <Box key={`${x}${lz}`} size={[0.06, BELT_Y - 0.08, 0.06]} at={[x, 0, lz]} color={STEEL_DARK} shadow={false} />;
  return (
    <Static>
      <Box size={[w, 0.08, z - BELT_BACK + w / 2]} at={[TX, BELT_Y - 0.08, (z + w / 2 + BELT_BACK) / 2]} color="#5b6970" />
      <Box size={[end - TX, 0.08, w]} at={[(end + TX) / 2, BELT_Y - 0.081, z]} color="#5b6970" />
      <Box size={[end - TX, 0.05, 0.03]} at={[(end + TX) / 2, BELT_Y - 0.06, z + w / 2 + 0.01]} color={accent} shadow={false} />
      {[5.5, 7.55, 9.45].flatMap((x) => [leg(x, z - 0.14), leg(x, z + 0.14)])}
      {leg(TX, z + 0.1)}
      {/* the filler: loose pills go in on the left, and full packs come out */}
      <Box size={[0.8, 0.86, 0.72]} at={[filler, 0, z]} color={WALL} />
      <Box size={[0.86, 0.09, 0.78]} at={[filler, 0.86, z]} color={accent} />
      <Box size={[0.82, 0.34, 0.42]} at={[filler, BELT_Y - 0.02, z]} color="#3d4a50" shadow={false} />
      <Box size={[0.5, 0.24, 0.03]} at={[filler, 0.52, z + 0.36]} color="#9fdcec" shadow={false} />
      <Cyl r={0.2} h={0.3} at={[filler, 0.95, z]} color="#e2f3f6" low />
      <Cyl r={0.215} h={0.1} at={[filler, 0.98, z]} color={accent} low shadow={false} />
      <Cyl r={0.24} h={0.06} at={[filler, 1.22, z]} color={STEEL} low shadow={false} />
      {/* the boxer: packs go into cartons */}
      <Box size={[0.86, 0.94, 0.72]} at={[boxer, 0, z]} color={WALL} />
      <Box size={[0.92, 0.1, 0.78]} at={[boxer, 0.94, z]} color={accent} />
      <Box size={[0.88, 0.36, 0.42]} at={[boxer, BELT_Y - 0.02, z]} color="#3d4a50" shadow={false} />
      <GreenCross at={[boxer - 0.12, 0.48, z + 0.37]} size={0.3} />
      <Ball r={0.06} at={[boxer + 0.28, 0.66, z + 0.37]} color="#58c26a" glow={0.5} shadow={false} />
      {/* the stacker at the end */}
      <Box size={[0.62, 0.86, 0.72]} at={[end, 0, z]} color={accent} />
      <Box size={[0.68, 0.08, 0.78]} at={[end, 0.86, z]} color={WALL} />
      <Box size={[0.03, 0.34, 0.4]} at={[end - 0.31, BELT_Y - 0.02, z]} color="#3d4a50" shadow={false} />
      <Box size={[0.4, 0.4, 0.03]} at={[end, 0.12, z + 0.36]} color="#3d4a50" shadow={false} />
    </Static>
  );
}

const PACK_SPEED = 0.42;
/** The three stretches of the belt: how far apart things ride on each. */
const GAPS = { loose: 0.2, packed: 0.34, boxed: 0.46 };

/** Loose pills from the tower to the filler, packs from there to the boxer, and cartons to the end. */
function Riders({ doses, accent }: { doses: Doses; accent: string }) {
  const motion = useMotion();
  const refs = useRef<(InstancedMesh | null)[]>([]);
  const { z, filler, boxer, end } = PHARMA.belt;
  const out = z - BELT_BACK;
  const kinds: PackKind[] = ['loose', doses, 'medicines'];
  const shapes = useMemo(() => kinds.map((k) => packShape(k, accent)), [doses, accent]);
  useEffect(() => () => shapes.forEach((g) => g.dispose()), [shapes]);
  const runs = [out + filler - TX, boxer - filler, end - boxer];
  const counts = [Math.floor(runs[0] / GAPS.loose), Math.floor(runs[1] / GAPS.packed), Math.floor(runs[2] / GAPS.boxed)];
  useFrame(() => {
    const moved = motion.t * PACK_SPEED;
    refs.current.forEach((m, k) => {
      if (!m) return;
      for (let i = 0; i < counts[k]; i++) {
        const s = (moved + (i * runs[k]) / counts[k]) % runs[k];
        dummy.scale.setScalar(1);
        if (k === 0) {
          // tipped out of the chute any way round
          const side = Math.sin(i * 5.1) * 0.08;
          if (s < out) dummy.position.set(TX + side, BELT_Y, BELT_BACK + s);
          else dummy.position.set(TX + s - out, BELT_Y, z + side);
          dummy.rotation.set(0, i * 2.4, 0);
        } else {
          dummy.position.set((k === 1 ? filler : boxer) + s, BELT_Y, z);
          dummy.rotation.set(0, 0, 0);
        }
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      {shapes.map((shape, k) => (
        <instancedMesh
          key={`${k}${kinds[k]}${accent}`}
          ref={(el) => {
            refs.current[k] = el;
          }}
          args={[shape, PACK_PAINT, counts[k]]}
          frustumCulled={false}
          castShadow={k === 2}
        />
      ))}
    </>
  );
}

// ── the other buildings ──────────────────────────────────────────────────────

/** The level-6 upgrade: a sterile lab behind a wall of glass, its air cleaned by fans and ducts on the roof. */
function SterileLab({ accent }: { accent: string }) {
  const motion = useMotion();
  const fans = useRef<(Group | null)[]>([]);
  useFrame(() => {
    fans.current.forEach((g) => {
      if (g) g.rotation.y = motion.t * 5;
    });
  });
  const { at, w, d } = PHARMA.sterile;
  const h = 1.5;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={WALL} />
        <Box size={[w + 0.04, 0.2, d + 0.04]} color={BASE} shadow={false} />
        <Box size={[w - 0.3, 0.86, 0.04]} at={[0, 0.34, d / 2 + 0.01]} color={DARK_GLASS} shadow={false} />
        <Box size={[0.04, 0.86, d - 0.3]} at={[w / 2 + 0.01, 0.34, 0]} color={DARK_GLASS} shadow={false} />
        {/* people in white and a bench, seen through the glass */}
        {[-0.55, 0.05, 0.6].map((x) => (
          <group key={x} position={[x, 0.36, d / 2 + 0.035]}>
            <Box size={[0.2, 0.4, 0.02]} color="#f3fafb" shadow={false} />
            <Box size={[0.13, 0.13, 0.02]} at={[0, 0.42, 0]} color="#f0c8a4" shadow={false} />
            <Box size={[0.15, 0.06, 0.024]} at={[0, 0.52, 0]} color="#8fd3df" shadow={false} />
          </group>
        ))}
        <Box size={[w - 0.3, 0.05, 0.03]} at={[0, 0.5, d / 2 + 0.05]} color="#b9dfe6" shadow={false} />
        {[-0.3, 0.32, 0.82].map((x, i) => (
          <Box key={x} size={[0.07, 0.13, 0.03]} at={[x, 0.55, d / 2 + 0.05]} color={LIQUIDS[i]} glow={0.3} shadow={false} />
        ))}
        {[-0.35, 0.35].map((x) => (
          <Box key={x} size={[0.04, 0.88, 0.05]} at={[x, 0.33, d / 2 + 0.03]} color={WALL} shadow={false} />
        ))}
        <Box size={[w + 0.08, 0.12, d + 0.08]} at={[0, h - 0.02, 0]} color={accent} />
        <Box size={[w - 0.04, 0.03, d - 0.04]} at={[0, h + 0.1, 0]} color={ROOF} shadow={false} />
        {[-0.5, 0.5].map((x) => (
          <group key={x} position={[x, h + 0.12, 0.35]}>
            <Box size={[0.78, 0.26, 0.78]} color={STEEL} />
            <Cyl r={0.32} h={0.02} at={[0, 0.26, 0]} color="#3d4a50" shadow={false} />
          </group>
        ))}
        <Cyl r={0.13} h={1.7} at={[0, h + 0.28, -0.5]} rot={[0, 0, Math.PI / 2]} color={STEEL} low center />
        {[-0.5, 0.5].map((x) => (
          <Cyl key={x} r={0.09} h={0.5} at={[x, h + 0.28, -0.25]} rot={[Math.PI / 2, 0, 0]} color={STEEL} low center />
        ))}
      </Static>
      {[-0.5, 0.5].map((x, i) => (
        <group
          key={x}
          position={[x, h + 0.41, 0.35]}
          ref={(el) => {
            fans.current[i] = el;
          }}
        >
          <Static moving single>
            <Box size={[0.58, 0.03, 0.12]} color="#eef3f5" />
            <Box size={[0.12, 0.03, 0.58]} color="#eef3f5" />
          </Static>
        </group>
      ))}
    </group>
  );
}

/** A packing hall: white and flat-roofed, with rooflights and a band in the company's color. The newest are shut first when health falls; the laboratory counts first and never shuts. */
function Hall({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const { at, w, d, h } = PHARMA.halls[index];
  const built = 1 + HALL_SLOT.filter((s) => isBuilt(slots as SlotState[], s)).length;
  const running = index + 1 < runningCount(HEALTH.indexOf(health), built);
  const lights = Math.round(w / 0.85);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={running ? WALL : IDLE} />
        <Box size={[w + 0.04, 0.2, d + 0.04]} color={running ? BASE : '#929594'} shadow={false} />
        <Box size={[w + 0.1, 0.16, d + 0.1]} at={[0, h - 0.06, 0]} color={running ? accent : '#84878a'} />
        <Box size={[w - 0.06, 0.03, d - 0.06]} at={[0, h + 0.09, 0]} color={running ? ROOF : '#9b9e9d'} shadow={false} />
        {Array.from({ length: lights }, (_, i) => {
          const x = -w / 2 + (w / lights) * (i + 0.5);
          return (
            <group key={i} position={[x, h + 0.1, 0]}>
              <Box size={[0.5, 0.12, d * 0.62]} color={STEEL} />
              <Box size={[0.4, 0.03, d * 0.62 - 0.1]} at={[0, 0.12, 0]} color={running ? '#9fdcec' : '#6d7778'} shadow={false} />
            </group>
          );
        })}
        {!running && (
          <group position={[-w / 2 + 0.5, 0, d / 2 + 0.12]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={w} d={d} floors={1} floorHeight={h * 0.7} baseHeight={h * 0.32} cols={lights} seed={seed + index + 1} closed={!running} />
    </group>
  );
}

// ── the yard ─────────────────────────────────────────────────────────────────

/** Drums of what the medicine is made from, in front of the flasks and lower than they are. */
function Drums({ accent }: { accent: string }) {
  const { at, w, d } = PHARMA.drums;
  const colors = ['#2f7fc4', '#f3f6f6', accent, '#2f7fc4', '#f7b52c'];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#c9cdc8" shadow={false} />
        {[-1.76, -1.32, -0.88, -0.44, 0].flatMap((x, i) =>
          [-0.28, 0.2].map((z, k) => {
            const color = colors[(i + k * 2) % colors.length];
            return (
              <group key={`${x}${z}`} position={[x + k * 0.12, 0.05, z]}>
                <Cyl r={0.18} h={0.42} color={color} low />
                <Cyl r={0.19} h={0.03} at={[0, 0.13, 0]} color={STEEL_DARK} low shadow={false} />
                <Cyl r={0.19} h={0.03} at={[0, 0.28, 0]} color={STEEL_DARK} low shadow={false} />
                <Cyl r={0.14} h={0.02} at={[0, 0.42, 0]} color="#e9efef" low shadow={false} />
              </group>
            );
          }),
        )}
        {/* white sacks of powder beside them */}
        {[0.85, 1.32, 1.78].flatMap((x) => [-0.24, 0.24].map((z) => <Box key={`${x}${z}`} size={[0.4, 0.18, 0.42]} at={[x, 0.05, z]} color="#f4f6f3" rounded={0.06} />))}
        {[1.08, 1.55].map((x) => (
          <group key={x}>
            <Box size={[0.4, 0.18, 0.42]} at={[x, 0.22, -0.12]} color="#e6ecea" rounded={0.06} />
            <Box size={[0.2, 0.02, 0.24]} at={[x, 0.395, -0.12]} color={accent} shadow={false} />
          </group>
        ))}
      </Static>
    </group>
  );
}

// ── the garden and the pharmacy ──────────────────────────────────────────────

/** The four beds: which side each is on, and what flowers in it. */
const HERBS: [number, number, string][] = [
  [-1, -1, '#9a78d6'],
  [1, -1, '#ffffff'],
  [-1, 1, '#f7c93a'],
  [1, 1, '#f07fa8'],
];

/** Lawn and soil: the paths between the four beds make a cross. */
function Beds() {
  const { w, d } = PHARMA.garden;
  return (
    <>
      <Box size={[w, 0.06, d]} color="#eef0e8" shadow={false} />
      {HERBS.map(([x, z]) => (
        <group key={`${x}${z}`} position={[x * (w / 4 + 0.1), 0.04, z * (d / 4 + 0.1)]}>
          <Box size={[w / 2 - 0.34, 0.12, d / 2 - 0.34]} color="#b98a5c" shadow={false} />
          <Box size={[w / 2 - 0.44, 0.03, d / 2 - 0.44]} at={[0, 0.11, 0]} color="#80593a" shadow={false} />
        </group>
      ))}
    </>
  );
}

/** Herbs that medicines come from, in four beds round a cross of paths. A struggling company leaves them bare. */
function Garden({ health }: ArchetypeProps) {
  const { at, w, d } = PHARMA.garden;
  const tended = HEALTH.indexOf(health) > 0;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Beds />
        {tended &&
          HERBS.flatMap(([sx, sz, flower]) =>
            [-0.42, 0, 0.42].flatMap((dx, i) =>
              [-0.38, 0, 0.38].map((dz, k) => (
                <group key={`${sx}${sz}${dx}${dz}`} position={[sx * (w / 4 + 0.1) + dx, 0.17, sz * (d / 4 + 0.1) + dz]}>
                  <Blob size={[0.17, 0.13, 0.16]} at={[0, 0.09, 0]} rot={[0, i + k, 0]} color={(i + k) % 2 ? LEAF : '#6cb866'} />
                  <Cone r={0.07} h={0.24} at={[0.03, 0.14, 0.03]} color={flower} />
                  <Cone r={0.05} h={0.17} at={[-0.08, 0.13, 0.06]} color={flower} />
                </group>
              )),
            ),
          )}
        <Cyl r={0.3} h={0.16} at={[0, 0.05, 0]} color="#d9ddd4" />
        <Cyl r={0.24} h={0.02} at={[0, 0.21, 0]} color={tended ? '#6fc6de' : '#a39a88'} shadow={false} />
        {tended && <Cone r={0.07} h={0.3} at={[0, 0.2, 0]} color="#c9eef6" shadow={false} />}
      </Static>
    </group>
  );
}

const QUEUE = 9;

/** The company's own pharmacy: a shop under a big green cross, with a queue that grows when it is busy. */
function Pharmacy({ accent, health, doses = 'pills' }: ArchetypeProps) {
  const motion = useMotion();
  const people = useRef<(Group | null)[]>([]);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = PHARMA.pharmacy;
  useFrame(() => {
    const n = agentCount(motion, QUEUE, 1);
    people.current.forEach((g, i) => {
      if (g) g.visible = i < n;
    });
  });
  const [sw, sd, sh] = [3.2, 1.3, 0.95];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.06, d]} color={on ? '#d3e3dc' : '#aeb2ae'} shadow={false} />
        <group position={[-0.45, 0.06, -0.85]}>
          <Box size={[sw, sh, sd]} color={on ? WALL : IDLE} />
          <Box size={[sw + 0.1, 0.14, sd + 0.1]} at={[0, sh - 0.04, 0]} color={on ? CROSS_GREEN : '#84878a'} />
          <Box size={[sw - 0.06, 0.03, sd - 0.06]} at={[0, sh + 0.09, 0]} color={ROOF} shadow={false} />
          {/* the window, with what it sells on the shelves */}
          <Box size={[1.7, 0.56, 0.04]} at={[-0.6, 0.18, sd / 2 + 0.01]} color={on ? '#cdeef4' : '#5c6466'} shadow={false} />
          {on && [-1.2, -0.9, -0.6, -0.3, 0].map((x) => <Pack key={x} kind={doses} accent={accent} at={[x, 0.24, sd / 2 + 0.1]} size={0.95} />)}
          {on && <Box size={[1.8, 0.05, 0.24]} at={[-0.6, 0.18, sd / 2 + 0.12]} color="#ffffff" shadow={false} />}
          <Box size={[0.5, 0.66, 0.04]} at={[0.85, 0, sd / 2 + 0.01]} color={on ? DARK_GLASS : '#7a6f62'} shadow={false} />
          {on &&
            Array.from({ length: 11 }, (_, i) => (
              <group key={i} position={[-1.45 + i * 0.29, 0.8, sd / 2 + 0.2]} rotation={[0.35, 0, 0]}>
                <Box size={[0.29, 0.04, 0.5]} color={i % 2 ? '#ffffff' : CROSS_GREEN} />
              </group>
            ))}
          {/* the cross on the roof, turned to the camera */}
          <group position={[0, sh + 0.1, 0.1]} rotation={[0, Math.PI / 4, 0]}>
            <Box size={[0.08, 0.2, 0.08]} color={STEEL_DARK} shadow={false} />
            <group position={[0, 0.18, 0]} scale={on ? 1 : 0.98}>
              <Box size={[0.92, 0.32, 0.14]} at={[0, 0.3, 0]} color={on ? CROSS_GREEN : '#7f8886'} glow={on ? 0.35 : 0} />
              <Box size={[0.32, 0.92, 0.15]} color={on ? CROSS_GREEN : '#7f8886'} glow={on ? 0.35 : 0} />
            </group>
          </group>
        </group>
        {/* a bench and two round bushes in front */}
        <Box size={[0.9, 0.06, 0.26]} at={[-1.3, 0.24, 0.85]} color="#a37444" />
        {[-1.65, -0.95].map((x) => (
          <Box key={x} size={[0.06, 0.2, 0.24]} at={[x, 0.06, 0.85]} color={STEEL_DARK} shadow={false} />
        ))}
        {[-2.05, 1.75].map((x) => (
          <group key={x} position={[x, 0.06, x < 0 ? 0.85 : -0.9]}>
            <Cyl r={0.2} h={0.2} color="#f3f6f6" low />
            <Ball r={0.24} at={[0, 0.36, 0]} color={on ? LEAF : '#9a8a5c'} />
          </group>
        ))}
      </Static>
      {on &&
        Array.from({ length: QUEUE }, (_, i) => {
          // out of the door, then along the front
          const [x, z] = i < 3 ? [0.42, 0.22 + i * 0.42] : [0.42 + (i - 3) * 0.36, 1.32];
          return (
            <group
              key={i}
              position={[Math.min(2.2, x), 0.06, z - (i > 7 ? 0.45 : 0)]}
              ref={(el) => {
                people.current[i] = el;
              }}
            >
              <OfficeWorker shirt={['#4f7fd1', '#e8e3d6', '#d65a5a', '#3f9a7a', '#f0b84a', '#8a6ad1'][(i * 5) % 6]} hair={['#3a2a20', '#1f1a18', '#6b4a30'][i % 3]} />
            </group>
          );
        })}
    </group>
  );
}
