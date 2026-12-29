import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, CylinderGeometry, MeshBasicMaterial, Object3D, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS, type Steel } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { SteelTruck, Worker, Workers, type Lane } from '../agents';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Box, Cone, Cyl, GEO, mat, type Vec3 } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { PACK_PAINT } from './packs';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { STEEL } from './siteFootprints';
import { BELT_Y, furnaceHeight } from './sitePlan';
import { pieceShape, SteelPile } from './steel';
import type { ArchetypeProps } from './types';

/*
 * Steel mill on the shared plan (see shared.tsx): origin at the lot's back
 * corner, rows growing toward the camera. The work runs from left to right:
 *
 *   front row       scrap, then the yard of finished steel next to the trucks
 *   in front        the hoist that carries scrap up the furnace, ingots
 *                   cooling, and the rolling line with its two stands
 *   back edge       the furnace, the casting bay where the ladle pours, the
 *                   fume cleaner (level 6), the first hall
 *
 * Behind them come more halls, a scrapyard with a magnet crane (tier 2) and a
 * steel frame going up, with the crew on a beam at lunch (tier 3).
 *
 * Activity sets the ladle, the hoist, the bars on the line, the smoke, the lit
 * windows and how many trucks move. Decline shuts the newest halls and bays; a
 * struggling mill keeps a few bars rolling, but the ladle hangs empty, the
 * steel in the yard rusts and weeds grow.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a steel site. */
const TALL_FURNACE = 0;
const FUME_CLEANER = 1;
const CONTROL_CABIN = 2;

const HALL_SLOT = [0, 1, 3];
const WALL = '#c9d0d6';
const BASE = '#8b949c';
const IRON = '#4c555d';
const IRON_LIGHT = '#737e87';
const BRICK = '#8d5a45';
const ROOF = '#97a1aa';
const IDLE = '#a5a6a5';
const CONCRETE = '#b9bab6';
const MOLTEN = '#ffa22e';
const HOT = '#ff6a1f';

const LANES: Lane[][] = [
  [
    [11.15, 3.6, 11.15, 5.8],
    [1.2, 4.36, 10.6, 4.36],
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
/** A cylinder narrower at the top, and a bucket wider at the top. */
const TAPER = new CylinderGeometry(0.62, 1, 1, 16);
const BUCKET = new CylinderGeometry(1, 0.78, 1, 14);
/** Metal that gives its own light; its color is set per instance. */
const GLOWING = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false });

const hallSlot = (index: number, crane: [number, number]): SlotDesign => {
  const { at, w, d, h } = STEEL.halls[index];
  return {
    at: [at[0], at[1]],
    w,
    d,
    h: h + 0.5,
    crane,
    built: (p) => <Hall index={index} {...p} />,
    partial: () => (
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.15, d]} color={CONCRETE} />
          <Box size={[w, h * 0.5, 0.14]} at={[0, 0.15, -d / 2 + 0.07]} color={WALL} />
          {[-0.45, -0.15, 0.15, 0.45].map((f) => (
            <Box key={f} size={[0.1, h, d - 0.2]} at={[f * w, 0.15, 0]} color={IRON_LIGHT} />
          ))}
        </Static>
      </group>
    ),
  };
};

const pad = (p: { at: readonly [number, number]; w: number; d: number }, children?: React.ReactNode) => (
  <group position={[p.at[0], 0, p.at[1]]}>
    <Static>
      <Box size={[p.w, 0.06, p.d]} color={CONCRETE} shadow={false} />
      {children}
    </Static>
  </group>
);

const SLOTS: SlotDesign[] = [
  hallSlot(0, [8.15, 2.95]),
  hallSlot(1, [5.1, 7.2]),
  {
    at: [STEEL.magnet.at[0], STEEL.magnet.at[1]],
    w: STEEL.magnet.w,
    d: STEEL.magnet.d,
    h: 1.6,
    crane: [4.75, 9.5],
    built: (p) => <MagnetYard {...p} />,
    partial: () => pad(STEEL.magnet, <Cyl r={0.4} h={0.5} at={[-1.1, 0.06, -0.95]} color={IRON_LIGHT} />),
  },
  hallSlot(2, [5.95, 10.3]),
  {
    at: [STEEL.frame.at[0], STEEL.frame.at[1]],
    w: STEEL.frame.w,
    d: STEEL.frame.d,
    h: 2,
    crane: [5.95, 13.4],
    built: (p) => <SteelFrame {...p} />,
    partial: () => pad(STEEL.frame, [-1.6, 0, 1.6].map((x) => <Box key={x} size={[0.12, 0.7, 0.12]} at={[x, 0.06, -0.9]} color={BRICK} />)),
  },
  {
    at: [STEEL.yards[1].at[0], STEEL.yards[1].at[1]],
    w: STEEL.yards[1].w,
    d: STEEL.yards[1].d,
    h: 0.7,
    crane: [10.95, 12.3],
    built: (p) => <Yard index={1} {...p} />,
    partial: () => pad(STEEL.yards[1]),
  },
];

export function SteelMill(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier, steel = 'bars' } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { furnace, cleaner, bay } = STEEL;
  const top = furnaceHeight(scale, upgradeDone(props, TALL_FURNACE));
  const working = h > 0;
  return (
    <group>
      <Furnace top={top} accent={accent} working={working} />
      <Hoist top={top} accent={accent} />
      <CastingBay accent={accent} working={working} cabin={upgradeDone(props, CONTROL_CABIN)} />
      <Ingots working={working} />
      <Line accent={accent} />
      <Riders steel={steel} accent={accent} few={!working} />
      {upgradeDone(props, FUME_CLEANER) && <FumeCleaner accent={accent} />}
      <Scrap accent={accent} />
      <Yard index={0} {...props} />

      <UpgradeSite state={props.upgrades[TALL_FURNACE]} at={[furnace.at[0], furnace.at[1]]} w={2.3} d={2.3} h={furnaceHeight(scale, true) + 0.3} />
      <UpgradeSite state={props.upgrades[FUME_CLEANER]} at={[cleaner.at[0], cleaner.at[1]]} w={cleaner.w} d={cleaner.d} h={2.2} />
      <UpgradeSite state={props.upgrades[CONTROL_CABIN]} at={[bay.at[0], bay.at[1]]} w={bay.w} d={bay.d} h={bay.h + 1.2} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => <SteelTruck cab={i % 2 === 0 ? accent : '#f3f1ea'} accent={accent} steel={steel} />} />

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.steel[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── the furnace ──────────────────────────────────────────────────────────────

const [FX, FZ] = STEEL.furnace.at;
const HEARTH = 0.95;
/** How high the furnace's spout and the ladle's hinge are. */
const SPOUT_Y = 2.3;
const SMOKE = 7;

/** The sector's signature: a furnace in the company's color, wide at the belly and narrow at the top, glowing round its foot and smoking. */
function Furnace({ top, accent, working }: { top: number; accent: string; working: boolean }) {
  const motion = useMotion();
  const smoke = useRef<InstancedMesh>(null);
  const shaft = top - HEARTH - 0.55;
  const wide = (y: number) => 1.02 * (1 - 0.38 * ((y - HEARTH - 0.35) / shaft));
  useFrame(() => {
    const m = smoke.current;
    if (!m) return;
    for (let i = 0; i < SMOKE; i++) {
      const p = (motion.t * 0.13 + i / SMOKE) % 1;
      dummy.position.set(FX - 0.3 + p * 0.9, top + 0.75 + p * 2.1, FZ - 0.3 - p * 0.5);
      dummy.rotation.set(i, p * 2, 0);
      dummy.scale.setScalar(Math.max(0.0001, (0.13 + p * 0.36) * Math.sin(Math.PI * Math.min(1, p * 1.15)) * (0.45 + motion.intensity * 0.75)));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group position={[FX, 0, FZ]}>
        <Static>
          <Cyl r={STEEL.furnace.r} h={0.12} color={CONCRETE} />
          <Cyl r={0.86} h={HEARTH} color={IRON} />
          <Cyl r={0.9} h={0.09} at={[0, 0.72, 0]} color={IRON_LIGHT} shadow={false} />
          {/* fire behind the openings round the foot */}
          {[0.05, 0.75, 1.45].map((a) => (
            <group key={a} rotation={[0, -a, 0]}>
              <Cyl r={0.15} h={0.1} at={[0.86, 0.42, 0]} rot={[0, 0, Math.PI / 2]} color={IRON_LIGHT} low center shadow={false} />
              <Cyl r={0.1} h={0.12} at={[0.87, 0.42, 0]} rot={[0, 0, Math.PI / 2]} color={working ? MOLTEN : '#6b4030'} glow={working ? 0.9 : 0} low center shadow={false} />
            </group>
          ))}
          <Cyl r={1.04} h={0.35} at={[0, HEARTH, 0]} color={IRON_LIGHT} />
          <mesh geometry={TAPER} material={mat(accent)} position={[0, HEARTH + 0.35 + shaft / 2, 0]} scale={[1.02, shaft, 1.02]} castShadow receiveShadow />
          {[0.3, 0.62, 0.92].map((f) => {
            const y = HEARTH + 0.35 + shaft * f;
            return <Cyl key={f} r={wide(y) + 0.045} h={0.09} at={[0, y, 0]} color="#eef1f3" shadow={false} />;
          })}
          {/* the platform round the top, and the bell that closes it */}
          <Cyl r={0.86} h={0.07} at={[0, top - 0.2, 0]} color={IRON} />
          <Cyl r={0.5} h={0.3} at={[0, top - 0.15, 0]} color={IRON_LIGHT} />
          <Cone r={0.5} h={0.34} at={[0, top + 0.15, 0]} color={IRON} />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <Box key={i} size={[0.03, 0.24, 0.03]} at={[Math.cos(i * 0.785) * 0.82, top - 0.13, Math.sin(i * 0.785) * 0.82]} color="#f2c230" shadow={false} />
          ))}
          <Cyl r={0.1} h={0.75} at={[-0.3, top, -0.3]} color={IRON} low />
          {/* a pipe down its back corner */}
          <Cyl r={0.13} h={top - 0.5} at={[-0.78, 0, -0.72]} color={IRON_LIGHT} low />
          <Cyl r={0.13} h={0.95} at={[-0.45, top - 0.5, -0.42]} rot={[0, -Math.PI / 4, Math.PI / 2]} color={IRON_LIGHT} low center />
        </Static>
      </group>
      {/* the spout toward the ladle, with the melt running along it */}
      <group position={[FX + 1.05, SPOUT_Y, FZ]} rotation={[0, 0, -0.2]}>
        <Static>
          <Box size={[0.95, 0.1, 0.32]} color={IRON} />
          {[-0.14, 0.14].map((z) => (
            <Box key={z} size={[0.95, 0.12, 0.06]} at={[0, 0.08, z]} color={IRON_LIGHT} shadow={false} />
          ))}
          <Box size={[0.95, 0.03, 0.2]} at={[0.01, 0.1, 0]} color={working ? MOLTEN : '#5a4038'} glow={working ? 0.9 : 0} shadow={false} />
        </Static>
      </group>
      <instancedMesh ref={smoke} args={[GEO.blob, mat('#a7a5a3'), SMOKE]} frustumCulled={false} />
    </>
  );
}

/** Scrap rides up a steep track to the furnace's top in a red cart, tips in and comes back down. */
function Hoist({ top, accent }: { top: number; accent: string }) {
  const motion = useMotion();
  const cart = useRef<Group>(null);
  const load = useRef<Group>(null);
  const foot: Vec3 = [FX, 0.12, 4.05];
  const up = top - 0.1 - foot[1];
  const back = foot[2] - (FZ + 0.78);
  const length = Math.hypot(up, back);
  const tilt = Math.atan2(up, back);
  useFrame(() => {
    const p = (motion.t * 0.055) % 1;
    const ease = (f: number) => f * f * (3 - 2 * f);
    const s = p < 0.12 ? 0 : p < 0.5 ? ease((p - 0.12) / 0.38) : p < 0.62 ? 1 : ease(1 - (p - 0.62) / 0.38);
    cart.current?.position.set(0, 0.11, -0.25 - s * (length - 0.55));
    if (load.current) load.current.visible = p < 0.56;
  });
  return (
    <group position={foot} rotation={[tilt, 0, 0]}>
      <Static>
        {[-0.2, 0.2].map((x) => (
          <Box key={x} size={[0.07, 0.09, length]} at={[x, 0, -length / 2]} color={IRON} />
        ))}
        {Array.from({ length: Math.round(length / 0.42) }, (_, i) => (
          <Box key={i} size={[0.46, 0.05, 0.07]} at={[0, -0.03, -0.15 - i * 0.42]} color={IRON_LIGHT} shadow={false} />
        ))}
      </Static>
      <group ref={cart}>
        {/* a wheeled frame that follows the track, and the cart hung on it level, so its load doesn't look about to slide out */}
        <Static moving single>
          <Box size={[0.36, 0.05, 0.56]} at={[0, 0.02, 0]} color={IRON_LIGHT} />
          {[-0.2, 0.2].flatMap((x) => [-0.2, 0.2].map((z) => <Cyl key={`${x}${z}`} r={0.07} h={0.07} at={[x, 0, z]} rot={[0, 0, Math.PI / 2]} color="#2c2c34" low center shadow={false} />))}
        </Static>
        <group position={[0, 0.27, 0.1]} rotation={[-tilt, 0, 0]}>
          <Static moving single>
            <Box size={[0.46, 0.32, 0.42]} color={accent} />
            <Box size={[0.5, 0.06, 0.46]} at={[0, 0.28, 0]} color="#f3f1ea" />
            <Box size={[0.38, 0.02, 0.34]} at={[0, 0.33, 0]} color="#33302e" shadow={false} />
          </Static>
          <group ref={load}>
            <Static moving single>
              <Box size={[0.2, 0.16, 0.2]} at={[-0.08, 0.3, 0.05]} rot={[0, 0.4, 0.2]} color="#7d8890" />
              <Box size={[0.18, 0.14, 0.18]} at={[0.1, 0.3, -0.07]} rot={[0.2, 0.9, 0]} color="#b0633f" />
            </Static>
          </group>
        </group>
      </group>
    </group>
  );
}

// ── the casting bay ──────────────────────────────────────────────────────────

const { caster: CASTER, h: GANTRY } = STEEL.bay;
const FILL_X = 3.32;
const POUR_X = 4.22;
const LADLE_Y = 1.78;
const SPARKS = 16;
/** The ladle's round, as shares of it: filling, across, tipping, pouring, back upright, and home. */
const ROUND = { filled: 0.2, across: 0.36, tipped: 0.44, poured: 0.72, upright: 0.8 };

/** A gantry over the pit: the ladle takes the melt from the furnace, crosses the bay and pours it into the caster, with sparks flying. */
function CastingBay({ accent, working, cabin }: { accent: string; working: boolean; cabin: boolean }) {
  const motion = useMotion();
  const trolley = useRef<Group>(null);
  const bucket = useRef<Group>(null);
  const melt = useRef<Group>(null);
  const tap = useRef<Group>(null);
  const pour = useRef<Group>(null);
  const sparks = useRef<InstancedMesh>(null);
  const z = FZ;
  const { at, w, d } = STEEL.bay;
  useFrame(() => {
    const p = working ? (motion.t * 0.075) % 1 : 0.95;
    const ease = (f: number) => {
      const c = Math.max(0, Math.min(1, f));
      return c * c * (3 - 2 * c);
    };
    const across = ease((p - ROUND.filled) / (ROUND.across - ROUND.filled)) * (1 - ease((p - ROUND.upright) / (1 - ROUND.upright)));
    const tip = ease((p - ROUND.across) / (ROUND.tipped - ROUND.across)) * (1 - ease((p - ROUND.poured) / (ROUND.upright - ROUND.poured)));
    if (trolley.current) trolley.current.position.x = FILL_X + across * (POUR_X - FILL_X);
    if (bucket.current) bucket.current.rotation.z = -tip * 1.05;
    const full = p < ROUND.filled ? p / ROUND.filled : p < ROUND.tipped ? 1 : Math.max(0, 1 - (p - ROUND.tipped) / (ROUND.poured - ROUND.tipped));
    if (melt.current) {
      melt.current.visible = working && full > 0.04;
      melt.current.position.y = -0.14 + full * 0.36;
    }
    if (tap.current) tap.current.visible = working && p < ROUND.filled - 0.02;
    const pouring = working && p > ROUND.tipped - 0.02 && p < ROUND.poured;
    if (pour.current) pour.current.visible = pouring;
    const m = sparks.current;
    if (!m) return;
    m.visible = pouring;
    if (!pouring) return;
    for (let i = 0; i < SPARKS; i++) {
      const q = (motion.t * 0.9 + i / SPARKS + (i % 3) * 0.11) % 1;
      const a = i * 2.4;
      const far = 0.25 + (i % 5) * 0.12;
      dummy.position.set(CASTER - 0.12 + Math.cos(a) * far * q, 1.02 + 2.1 * q * (0.6 + (i % 4) * 0.16) - 2.4 * q * q, z + Math.sin(a) * far * q);
      dummy.rotation.set(q * 8, i, 0);
      dummy.scale.setScalar(0.075 * (1 - q * 0.7));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const posts = [at[0] - w / 2 + 0.12, at[0] + w / 2 - 0.12].flatMap((x) => [at[1] - d / 2 + 0.12, at[1] + d / 2 - 0.12].map((pz): [number, number] => [x, pz]));
  return (
    <>
      <Static>
        <Box size={[w, 0.06, d]} at={[at[0], 0, at[1]]} color="#8f918f" shadow={false} />
        {posts.map(([x, pz]) => (
          <Box key={`${x}${pz}`} size={[0.15, GANTRY, 0.15]} at={[x, 0, pz]} color={accent} />
        ))}
        {[at[1] - d / 2 + 0.12, at[1] + d / 2 - 0.12].map((pz) => (
          <group key={pz}>
            <Box size={[w, 0.2, 0.18]} at={[at[0], GANTRY, pz]} color={accent} />
            <Box size={[w, 0.05, 0.08]} at={[at[0], GANTRY + 0.2, pz]} color={IRON} shadow={false} />
          </group>
        ))}
        {/* the caster: a funnel on a block; the hot strand leaves at its foot */}
        <Box size={[0.72, 0.8, 0.95]} at={[CASTER, 0, z]} color={IRON} />
        <Box size={[0.8, 0.14, 1.03]} at={[CASTER, 0.8, z]} color={IRON_LIGHT} />
        <Box size={[0.56, 0.03, 0.62]} at={[CASTER, 0.925, z]} color={working ? MOLTEN : '#5a4038'} glow={working ? 0.9 : 0} shadow={false} />
        <Box size={[0.4, 0.3, 0.04]} at={[CASTER, BELT_Y - 0.04, z + 0.48]} color={working ? HOT : '#3a3230'} glow={working ? 0.9 : 0} shadow={false} />
        {cabin && (
          <group position={[at[0] - 0.1, GANTRY + 0.25, at[1] - 0.72]}>
            <Box size={[1.7, 0.1, 0.8]} color={IRON} />
            <Box size={[1.5, 0.62, 0.66]} at={[0, 0.1, 0]} color="#9fdcec" />
            {[-0.74, -0.25, 0.25, 0.74].map((x) => (
              <Box key={x} size={[0.06, 0.64, 0.7]} at={[x, 0.1, 0]} color="#f3f5f6" shadow={false} />
            ))}
            <Box size={[1.74, 0.12, 0.88]} at={[0, 0.72, 0]} color={accent} />
            <Cyl r={0.03} h={0.6} at={[0.6, 0.84, 0]} color={IRON} low shadow={false} />
            <Box size={[0.12, 0.12, 0.12]} at={[0.6, 1.42, 0]} color="#ff5a4a" glow={0.6} shadow={false} />
          </group>
        )}
      </Static>
      <group ref={trolley} position={[FILL_X, 0, z]}>
        <Static moving>
          <Box size={[0.26, 0.16, d - 0.1]} at={[0, GANTRY + 0.22, at[1] - z]} color="#f2c230" />
          <Box size={[0.42, 0.24, 0.5]} at={[0, GANTRY + 0.36, 0]} color={IRON} />
          {[-0.46, 0.46].map((pz) => (
            <Box key={pz} size={[0.05, GANTRY + 0.24 - LADLE_Y, 0.05]} at={[0, LADLE_Y, pz]} color={IRON} shadow={false} />
          ))}
        </Static>
        <group ref={bucket} position={[0, LADLE_Y, 0]}>
          <Static moving single>
            <mesh geometry={BUCKET} material={mat(IRON_LIGHT)} position={[0, 0, 0]} scale={[0.4, 0.62, 0.4]} castShadow />
            <Cyl r={0.42} h={0.08} at={[0, 0.2, 0]} color={accent} />
            <Cyl r={0.05} h={0.96} color={IRON} rot={[Math.PI / 2, 0, 0]} low center />
            <Cyl r={0.35} h={0.02} at={[0, 0.3, 0]} color="#33302e" shadow={false} />
          </Static>
          <group ref={melt}>
            <Static moving>
              <Cyl r={0.34} h={0.03} at={[0, 0.09, 0]} color={MOLTEN} glow={0.9} shadow={false} />
            </Static>
          </group>
        </group>
      </group>
      <group ref={tap}>
        <Static moving>
          <Cyl r={0.055} h={SPOUT_Y - 0.02 - LADLE_Y} at={[FILL_X - 0.17, LADLE_Y - 0.05, z]} color={MOLTEN} glow={0.9} low shadow={false} />
        </Static>
      </group>
      <group ref={pour}>
        <Static moving>
          <Cyl r={0.07} h={0.68} at={[POUR_X + 0.47, 0.92, z]} color={MOLTEN} glow={0.9} low shadow={false} />
        </Static>
      </group>
      <instancedMesh ref={sparks} args={[GEO.box, SPARK, SPARKS]} frustumCulled={false} />
    </>
  );
}
const SPARK = new MeshBasicMaterial({ color: '#ffd45a', toneMapped: false });

/** Ingots cooling in their row: the nearest to the furnace still glows. */
function Ingots({ working }: { working: boolean }) {
  const { at, w } = STEEL.ingots;
  const heat = working ? ['#ff8a2a', '#e8502a', '#a8432f', '#75645f'] : ['#75645f', '#75645f', '#6d6a69', '#6d6a69'];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, STEEL.ingots.d]} color="#8f918f" shadow={false} />
        {heat.map((color, i) => (
          <group key={i} position={[-0.63 + i * 0.42, 0.05, 0]}>
            <Box size={[0.32, 0.06, 0.66]} color={IRON} shadow={false} />
            <Box size={[0.22, 0.24, 0.54]} at={[0, 0.06, 0]} color={color} glow={working && i < 2 ? 0.7 - i * 0.25 : 0} rounded={0.04} />
          </group>
        ))}
      </Static>
    </group>
  );
}

// ── the rolling line ─────────────────────────────────────────────────────────

const LINE_BACK = FZ + 0.5;
const ROLLS = 14;

/** Rollers from under the caster to the front, then along it, through two rolling stands to the shear at the end. */
function Line({ accent }: { accent: string }) {
  const motion = useMotion();
  const rolls = useRef<(Group | null)[]>([]);
  const { z, stands, end, w } = STEEL.line;
  useFrame(() => {
    rolls.current.forEach((g, i) => {
      if (g) g.rotation.z = (i % 2 ? 1 : -1) * motion.t * 3;
    });
  });
  return (
    <>
      <Static>
        {[-0.15, 0.15].map((x) => (
          <Box key={x} size={[0.06, 0.1, z - LINE_BACK + (x < 0 ? w / 2 : -w / 2)]} at={[CASTER + x, BELT_Y - 0.14, (z + LINE_BACK) / 2 + (x < 0 ? w / 4 : -w / 4)]} color={IRON} />
        ))}
        {Array.from({ length: 4 }, (_, i) => (
          <Cyl key={i} r={0.05} h={w} at={[CASTER, BELT_Y - 0.06, LINE_BACK + 0.25 + i * 0.36]} rot={[0, 0, Math.PI / 2]} color={IRON_LIGHT} low center shadow={false} />
        ))}
        {[z - 0.15, z + 0.15].map((lz) => (
          <Box key={lz} size={[end - CASTER + 0.15, 0.1, 0.06]} at={[(end + CASTER) / 2 - 0.08, BELT_Y - 0.14, lz]} color={lz > z ? accent : IRON} />
        ))}
        {Array.from({ length: ROLLS }, (_, i) => (
          <Cyl key={i} r={0.05} h={w} at={[CASTER + ((i + 0.3) * (end - CASTER)) / ROLLS, BELT_Y - 0.06, z]} rot={[Math.PI / 2, 0, 0]} color={IRON_LIGHT} low center shadow={false} />
        ))}
        {[5.6, 7.55, 9.45].flatMap((x) => [z - 0.15, z + 0.15].map((lz) => <Box key={`${x}${lz}`} size={[0.06, BELT_Y - 0.12, 0.06]} at={[x, 0, lz]} color={IRON} shadow={false} />))}
        {stands.map((x) => (
          <group key={x} position={[x, 0, z]}>
            <Box size={[0.75, 0.12, 0.72]} color={IRON} />
            {[-0.28, 0.28].map((pz) => (
              <Box key={pz} size={[0.36, 1.05, 0.13]} at={[0, 0.1, pz]} color={accent} />
            ))}
            <Box size={[0.42, 0.14, 0.72]} at={[0, 1.13, 0]} color="#f3f1ea" />
            <Cyl r={0.07} h={0.26} at={[0, 1.27, 0]} color={IRON} low />
            <Cyl r={0.17} h={0.05} at={[0, 1.5, 0]} color="#f2c230" low />
          </group>
        ))}
        {/* the shear at the end, that cuts it to length */}
        <Box size={[0.62, 0.86, 0.72]} at={[end, 0, z]} color={accent} />
        <Box size={[0.68, 0.08, 0.78]} at={[end, 0.86, z]} color="#f3f1ea" />
        <Box size={[0.03, 0.4, 0.44]} at={[end - 0.31, BELT_Y - 0.04, z]} color="#2f363c" shadow={false} />
      </Static>
      {stands.flatMap((x, s) =>
        [BELT_Y + 0.26, BELT_Y - 0.14].map((y, r) => (
          <group
            key={`${x}${y}`}
            position={[x, y, z]}
            ref={(el) => {
              rolls.current[s * 2 + r] = el;
            }}
          >
            <Static moving single>
              <Cyl r={0.14} h={0.42} rot={[Math.PI / 2, 0, 0]} color="#d5dbe0" low center />
              <Box size={[0.05, 0.05, 0.43]} at={[0.1, -0.025, 0]} color={IRON} shadow={false} />
            </Static>
          </group>
        )),
      )}
    </>
  );
}

const SPEED = 0.55;
const STEAM = 6;
/** The heat of a bar on its way: from the caster to the second stand. */
const HEAT = ['#ffb53d', '#ff7a24', '#d9402a'].map((c) => new Color(c));

/** Thick glowing blocks as far as the first stand, long red bars from there to the second, then the finished steel, steaming as it cools. */
function Riders({ steel, accent, few }: { steel: Steel; accent: string; few: boolean }) {
  const motion = useMotion();
  const hot = useRef<InstancedMesh>(null);
  const done = useRef<InstancedMesh>(null);
  const steam = useRef<InstancedMesh>(null);
  const { z, stands, end } = STEEL.line;
  const shape = useMemo(() => pieceShape(steel, accent), [steel, accent]);
  useEffect(() => () => shape.dispose(), [shape]);
  const out = z - LINE_BACK;
  const runs = [out + stands[0] - CASTER, stands[1] - stands[0], end - stands[1]];
  const counts = few ? [2, 1, 1] : [5, 2, 3];
  const color = useMemo(() => new Color(), []);
  useFrame(() => {
    const moved = motion.t * SPEED;
    const m = hot.current;
    if (m) {
      for (let i = 0; i < counts[0]; i++) {
        const s = (moved + (i * runs[0]) / counts[0]) % runs[0];
        const turning = Math.max(0, Math.min(1, (s - out + 0.2) / 0.4));
        dummy.position.set(CASTER + Math.max(0, s - out), BELT_Y + 0.05, Math.min(z, LINE_BACK + s));
        dummy.rotation.set(0, (1 - turning) * (Math.PI / 2), 0);
        dummy.scale.set(0.42, 0.12, 0.17);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, color.lerpColors(HEAT[0], HEAT[1], s / runs[0]));
      }
      for (let i = 0; i < counts[1]; i++) {
        const s = (moved + (i * runs[1]) / counts[1]) % runs[1];
        const k = counts[0] + i;
        dummy.position.set(stands[0] + s, BELT_Y + 0.03, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.72, 0.07, 0.13);
        dummy.updateMatrix();
        m.setMatrixAt(k, dummy.matrix);
        m.setColorAt(k, color.lerpColors(HEAT[1], HEAT[2], s / runs[1]));
      }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    if (done.current) {
      for (let i = 0; i < counts[2]; i++) {
        const s = (moved + (i * runs[2]) / counts[2]) % runs[2];
        dummy.position.set(stands[1] + s, BELT_Y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(steel === 'coils' ? 0.78 : 0.62);
        dummy.updateMatrix();
        done.current.setMatrixAt(i, dummy.matrix);
      }
      done.current.instanceMatrix.needsUpdate = true;
    }
    if (steam.current) {
      for (let i = 0; i < STEAM; i++) {
        const p = (motion.t * 0.35 + i / STEAM) % 1;
        dummy.position.set(stands[1] + 0.45 + (i % 3) * 0.16, BELT_Y + 0.15 + p * 0.95, z + Math.sin(i * 2.1) * 0.14);
        dummy.rotation.set(0, i + p, 0);
        dummy.scale.setScalar(Math.max(0.0001, (0.06 + p * 0.13) * Math.sin(Math.PI * p) * (few ? 0.6 : 1.1)));
        dummy.updateMatrix();
        steam.current.setMatrixAt(i, dummy.matrix);
      }
      steam.current.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh key={`h${few}`} ref={hot} args={[GEO.box, GLOWING, counts[0] + counts[1]]} frustumCulled={false} />
      <instancedMesh key={`${steel}${accent}${few}`} ref={done} args={[shape, PACK_PAINT, counts[2]]} frustumCulled={false} castShadow />
      <instancedMesh ref={steam} args={[GEO.blob, mat('#ffffff'), STEAM]} frustumCulled={false} />
    </>
  );
}

// ── the other buildings ──────────────────────────────────────────────────────

/** The level-6 upgrade: the furnace's fumes are drawn over here and cleaned. */
function FumeCleaner({ accent }: { accent: string }) {
  const motion = useMotion();
  const fan = useRef<Group>(null);
  useFrame(() => {
    if (fan.current) fan.current.rotation.z = -motion.t * 4;
  });
  const { at, w, d } = STEEL.cleaner;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.1, d]} color={CONCRETE} shadow={false} />
        <Box size={[w - 0.1, 0.95, 1.0]} at={[0, 0.1, 0.45]} color={WALL} />
        <Box size={[w, 0.12, 1.08]} at={[0, 1.03, 0.45]} color={accent} />
        <Box size={[0.5, 0.6, 0.04]} at={[-0.62, 0.1, 0.97]} color={IRON} shadow={false} />
        <Cyl r={0.4} h={0.08} at={[0.35, 0.58, 0.97]} rot={[Math.PI / 2, 0, 0]} color={IRON} center shadow={false} />
        {[-0.7, 0, 0.7].map((x) => (
          <group key={x} position={[x, 0, -0.52]}>
            <Cyl r={0.31} h={1.75} at={[0, 0.1, 0]} color="#e3e8eb" />
            <Cyl r={0.325} h={0.12} at={[0, 1.35, 0]} color={accent} shadow={false} />
            <Cone r={0.31} h={0.3} at={[0, 1.85, 0]} color={IRON_LIGHT} />
          </group>
        ))}
        <Cyl r={0.12} h={1.9} at={[-0.2, 2.2, -0.52]} rot={[0, 0, Math.PI / 2]} color={IRON_LIGHT} low center />
      </Static>
      <group ref={fan} position={[0.35, 0.58, 1.02]}>
        <Static moving single>
          <Box size={[0.66, 0.12, 0.03]} at={[0, -0.06, 0]} color="#eef3f5" shadow={false} />
          <Box size={[0.12, 0.66, 0.03]} at={[0, -0.33, 0]} color="#eef3f5" shadow={false} />
        </Static>
      </group>
    </group>
  );
}

/** A rolling hall under a sawtooth roof. The newest are shut first when health falls; the furnace counts first and never shuts. */
function Hall({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const { at, w, d, h } = STEEL.halls[index];
  const built = 1 + HALL_SLOT.filter((s) => isBuilt(slots as SlotState[], s)).length;
  const running = index + 1 < runningCount(HEALTH.indexOf(health), built);
  const teeth = Math.round(w / 0.85);
  const tooth = w / teeth;
  const slope = Math.atan2(0.36, tooth);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={running ? WALL : IDLE} />
        <Box size={[w + 0.04, 0.2, d + 0.04]} color={running ? BASE : '#8b8c8b'} shadow={false} />
        <Box size={[w + 0.08, 0.13, d + 0.08]} at={[0, h - 0.06, 0]} color={running ? accent : '#7d8083'} />
        {Array.from({ length: teeth }, (_, i) => {
          // each tooth: glass on its steep side, toward the camera's right, and a slope behind it
          const x = -w / 2 + tooth * (i + 1);
          return (
            <group key={i} position={[x, h + 0.05, 0]}>
              <Box size={[0.07, 0.38, d]} at={[-0.04, 0, 0]} color={running ? '#a9dfee' : '#6d7778'} />
              <Box size={[Math.hypot(tooth, 0.36), 0.06, d + 0.04]} at={[-tooth / 2, 0.17, 0]} rot={[0, 0, slope]} color={running ? ROOF : '#8b8e8d'} />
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
      <ActivityWindows at={[0, 0, 0]} w={w} d={d} floors={1} floorHeight={h * 0.7} baseHeight={h * 0.32} cols={teeth} seed={seed + index + 1} closed={!running} />
    </group>
  );
}

// ── the yards ────────────────────────────────────────────────────────────────

const SCRAP_COLORS = ['#7d8890', '#b0633f', '#5f8fb5', '#c9b04a', '#94a0a8', '#a84a40', '#6f9a78'];

/** Crushed cars and offcuts heaped on `w` × `d`, higher in the middle. A different `turn` makes a different heap. */
function Heap({ w, d, n, high = 0.5, turn = 0 }: { w: number; d: number; n: number; high?: number; turn?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const a = i * 2.4 + turn * 1.7;
        const r = Math.sqrt((i + 0.5) / n);
        const size = 0.23 + ((i * 7 + turn * 3) % 5) * 0.04;
        return <Box key={i} size={[size * 1.25, size * 0.8, size]} at={[Math.cos(a) * r * (w / 2 - 0.2), (1 - r) * high, Math.sin(a) * r * (d / 2 - 0.2)]} rot={[0.15 * ((i % 3) - 1), i * 1.3 + turn, 0.12 * ((i % 4) - 1.5)]} color={SCRAP_COLORS[(i * (turn % 2 ? 3 : 1) + turn * 2) % SCRAP_COLORS.length]} />;
      })}
    </>
  );
}

/** Scrap waiting for the hoist, in two open bins, in front of the furnace and lower than it. */
function Scrap({ accent }: { accent: string }) {
  const { at, w, d } = STEEL.scrap;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#a3a49f" shadow={false} />
        {[-w / 2 + 0.06, 0, w / 2 - 0.06].map((x) => (
          <Box key={x} size={[0.12, 0.42, d]} at={[x, 0, 0]} color={CONCRETE} />
        ))}
        <Box size={[w, 0.42, 0.12]} at={[0, 0, -d / 2 + 0.06]} color={CONCRETE} />
        <Box size={[w + 0.02, 0.07, 0.14]} at={[0, 0.42, -d / 2 + 0.06]} color={accent} shadow={false} />
        {[-1.05, 1.05].map((x) => (
          <group key={x} position={[x, 0.05, 0.08]}>
            <Heap w={1.85} d={1.0} n={x < 0 ? 14 : 10} high={x < 0 ? 0.4 : 0.26} turn={x < 0 ? 0 : 1} />
          </group>
        ))}
      </Static>
    </group>
  );
}

/** Four piles of finished steel on timbers. A struggling company's lie there rusting. */
function Yard({ index, accent, health, steel = 'bars' }: ArchetypeProps & { index: number }) {
  const { at, w, d } = STEEL.yards[index];
  const rusty = HEALTH.indexOf(health) <= 0;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.04, d]} color="#a3a49f" shadow={false} />
        {[0, 1, 2, 3].map((i) => {
          const x = (i - 1.5) * (w / 4);
          return (
            <group key={i} position={[x, 0.04, 0]}>
              {[-0.3, 0.3].map((dx) => (
                <Box key={dx} size={[0.1, 0.07, 1.0]} at={[dx, 0, 0]} color="#a37444" shadow={false} />
              ))}
              <SteelPile kind={steel} accent={accent} rusty={rusty} at={[0, 0.07, 0]} />
            </group>
          );
        })}
      </Static>
    </group>
  );
}

/** A crane swings a magnet from one heap of scrap to the other and back. It stands still when the company struggles. */
function MagnetYard({ accent, health }: ArchetypeProps) {
  const motion = useMotion();
  const boom = useRef<Group>(null);
  const hook = useRef<Group>(null);
  const load = useRef<Group>(null);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = STEEL.magnet;
  useFrame(() => {
    // pick up at one heap, swing, drop at the other, swing back
    const p = on ? (motion.t * 0.07) % 1 : 0.9;
    const ease = (f: number) => {
      const c = Math.max(0, Math.min(1, f));
      return c * c * (3 - 2 * c);
    };
    const swing = ease((p - 0.2) / 0.25) * (1 - ease((p - 0.7) / 0.28));
    if (boom.current) boom.current.rotation.y = -0.12 - swing * 1.3;
    const low = Math.max(0, Math.sin(Math.PI * Math.min(1, p / 0.2)), p > 0.47 && p < 0.68 ? Math.sin((Math.PI * (p - 0.47)) / 0.21) : 0);
    if (hook.current) hook.current.position.y = 1.12 - low * 0.45;
    if (load.current) load.current.visible = on && p > 0.1 && p < 0.575;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#a3a49f" shadow={false} />
        <group position={[0.85, 0.05, -0.75]}>
          <Heap w={1.45} d={1.35} n={9} high={0.3} turn={2} />
        </group>
        <group position={[-0.7, 0.05, 0.85]}>
          <Heap w={1.6} d={1.3} n={14} high={0.46} turn={3} />
        </group>
        <Cyl r={0.42} h={0.18} at={[-1.05, 0.05, -0.95]} color={IRON} />
        <Cyl r={0.17} h={1.2} at={[-1.05, 0.2, -0.95]} color={IRON_LIGHT} low />
      </Static>
      <group ref={boom} position={[-1.05, 1.35, -0.95]}>
        <Static moving single>
          <Box size={[0.62, 0.42, 0.5]} at={[-0.08, 0, 0]} color={accent} />
          <Box size={[0.06, 0.24, 0.36]} at={[0.24, 0.12, 0]} color="#cfe9f7" shadow={false} />
          <Box size={[2.0, 0.13, 0.15]} at={[1.1, 0.36, 0]} color="#f2c230" />
        </Static>
        <group position={[1.9, -1.35, 0]}>
          <group ref={hook} position={[0, 1.1, 0]}>
            <Static moving single>
              <Box size={[0.03, 0.62, 0.03]} at={[0, 0.12, 0]} color={IRON} shadow={false} />
              <Cyl r={0.3} h={0.13} color={IRON} />
              <Cyl r={0.31} h={0.05} at={[0, 0.03, 0]} color="#e8463a" shadow={false} />
            </Static>
            <group ref={load}>
              <Static moving single>
                <Box size={[0.3, 0.2, 0.24]} at={[-0.06, -0.22, 0.03]} rot={[0.1, 0.5, 0.1]} color="#7d8890" />
                <Box size={[0.22, 0.18, 0.2]} at={[0.14, -0.2, -0.08]} rot={[0, 1.1, 0.2]} color="#a84a40" />
              </Static>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}

const LUNCH = 6;
const HELMETS = ['#ffcf3a', '#ffffff', '#ff8a2a', '#5b9bd5', '#ffcf3a', '#7bc47f'];

/** A steel frame going up beside the mill, with the crew sitting in a row along the top beam at lunch. */
function SteelFrame({ accent, health }: ArchetypeProps) {
  const motion = useMotion();
  const crew = useRef<(Group | null)[]>([]);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = STEEL.frame;
  useFrame(() => {
    const n = on ? agentCount(motion, LUNCH, 2) : 0;
    crew.current.forEach((g, i) => {
      if (g) g.visible = i < n;
    });
  });
  const beam = on ? '#c4523a' : '#8f6a58';
  const [xs, zs] = [[-1.5, 0, 1.5], [-1.0, 0.2]];
  const FLOOR = 0.92;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.06, d]} color="#b3b4af" shadow={false} />
        <group position={[-0.35, 0.06, 0]}>
          {xs.flatMap((x) => zs.map((z) => <Box key={`${x}${z}`} size={[0.13, FLOOR * 2 + (x < 1 ? 0.35 : 0), 0.13]} at={[x, 0, z]} color={beam} />))}
          {[1, 2].flatMap((f) => [
            ...zs.map((z) => <Box key={`x${f}${z}`} size={[3.2, 0.13, 0.13]} at={[0, FLOOR * f - 0.13, z]} color={beam} />),
            ...xs.map((x) => <Box key={`z${f}${x}`} size={[0.11, 0.11, 1.2]} at={[x, FLOOR * f - 0.12, -0.4]} color={beam} />),
          ])}
          {/* two braces, and the first floor laid */}
          <Box size={[1.72, 0.07, 0.07]} at={[-0.75, FLOOR * 0.45, 0.2]} rot={[0, 0, 0.52]} color={accent} shadow={false} />
          <Box size={[1.72, 0.07, 0.07]} at={[0.75, FLOOR * 0.45, 0.2]} rot={[0, 0, -0.52]} color={accent} shadow={false} />
          <Box size={[1.45, 0.05, 1.1]} at={[-0.75, FLOOR, -0.4]} color="#d9dcd8" />
          {/* the flag on its highest corner */}
          <Box size={[0.03, 0.55, 0.03]} at={[-1.5, FLOOR * 2 + 0.35, -1.0]} color={IRON} shadow={false} />
          <Box size={[0.42, 0.24, 0.03]} at={[-1.27, FLOOR * 2 + 0.64, -1.0]} color={accent} shadow={false} />
        </group>
        {/* girders waiting on the ground */}
        <SteelPile kind="beams" accent={on ? accent : '#8f6a58'} at={[-0.9, 0.06, 1.1]} size={0.8} long={1.6} />
        <Box size={[0.5, 0.3, 0.36]} at={[1.2, 0.06, 1.05]} color="#e08a2c" />
      </Static>
      {Array.from({ length: LUNCH }, (_, i) => (
        <group
          key={i}
          position={[-0.35 - 1.25 + i * 0.5, 0.06 + FLOOR * 2 - 0.24, 0.24]}
          ref={(el) => {
            crew.current[i] = el;
          }}
        >
          <Worker helmet={HELMETS[i]} legs={false} />
          <Static moving single cast={false}>
            <Box size={[0.17, 0.08, 0.2]} at={[0, 0.24, 0.1]} color="#3f5f8f" shadow={false} />
            <Box size={[0.17, 0.24, 0.08]} at={[0, 0.02, 0.2]} color="#3f5f8f" shadow={false} />
          </Static>
        </group>
      ))}
    </group>
  );
}
