import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { LatheGeometry, MeshStandardMaterial, Object3D, Vector2, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS, type Refinery } from '../../config/companies';
import { HEALTH } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { FuelTruck, GasTruck, Worker, Workers, type Lane } from '../agents';
import { wobble } from '../calm';
import { dropMark } from '../dropMark';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Bend, bendPoints, Blob, Box, Cone, Cyl, Dome, GEO, mat, Rope, type Vec3 } from '../kit';
import { useMotion } from '../motion';
import { Many } from '../movers';
import { Static } from '../Static';
import { Airliner, BODY_Y, ENGINE_X } from './Airliner';
import { BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TankLabel, TIER_BAYS, TrafficCone, upgradeDone, Weeds, type SlotDesign } from './shared';
import { REFINERY } from './siteFootprints';
import { COLUMN_FOOT, columnHeight, columnLayers, LAYERS } from './sitePlan';
import type { ArchetypeProps } from './types';

/*
 * Refinery on the shared plan (see shared.tsx): origin at the lot's back
 * corner, rows growing toward the camera. The work runs from left to right:
 *
 *   back edge     the black tank of crude oil, the furnace that heats it (two
 *                 chambers from level 6), the glass column it parts in, the
 *                 flare, the control room
 *   in front      five pipes from the column's five layers to five
 *                 tanks, each in its fuel's color
 *   front corner  what this refinery is known for
 *
 * Behind them come bigger tanks and a fire station (tier 2), then a pond where
 * the plant's water is cleaned, more tanks and drums (tier 3).
 *
 * Activity sets the fire, the bubbles in the column, the fuel running through
 * the pipes, the flare and how many tankers move. Decline drains the newest
 * tanks and shuts bays; a struggling refinery burns low, its column is down to
 * a few bubbles, the flare is out and the pond has dried up.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a refinery. */
const TALL_COLUMN = 0;
const SECOND_CHAMBER = 1;
const LIT_STAIR = 2;

const STORE_SLOT = [1, 4];
const STEEL = '#b9c2c7';
const STEEL_DARK = '#66727a';
const DARK = '#3c454b';
const IDLE = '#a5a6a5';
const RUST = '#a8835e';
const CONCRETE = '#c9c8c2';
const WHITE = '#f3f1ea';
const BRICK = '#b8694c';
const CRUDE = '#24211f';
const HOT = '#e8641f';
const SAFETY = '#f2c230';
const WATER = '#5bb8dc';
const [BITUMEN, DIESEL, JET, PETROL, GAS] = LAYERS.map((l) => l.color);
/** What the tankers in the bays carry. */
const LOADS = [PETROL, DIESEL, GAS, PETROL, BITUMEN, JET, GAS];

const GLASS = new MeshStandardMaterial({ color: '#e6f6fa', transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.3, flatShading: true });
/** A tongue of flame, one unit tall from its foot: round low down, drawn to a point. */
const FLAME = new LatheGeometry(
  [[0, 0], [0.7, 0.06], [1, 0.24], [0.82, 0.46], [0.42, 0.74], [0, 1]].map(([x, y]) => new Vector2(x, y)),
  8,
);

/** Where people walk. None in front of the crude tank: they would cover what the refinery is known for. */
const LANES: Lane[][] = [
  [
    [11.15, 3.6, 11.15, 5.8],
    [5.6, 5.3, 10.8, 5.3],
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
const TINY = 0.0001;

/** What each group of bigger tanks holds, left to right. */
const STORED = [
  [PETROL, DIESEL],
  [BITUMEN, JET, GAS],
];
/** The middle of a group's `i`th tank, from the group's own middle. */
const storeX = (index: number, i: number) => ((i + 0.5) / STORED[index].length - 0.5) * REFINERY.stores[index].w;

/** The name painted on a fuel's tank, and white paint where the tank is dark. */
const nameOf = (color: string) => LAYERS.find((l) => l.color === color)!.fuel.toUpperCase();
const inkOn = (color: string) => (color === BITUMEN || color === PETROL ? '#ffffff' : '#2f3437');

const storeSlot = (index: number, crane: [number, number]): SlotDesign => {
  const { at, w, d } = REFINERY.stores[index];
  return {
    at: [at[0], at[1]],
    w,
    d,
    h: 1.9,
    crane,
    built: (p) => <Stores index={index} {...p} />,
    partial: () => (
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.12, d]} color={CONCRETE} />
          {STORED[index].map((_, i) => storeX(index, i)).map((x) => (
            <Cyl key={x} r={0.7} h={0.5} at={[x, 0.12, 0]} color={STEEL} />
          ))}
        </Static>
      </group>
    ),
  };
};

const SLOTS: SlotDesign[] = [
  {
    at: [REFINERY.control.at[0], REFINERY.control.at[1]],
    w: REFINERY.control.w,
    d: REFINERY.control.d,
    h: 1.7,
    crane: [11.1, 2.95],
    built: (p) => <ControlRoom {...p} />,
    partial: () => (
      <group position={[REFINERY.control.at[0], 0, REFINERY.control.at[1]]}>
        <Static>
          <Box size={[1.9, 0.12, 2.0]} color={CONCRETE} />
          <Box size={[1.7, 0.7, 0.12]} at={[0, 0.12, -0.8]} color={WHITE} />
          {[-0.78, 0.78].flatMap((x) => [-0.8, 0.7].map((z) => <Box key={`${x}${z}`} size={[0.1, 1.2, 0.1]} at={[x, 0.12, z]} color={STEEL_DARK} />))}
        </Static>
      </group>
    ),
  },
  storeSlot(0, [5.1, 7.2]),
  {
    at: [REFINERY.fire.at[0], REFINERY.fire.at[1]],
    w: REFINERY.fire.w,
    d: REFINERY.fire.d,
    h: 1.8,
    crane: [4.8, 9.5],
    built: (p) => <FireStation {...p} />,
    partial: () => (
      <group position={[REFINERY.fire.at[0], 0, REFINERY.fire.at[1]]}>
        <Static>
          <Box size={[REFINERY.fire.w, 0.06, REFINERY.fire.d]} color="#b3b5b6" shadow={false} />
          <Box size={[2.9, 0.6, 0.12]} at={[-0.1, 0.06, -1.4]} color={BRICK} />
          {[-1.5, -0.1, 1.3].map((x) => (
            <Box key={x} size={[0.12, 1.1, 0.12]} at={[x, 0.06, -0.3]} color={BRICK} />
          ))}
        </Static>
      </group>
    ),
  },
  {
    at: [REFINERY.pond.at[0], REFINERY.pond.at[1]],
    w: REFINERY.pond.w,
    d: REFINERY.pond.d,
    h: 1.1,
    crane: [4.85, 13.4],
    built: (p) => <Pond {...p} />,
    partial: () => (
      <group position={[REFINERY.pond.at[0], 0, REFINERY.pond.at[1]]}>
        <Static>
          <PondBank />
          <Blob size={[1.35, 0.05, 1.15]} at={[0, 0.05, 0]} color="#8f6f48" shadow={false} />
        </Static>
      </group>
    ),
  },
  storeSlot(1, [5.95, 10.0]),
  {
    at: [REFINERY.drums.at[0], REFINERY.drums.at[1]],
    w: REFINERY.drums.w,
    d: REFINERY.drums.d,
    h: 0.9,
    crane: [10.95, 12.3],
    built: (p) => <Drums {...p} />,
    partial: () => (
      <group position={[REFINERY.drums.at[0], 0, REFINERY.drums.at[1]]}>
        <Static>
          <DrumBase />
        </Static>
      </group>
    ),
  },
];

export function RefineryPlant(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier, refinery = 'bitumen' } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { column, furnace } = REFINERY;
  const top = columnHeight(scale, upgradeDone(props, TALL_COLUMN));
  const poor = h <= 0;
  const chambers = upgradeDone(props, SECOND_CHAMBER) ? 2 : 1;
  return (
    <group>
      <CrudeTank accent={accent} scale={scale} rusty={poor} />
      <Furnace chambers={chambers} accent={accent} poor={poor} />
      <Column top={top} accent={accent} poor={poor} />
      {upgradeDone(props, LIT_STAIR) && <Stair top={top} accent={accent} />}
      <Pipes top={top} poor={poor} />
      <FuelTanks rusty={poor} />
      <Flare lit={!poor} />
      <KnownFor kind={refinery} accent={accent} />

      <UpgradeSite state={props.upgrades[TALL_COLUMN]} at={[column.at[0], column.at[1]]} w={1.9} d={1.9} h={columnHeight(scale, true) + 0.5} />
      <UpgradeSite state={props.upgrades[SECOND_CHAMBER]} at={[furnace[1].at[0], furnace[1].at[1]]} w={furnace[1].w} d={furnace[1].d} h={2.2} />
      <UpgradeSite state={props.upgrades[LIT_STAIR]} at={[column.at[0], column.at[1]]} w={1.95} d={1.95} h={top + 0.5} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      {/* each tanker's bands are the color of the fuel it carries; gas has a truck of its own */}
      <BayVehicles bays={open} vehicle={(i) => (LOADS[i % LOADS.length] === GAS ? <GasTruck cab={accent} /> : <FuelTruck cab={accent} accent={LOADS[i % LOADS.length]} fuel="petrol" />)} />

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(2 + tier * 3, h)} />
      {poor && <Weeds depth={SITE_TIERS.refinery[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── the crude oil and the fire ───────────────────────────────────────────────

const PIPE_Y = 0.42;

/** The drops on the crude tank's plate and round the oil can's label. */
const CRUDE_MARK = dropMark(0.145, 0.44);
const OILS_MARK = dropMark(0.1, 0.28, 0.815);

/** The tank of crude oil: black, open under a rail, so the oil shows from above. */
function CrudeTank({ accent, scale, rusty }: { accent: string; scale: number; rusty: boolean }) {
  const { at, r } = REFINERY.crude;
  const h = 1.45 + scale * 0.7;
  const body = r - 0.1;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Cyl r={r} h={0.1} color={CONCRETE} shadow={false} />
        <Cyl r={body} h={h} at={[0, 0.1, 0]} color={rusty ? '#5b4a40' : '#3a3633'} />
        <Cyl r={body + 0.02} h={0.2} at={[0, 0.1 + h * 0.62, 0]} color={rusty ? RUST : accent} shadow={false} />
        <Cyl r={body + 0.04} h={0.09} at={[0, h + 0.04, 0]} color={STEEL} />
        <Cyl r={body - 0.07} h={0.04} at={[0, h + 0.1, 0]} color={CRUDE} shadow={false} />
        {/* a black drop on a white round plate: what is in it */}
        <group rotation={[0, Math.PI / 4, 0]}>
          <Cyl r={0.36} h={0.05} at={[0, 0.1 + h * 0.34, body - 0.01]} rot={[Math.PI / 2, 0, 0]} color={WHITE} center shadow={false} />
          <mesh geometry={CRUDE_MARK} material={mat(CRUDE)} position={[0, h * 0.34 - 0.1, body + 0.03]} />
        </group>
      </Static>
    </group>
  );
}

const FIRES = 5;
const CHAMBER_H = 1.5;
const STACK = 3.7;

/** Brick chambers with an open front: the oil goes through a coil over the flames, in black and out glowing. */
function Furnace({ chambers, accent, poor }: { chambers: number; accent: string; poor: boolean }) {
  const motion = useMotion();
  const flames = useRef<InstancedMesh>(null);
  const hearts = useRef<InstancedMesh>(null);
  const smoke = useRef<InstancedMesh>(null);
  const units = REFINERY.furnace.slice(0, chambers);
  const crude = REFINERY.crude;
  const [cx, cz] = REFINERY.column.at;
  const n = FIRES * chambers;
  const [fx, fz] = REFINERY.furnace[0].at;
  useFrame(() => {
    const t = motion.t;
    const heat = (0.45 + motion.intensity * 0.65) * (poor ? 0.55 : 1);
    [flames.current, hearts.current].forEach((m, layer) => {
      if (!m) return;
      for (let i = 0; i < n; i++) {
        const { at } = units[Math.floor(i / FIRES)];
        const across = (i % FIRES) / (FIRES - 1) - 0.5;
        const lick = wobble(Math.sin(t * (6 + (i % 3)) + i * 2.1)) * 0.14 + wobble(Math.sin(t * 11 + i * 1.3)) * 0.06;
        dummy.position.set(at[0] + across * 0.72, 0.3, at[1] + 0.52 + layer * 0.08 + (i % 2) * 0.05);
        dummy.rotation.set(0, i, wobble(Math.sin(t * 4 + i * 1.7)) * 0.14);
        dummy.scale.set(layer ? 0.075 : 0.13, Math.max(TINY, (0.85 - Math.abs(across) * 0.4 + lick) * heat * (layer ? 0.55 : 1)), 0.09);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
    const s = smoke.current;
    if (!s) return;
    for (let i = 0; i < 6; i++) {
      const p = (t * 0.12 + i / 6) % 1;
      dummy.position.set(fx - 0.3 + p * 0.8, STACK + 0.1 + p * 1.7, fz - 0.4 - p * 0.4);
      dummy.rotation.set(i, p * 2, 0);
      dummy.scale.setScalar(Math.max(TINY, (0.1 + p * 0.28) * Math.sin(Math.PI * Math.min(1, p * 1.15)) * heat));
      dummy.updateMatrix();
      s.setMatrixAt(i, dummy.matrix);
    }
    s.instanceMatrix.needsUpdate = true;
  });
  const first = units[units.length - 1].at[0] - 0.675;
  return (
    <>
      <Static>
        {/* the crude's black pipe in, and the hot pipe out */}
        <Rope from={[crude.at[0] + crude.r - 0.15, PIPE_Y, 1.5]} to={[first + 0.05, PIPE_Y, 1.5]} r={0.1} color={CRUDE} shadow />
        <Rope from={[fx + 0.6, 1.1, 1.45]} to={[cx - 0.6, 1.1, cz]} r={0.1} color={HOT} shadow />
        {units.map(({ at, w, d }, u) => (
          <group key={u} position={[at[0], 0, at[1]]}>
            <Box size={[w, 0.12, d]} color={CONCRETE} />
            <Box size={[w - 0.05, CHAMBER_H, d - 0.35]} at={[0, 0.12, -0.17]} color={BRICK} />
            {/* the open front: two cheeks and a lintel round the fire */}
            {[-1, 1].map((s) => (
              <Box key={s} size={[0.15, CHAMBER_H, 0.34]} at={[s * (w / 2 - 0.1), 0.12, 0.56]} color={BRICK} />
            ))}
            <Box size={[w - 0.05, 0.28, 0.34]} at={[0, CHAMBER_H - 0.16, 0.56]} color={BRICK} />
            <Box size={[w - 0.3, CHAMBER_H - 0.3, 0.03]} at={[0, 0.14, 0.41]} color="#5c2412" glow={0.25} shadow={false} />
            <Box size={[w - 0.3, 0.14, 0.32]} at={[0, 0.12, 0.56]} color={DARK} shadow={false} />
            {/* the coil: the oil darkens the first turn and glows by the last */}
            {[CRUDE, '#7a3014', HOT].map((color, k) => (
              // each color runs from the middle of one turn to the middle of the next
              <Bend
                key={color}
                path={([[-1, -0.085], [-1, 0], [1, 0], [1, 0.085]] as const).slice(k ? 0 : 1, k < 2 ? 4 : 3).map(([s, y]) => [s * (k === 1 ? -0.46 : 0.46), 0.72 + k * 0.17 + y, 0.6])}
                corner={0.08}
                r={0.05}
                color={color}
              />
            ))}
            <Box size={[w, 0.14, d]} at={[0, CHAMBER_H + 0.12, 0]} color={accent} />
            <Box size={[w - 0.35, 0.22, d - 0.4]} at={[0, CHAMBER_H + 0.26, -0.1]} color={STEEL} />
          </group>
        ))}
        <group position={[fx - 0.3, 0, fz - 0.4]}>
          <Cyl r={0.2} h={STACK - CHAMBER_H - 0.4} at={[0, CHAMBER_H + 0.4, 0]} color={WHITE} />
          <Cyl r={0.21} h={0.24} at={[0, STACK - 0.5, 0]} color="#d8463b" shadow={false} />
          <Cyl r={0.21} h={0.24} at={[0, STACK - 1.05, 0]} color="#d8463b" shadow={false} />
          <Cyl r={0.25} h={0.08} at={[0, STACK - 0.02, 0]} color={DARK} />
        </group>
      </Static>
      <Many key={`f${n}`} ref={flames} args={[FLAME, mat('#ff6a1f', 0.85), n]} frustumCulled={false} />
      <Many key={`h${n}`} ref={hearts} args={[FLAME, mat('#ffd23f', 0.95), n]} frustumCulled={false} />
      <Many ref={smoke} args={[GEO.blob, mat('#d5d2cc'), 6]} frustumCulled={false} />
    </>
  );
}

// ── the column ───────────────────────────────────────────────────────────────

const [CX, CZ] = REFINERY.column.at;
const BODY = REFINERY.column.body;
const BUBBLES = 30;

/** The glass column: heated oil parts into five fuels, the heaviest at the bottom and gas on top. */
function Column({ top, accent, poor }: { top: number; accent: string; poor: boolean }) {
  const motion = useMotion();
  const bubbles = useRef<InstancedMesh>(null);
  const layers = columnLayers(top);
  const glass = top - COLUMN_FOOT;
  const n = poor ? 8 : BUBBLES;
  useFrame(() => {
    const m = bubbles.current;
    if (!m) return;
    for (let i = 0; i < n; i++) {
      const p = (motion.t * (0.13 + (i % 5) * 0.018) + i * 0.618) % 1;
      const a = i * 2.4 + wobble(Math.sin(motion.t + i)) * 0.07;
      dummy.position.set(CX + Math.cos(a) * (BODY - 0.06), COLUMN_FOOT + p * (glass - 0.06), CZ + Math.sin(a) * (BODY - 0.06));
      dummy.rotation.set(0, i, 0);
      dummy.scale.setScalar(p > 0.97 ? TINY : (0.03 + p * 0.06) * (0.7 + motion.intensity * 0.6));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group position={[CX, 0, CZ]}>
        <Static>
          <Cyl r={REFINERY.column.r} h={0.12} color={CONCRETE} />
          <Cyl r={BODY - 0.1} h={COLUMN_FOOT - 0.2} at={[0, 0.12, 0]} color={STEEL_DARK} />
          <Cyl r={BODY + 0.06} h={0.16} at={[0, COLUMN_FOOT - 0.1, 0]} color={accent} />
          {layers.map(({ y, h }, i) => (
            <group key={i}>
              <Cyl r={BODY - 0.07} h={h} at={[0, y, 0]} color={LAYERS[i].color} glow={poor ? 0 : 0.06} />
              {/* the plate between two layers */}
              {i > 0 && <Cyl r={BODY + 0.035} h={0.07} at={[0, y - 0.035, 0]} color={STEEL} />}
            </group>
          ))}
          <Cyl r={BODY + 0.06} h={0.16} at={[0, top - 0.02, 0]} color={STEEL} />
          <group position={[0, top + 0.14, 0]}>
            <Dome r={BODY} color={accent} />
          </group>
          <Cyl r={0.13} h={0.22} at={[0, top + 0.86, 0]} color={STEEL} low />
          {[0, 1, 2, 3].map((i) => {
            const a = (i * Math.PI) / 2;
            return <Box key={i} size={[0.06, glass, 0.06]} at={[Math.cos(a) * BODY, COLUMN_FOOT, Math.sin(a) * BODY]} color="#eef2f3" shadow={false} />;
          })}
        </Static>
        <mesh geometry={GEO.cyl} material={GLASS} position={[0, COLUMN_FOOT + glass / 2, 0]} scale={[BODY, glass, BODY]} />
      </group>
      <Many key={n} ref={bubbles} args={[GEO.blob, mat('#ffffff'), n]} frustumCulled={false} />
    </>
  );
}

/** The level-10 upgrade: a stair winding up the column with a lamp every few steps. */
function Stair({ top, accent }: { top: number; accent: string }) {
  const height = top - COLUMN_FOOT;
  const steps = Math.round(height * 6.5);
  const at = (k: number) => 0.9 + k * 0.215;
  const r = BODY + 0.17;
  return (
    <group position={[CX, 0, CZ]}>
      <Static>
        {Array.from({ length: steps }, (_, k) => {
          const a = at(k);
          const y = 0.3 + (k / steps) * (top - 0.25);
          return (
            <group key={k} position={[Math.cos(a) * r, y, Math.sin(a) * r]} rotation={[0, -a, 0]}>
              <Box size={[0.26, 0.04, 0.24]} color={STEEL_DARK} shadow={false} />
              <Box size={[0.03, 0.27, 0.03]} at={[0.12, 0.03, 0]} color={accent} shadow={false} />
              {k % 4 === 2 && <Ball r={0.075} at={[0.12, 0.34, 0]} color="#ffe08a" glow={1} shadow={false} />}
            </group>
          );
        })}
      </Static>
    </group>
  );
}

// ── the pipes and the tanks ──────────────────────────────────────────────────

/** How high the pipes run on their way to the tanks. */
const RUN_Y = 1.6;
const PIPE_R = 0.062;
const TANK_H = 1.1;
/** How many swellings run down each pipe at once. */
const PULSES = 7;

/** A pipe's way from its layer to the lid of its tank. */
function pipePath(i: number, top: number): Vec3[] {
  const { drops, tanks } = REFINERY;
  const { y, h } = columnLayers(top)[i];
  const from = y + h / 2;
  const [x, lane, to] = [drops.x[i], drops.lanes[i], tanks.x[i]];
  // the layers' pipes leave the column side by side, so each comes down past the ones below it
  const run = i === 0 ? Math.min(RUN_Y, from) : RUN_Y;
  return [
    [CX + BODY - 0.1, from, drops.z],
    [x, from, drops.z],
    [x, run, drops.z],
    [x, run, lane],
    [to, run, lane],
    [to, run, tanks.z],
    [to, TANK_H, tanks.z],
  ];
}

/** The point `s` along a path, and the axis the pipe runs along there. */
function along(path: Vec3[], s: number): { at: Vec3; axis: number } {
  let left = s;
  for (let k = 1; k < path.length; k++) {
    const [a, b] = [path[k - 1], path[k]];
    const long = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) + Math.abs(b[2] - a[2]);
    if (left <= long || k === path.length - 1) {
      const q = Math.min(1, left / Math.max(long, TINY));
      return { at: [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q], axis: b[0] !== a[0] ? 0 : b[1] !== a[1] ? 1 : 2 };
    }
    left -= long;
  }
  return { at: path[0], axis: 0 };
}
const pathLength = (path: Vec3[]) => path.slice(1).reduce((sum, b, k) => sum + Math.abs(b[0] - path[k][0]) + Math.abs(b[1] - path[k][1]) + Math.abs(b[2] - path[k][2]), 0);

/** One pipe for each layer, in its color; swellings run along them as the fuel goes through. */
function Pipes({ top, poor }: { top: number; poor: boolean }) {
  const motion = useMotion();
  const refs = useRef<(InstancedMesh | null)[]>([]);
  const paths = LAYERS.map((_, i) => pipePath(i, top));
  const n = poor ? 2 : PULSES;
  useFrame(() => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const long = pathLength(paths[i]);
      for (let k = 0; k < n; k++) {
        const s = ((motion.t * 0.75 + (k * long) / n + i * 0.3) % long + long) % long;
        const { at, axis } = along(paths[i], s);
        const fade = Math.min(1, s * 4, (long - s) * 4);
        dummy.position.set(...at);
        dummy.rotation.set(0, 0, 0);
        const r = 0.095 * fade;
        dummy.scale.set(Math.max(TINY, axis === 0 ? 0.16 * fade : r), Math.max(TINY, axis === 1 ? 0.16 * fade : r), Math.max(TINY, axis === 2 ? 0.16 * fade : r));
        dummy.updateMatrix();
        m.setMatrixAt(k, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      <Static>
        {paths.map((path, i) => (
          <group key={i}>
            {path.slice(1).map((b, k) => {
              const a = path[k];
              return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 0.01 ? <Rope key={k} from={a} to={b} r={PIPE_R} color={LAYERS[i].color} shadow /> : null;
            })}
            {path.slice(1, -1).map((p, k) => (
              <Ball key={k} r={PIPE_R * 1.15} at={p} color={LAYERS[i].color} shadow={false} />
            ))}
          </group>
        ))}
      </Static>
      {LAYERS.map(({ color }, i) => (
        <Many
          key={`${i}${n}`}
          ref={(el) => {
            refs.current[i] = el;
          }}
          args={[GEO.ball, mat(i ? color : '#4a4642', 0.12), n]}
          frustumCulled={false}
        />
      ))}
    </>
  );
}

/** The five tanks, each in the color of the layer it is filled from; gas is kept in a ball on legs. */
function FuelTanks({ rusty }: { rusty: boolean }) {
  const { x, z, r } = REFINERY.tanks;
  return (
    <Static>
      {LAYERS.map(({ color }, i) => (
        <group key={i} position={[x[i], 0, z]}>
          <Cyl r={r} h={0.08} color={CONCRETE} shadow={false} />
          {i < 4 ? (
            <>
              <Cyl r={r - 0.04} h={TANK_H - 0.16} at={[0, 0.08, 0]} color={color} />
              <Cyl r={r - 0.01} h={0.07} at={[0, 0.34, 0]} color={rusty ? RUST : WHITE} shadow={false} />
              <Cyl r={r - 0.01} h={0.07} at={[0, 0.68, 0]} color={rusty ? RUST : WHITE} shadow={false} />
              <Cyl r={r} h={0.1} at={[0, TANK_H - 0.1, 0]} color={rusty ? '#b7a08a' : WHITE} />
            </>
          ) : (
            <>
              {[0, 1, 2, 3].map((k) => {
                const a = Math.PI / 4 + (k * Math.PI) / 2;
                return <Rope key={k} from={[Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4]} to={[Math.cos(a) * 0.36, 0.66, Math.sin(a) * 0.36]} r={0.045} color={STEEL_DARK} shadow />;
              })}
              <Ball r={0.45} at={[0, TANK_H - 0.36, 0]} color={rusty ? '#c9b9a5' : color} />
              <Cyl r={0.462} h={0.07} at={[0, TANK_H - 0.4, 0]} color={rusty ? RUST : STEEL} shadow={false} />
            </>
          )}
          <Cyl r={0.1} h={0.08} at={[0, TANK_H - 0.01, 0]} color={DARK} low shadow={false} />
        </group>
      ))}
    </Static>
  );
}

const FLARE_H = 4.6;

/** A thin flare at the back burns off what is left over. Out when the refinery struggles. */
function Flare({ lit }: { lit: boolean }) {
  const motion = useMotion();
  const flame = useRef<Group>(null);
  const [x, z] = REFINERY.flare.at;
  useFrame(() => {
    if (!flame.current) return;
    const size = (0.55 + motion.intensity * 0.6) * (1 + wobble(Math.sin(motion.t * 9)) * 0.08);
    flame.current.scale.set(size, size * (1.1 + wobble(Math.sin(motion.t * 6.3)) * 0.1), size);
    flame.current.rotation.z = -0.18 + wobble(Math.sin(motion.t * 3)) * 0.08;
  });
  return (
    <group position={[x, 0, z]}>
      <Static>
        <Box size={[0.4, 0.16, 0.4]} color={CONCRETE} />
        <Cyl r={0.075} h={FLARE_H} at={[0, 0.1, 0]} color="#d8d0c0" />
        <Cyl r={0.12} h={0.16} at={[0, FLARE_H, 0]} color={DARK} />
      </Static>
      {lit && (
        <group ref={flame} position={[0, FLARE_H + 0.14, 0]}>
          <mesh geometry={FLAME} material={mat('#ff7a1f', 0.9)} scale={[0.17, 0.75, 0.17]} />
          <mesh geometry={FLAME} material={mat('#ffd23f', 1)} position={[0.06, 0, 0.06]} scale={[0.1, 0.45, 0.1]} />
        </group>
      )}
    </group>
  );
}

// ── the other buildings ──────────────────────────────────────────────────────

/** Where everything is watched from: a wall of dials behind a wide window, their needles following the work. */
function ControlRoom({ accent, health }: ArchetypeProps) {
  const motion = useMotion();
  const needles = useRef<(Group | null)[]>([]);
  const poor = HEALTH.indexOf(health) <= 0;
  const { at, w, d } = REFINERY.control;
  useFrame(() => {
    needles.current.forEach((g, i) => {
      if (g) g.rotation.z = 1.9 - (motion.halted ? 0 : (0.25 + motion.intensity * 0.6 + wobble(Math.sin(motion.t * (1.3 + i * 0.4) + i * 2)) * 0.1) * 3.8);
    });
  });
  const face = 0.72;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.08, d]} color={CONCRETE} shadow={false} />
        <Box size={[1.7, 1.2, 1.5]} at={[0, 0.08, -0.05]} color={WHITE} />
        <Box size={[1.74, 0.16, 1.54]} at={[0, 0.08, -0.05]} color={accent} shadow={false} />
        <Box size={[1.86, 0.12, 1.66]} at={[0, 1.28, -0.05]} color={accent} />
        <Box size={[0.5, 0.2, 0.4]} at={[-0.4, 1.4, -0.4]} color={STEEL} />
        {/* the window, and the desk of dials behind it */}
        <Box size={[1.46, 0.66, 0.05]} at={[0, 0.46, face - 0.03]} color={poor ? '#39434a' : '#26404e'} shadow={false} />
        {[-0.46, 0, 0.46].map((x, i) => (
          <group key={x} position={[x, 0.85, face]}>
            <Cyl r={0.19} h={0.04} rot={[Math.PI / 2, 0, 0]} color={poor ? '#8d9295' : '#ffffff'} glow={poor ? 0 : 0.25} center shadow={false} />
            <Cyl r={0.05} h={0.06} at={[0, -0.12, 0]} rot={[Math.PI / 2, 0, 0]} color={[DIESEL, JET, PETROL][i]} center low shadow={false} />
          </group>
        ))}
        <Box size={[1.4, 0.05, 0.08]} at={[0, 0.5, face]} color={SAFETY} shadow={false} />
        <Box size={[0.05, 0.75, 0.42]} at={[0.85, 0.08, 0.2]} color={accent} shadow={false} />
      </Static>
      {!poor &&
        [-0.46, 0, 0.46].map((x, i) => (
          <group
            key={x}
            position={[x, 0.85, face + 0.035]}
            ref={(el) => {
              needles.current[i] = el;
            }}
          >
            <Static moving single cast={false}>
              <Box size={[0.03, 0.16, 0.02]} color="#d8433a" shadow={false} />
            </Static>
          </group>
        ))}
    </group>
  );
}

/** Bigger tanks behind a low wall that would hold a spill: petrol and diesel, then bitumen, jet fuel and gas. The newest are drained first when health falls. */
function Stores({ index, health, slots }: ArchetypeProps & { index: number }) {
  const { at, w, d } = REFINERY.stores[index];
  const built = 1 + STORE_SLOT.filter((s) => isBuilt(slots, s)).length;
  const running = index + 1 < runningCount(HEALTH.indexOf(health), built);
  const r = index ? 0.72 : 0.88;
  const h = index ? 1.2 : 1.45;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#b9bab6" shadow={false} />
        {[-1, 1].map((s) => (
          <group key={s}>
            <Box size={[w, 0.2, 0.09]} at={[0, 0, s * (d / 2 - 0.045)]} color={CONCRETE} />
            <Box size={[0.09, 0.2, d]} at={[s * (w / 2 - 0.045), 0, 0]} color={CONCRETE} />
          </group>
        ))}
        {STORED[index].map((color, i) => {
          const x = storeX(index, i);
          const paint = running ? color : IDLE;
          return color === GAS ? (
            <group key={color} position={[x, 0, 0]}>
              {Array.from({ length: 6 }, (_, k) => {
                const a = (k * Math.PI) / 3 + 0.3;
                return <Rope key={k} from={[Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62]} to={[Math.cos(a) * 0.58, 0.95, Math.sin(a) * 0.58]} r={0.05} color={STEEL_DARK} shadow />;
              })}
              <Ball r={0.7} at={[0, 1.0, 0]} color={paint} />
              <Cyl r={0.715} h={0.09} at={[0, 0.96, 0]} color={running ? STEEL : '#8f8f8c'} shadow={false} />
              <Cyl r={0.12} h={0.12} at={[0, 1.66, 0]} color={DARK} low shadow={false} />
              <TankLabel ball text={nameOf(color)} r={0.72} at={[0, 1.0, 0]} ink={inkOn(color)} />
            </group>
          ) : (
            <group key={color} position={[x, 0, 0]}>
              <Cyl r={r} h={h} at={[0, 0.05, 0]} color={WHITE} />
              <Cyl r={r + 0.015} h={h * 0.5} at={[0, 0.05 + h * 0.2, 0]} color={paint} shadow={false} />
              <Cyl r={r + 0.03} h={0.08} at={[0, h, 0]} color={STEEL} />
              <mesh geometry={GEO.cone} material={mat(paint)} position={[0, h + 0.17, 0]} scale={[r, 0.2, r]} castShadow receiveShadow />
              <TankLabel text={nameOf(color)} r={r + 0.03} at={[0, 0.05 + h * 0.45, 0]} ink={inkOn(color)} />
              {/* a ladder up the side, clear of the name */}
              <group rotation={[0, Math.PI / 4 + 1.15, 0]}>
                {[-0.1, 0.1].map((o) => (
                  <Box key={o} size={[0.035, h, 0.035]} at={[o, 0.05, r + 0.05]} color={DARK} shadow={false} />
                ))}
                {Array.from({ length: 7 }, (_, k) => (
                  <Box key={k} size={[0.2, 0.03, 0.03]} at={[0, 0.2 + (k * h) / 7.6, r + 0.05]} color={DARK} shadow={false} />
                ))}
              </group>
            </group>
          );
        })}
      </Static>
    </group>
  );
}

const SPRAY = 22;
/** Where the hose is held, where the water lands (from the middle of the fire station's yard), and how high it goes over. */
const JET_FROM: Vec3 = [0.3, 0.62, 0.95];
const JET_TO: Vec3 = [1.22, 0.3, 0.95];

/** A bell from its flared lip up over its crown. */
const BELL = new LatheGeometry([[0.13, 0], [0.155, 0.012], [0.15, 0.035], [0.112, 0.08], [0.095, 0.15], [0.085, 0.205], [0.055, 0.245], [0, 0.26]].map(([x, y]) => new Vector2(x, y)), 16);

/** The middles of the station's doors, left to right. */
const FIRE_DOORS = [-0.92, 0, 0.92];

/** The hose, one smooth pipe: out of the pump on the engine's side, round on the ground and up through both pairs of hands. */
const FIRE_HOSE: Vec3[] = [
  [-0.64, 0.36, 0.12],
  [-0.48, 0.31, 0.17],
  [-0.33, 0.1, 0.36],
  [-0.2, 0.095, 0.75],
  [-0.2, 0.095, 1.15],
  [-0.46, 0.095, 1.4],
  [-0.82, 0.095, 1.34],
  [-0.95, 0.24, 1.14],
  [-0.74, 0.45, 1.04],
  [-0.4, 0.5, 1.03],
  [0.12, 0.53, 0.99],
];

/** The refinery's own fire crew: a red engine in its garage, and a drill with a burning tray and a hose. Shut when the refinery struggles. */
function FireStation({ health }: ArchetypeProps) {
  const motion = useMotion();
  const water = useRef<InstancedMesh>(null);
  const flames = useRef<InstancedMesh>(null);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = REFINERY.fire;
  useFrame(() => {
    const t = motion.t;
    const m = water.current;
    if (m) {
      for (let i = 0; i < SPRAY; i++) {
        const q = (t * 0.9 + i / SPRAY) % 1;
        const spread = q * 0.09;
        dummy.position.set(JET_FROM[0] + 0.28 + (JET_TO[0] - JET_FROM[0] - 0.28) * q + Math.sin(i * 5) * spread, JET_FROM[1] + (JET_TO[1] - JET_FROM[1]) * q + 2.1 * q * (1 - q), JET_FROM[2] + Math.cos(i * 7) * spread);
        dummy.rotation.set(0, i, 0);
        dummy.scale.setScalar(0.05 + q * 0.045);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    const f = flames.current;
    if (f) {
      for (let i = 0; i < 5; i++) {
        const lick = wobble(Math.sin(t * (6 + i) + i * 2)) * 0.1;
        dummy.position.set(JET_TO[0] + Math.cos(i * 1.26) * (i ? 0.17 : 0), 0.2, JET_TO[2] + Math.sin(i * 1.26) * (i ? 0.17 : 0));
        dummy.rotation.set(0, i, wobble(Math.sin(t * 4 + i)) * 0.15);
        dummy.scale.set(0.1, (i ? 0.38 : 0.55) + lick, 0.1);
        dummy.updateMatrix();
        f.setMatrixAt(i, dummy.matrix);
      }
      f.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#a9acae" shadow={false} />
        {/* the station, as wide as its yard: three doors, the left one open on the engine */}
        <Box size={[2.92, 1.15, 0.5]} at={[0, 0.05, -1.22]} color={BRICK} />
        <Box size={[2.92, 0.3, 0.75]} at={[0, 0.9, -0.62]} color={BRICK} />
        {[-1.38, -0.46, 0.46, 1.38].map((x) => (
          <Box key={x} size={[0.16, 0.86, 0.75]} at={[x, 0.05, -0.62]} color={BRICK} />
        ))}
        <Box size={[3.04, 0.1, 1.36]} at={[0, 1.2, -0.85]} color={WHITE} />
        {FIRE_DOORS.slice(on ? 1 : 0).map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <Box size={[0.76, 0.84, 0.05]} at={[0, 0.05, -0.28]} color={on ? '#d8372c' : '#8d5b55'} shadow={false} />
            {[0.24, 0.45, 0.66].map((y) => (
              <Box key={y} size={[0.7, 0.03, 0.06]} at={[0, y, -0.275]} color={on ? '#f0665a' : '#a5746d'} shadow={false} />
            ))}
          </group>
        ))}
        {/* the fire bell, hanging from an arm over the doors */}
        <Box size={[0.05, 0.05, 0.36]} at={[0, 1.13, -0.09]} color={DARK} shadow={false} />
        <Box size={[0.03, 0.06, 0.03]} at={[0, 1.08, 0.05]} color={DARK} shadow={false} />
        <mesh geometry={BELL} material={mat(SAFETY)} position={[0, 0.82, 0.05]} castShadow receiveShadow />
        <Ball r={0.042} at={[0, 0.805, 0.05]} color={DARK} shadow={false} />
        {on && (
          <group position={[FIRE_DOORS[0], 0.05, 0.1]} rotation={[0, -Math.PI / 2, 0]}>
            <FireEngine />
          </group>
        )}
        {/* the tray for the drill */}
        <Cyl r={0.36} h={0.16} at={[JET_TO[0], 0.05, JET_TO[2]]} color={STEEL_DARK} />
        <Cyl r={0.31} h={0.02} at={[JET_TO[0], 0.2, JET_TO[2]]} color={CRUDE} shadow={false} />
        {on && (
          <>
            <Cyl r={0.085} h={0.05} at={[-0.65, 0.36, 0.12]} rot={[0, 0, Math.PI / 2]} color={STEEL} center shadow={false} />
            <Bend path={FIRE_HOSE} r={0.045} color="#f0e2b8" />
            <Rope from={[0.08, 0.525, 0.99]} to={[JET_FROM[0] + 0.28, JET_FROM[1] + 0.1, JET_FROM[2]]} r={0.055} color="#c9402f" shadow />
          </>
        )}
      </Static>
      {on && (
        <>
          {[0.23, -0.51].map((x) => (
            <group key={x} position={[x, 0.05, 0.86]} rotation={[0, Math.PI / 2, 0]}>
              <Worker helmet="#d8372c" />
            </group>
          ))}
          <Many ref={water} args={[GEO.blob, mat('#a9dcf2'), SPRAY]} frustumCulled={false} />
          <Many ref={flames} args={[FLAME, mat('#ff8a2a', 0.85), 5]} frustumCulled={false} />
        </>
      )}
    </group>
  );
}

/** Nose along −x once turned out of its door: 1.3 long. Put it inside a `Static`. */
function FireEngine() {
  return (
    <group scale={0.82}>
      <Box size={[1.5, 0.12, 0.62]} at={[0, 0.16, 0]} color={DARK} />
      <Box size={[0.5, 0.56, 0.64]} at={[0.52, 0.26, 0]} color="#d8372c" rounded={0.05} />
      <Box size={[0.06, 0.24, 0.52]} at={[0.77, 0.5, 0]} color="#cfe9f7" shadow={false} />
      <Box size={[0.96, 0.42, 0.62]} at={[-0.24, 0.26, 0]} color="#d8372c" />
      <Box size={[1.46, 0.07, 0.66]} at={[0, 0.36, 0]} color={WHITE} shadow={false} />
      <Box size={[0.16, 0.08, 0.4]} at={[0.52, 0.82, 0]} color="#4aa3f0" glow={0.5} shadow={false} />
      {[-0.13, 0.13].map((z) => (
        <Box key={z} size={[1.05, 0.05, 0.04]} at={[-0.24, 0.76, z]} color={STEEL} />
      ))}
      {[-0.62, -0.42, -0.22, -0.02, 0.18].map((x) => (
        <Box key={x} size={[0.04, 0.04, 0.26]} at={[x, 0.76, 0]} color={STEEL} shadow={false} />
      ))}
      {[-0.46, 0.5].map((x) => (
        <Cyl key={x} r={0.17} h={0.7} at={[x, 0.17, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
      ))}
    </group>
  );
}

/** Reeds round the pond, [x, z, how tall]. */
const REEDS: [number, number, number][] = [
  [-1.42, -0.5, 0.75],
  [-1.3, -0.82, 0.9],
  [-1.05, -1.1, 0.7],
  [-0.72, -1.24, 0.85],
  [1.32, -0.72, 0.8],
  [1.1, -1.02, 0.65],
  [-1.4, 0.45, 0.55],
];

/** Grass and a rim of stones. */
function PondBank() {
  return (
    <>
      <Box size={[REFINERY.pond.w, 0.05, REFINERY.pond.d]} color="#8fc25a" shadow={false} />
      {Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2;
        return <Blob key={i} size={[0.17 + (i % 3) * 0.03, 0.1, 0.15]} at={[Math.cos(a) * 1.38, 0.08, Math.sin(a) * 1.18]} rot={[0, i, 0]} color={i % 2 ? '#c9c5b8' : '#b3b0a6'} shadow={false} />;
      })}
    </>
  );
}

/** A duck's body in one piece, breast to tail, the tail drawn up to a point: [how far along, half its width, half its height, how high its middle is]. */
const DUCK_SHAPE: [number, number, number, number][] = [
  [-0.37, 0.003, 0.003, 0.235],
  [-0.31, 0.045, 0.02, 0.195],
  [-0.22, 0.095, 0.055, 0.14],
  [-0.11, 0.138, 0.092, 0.1],
  [0.01, 0.152, 0.115, 0.085],
  [0.12, 0.135, 0.118, 0.092],
  [0.2, 0.088, 0.09, 0.108],
  [0.245, 0.002, 0.002, 0.12],
];
const DUCK_BODY = (() => {
  const g = new LatheGeometry(DUCK_SHAPE.map((_, i) => new Vector2(1, i)), 10);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, w, h, y] = DUCK_SHAPE[Math.round(at.getY(i))];
    at.setXYZ(i, x, y - at.getX(i) * h, at.getZ(i) * w);
  }
  g.computeVertexNormals();
  return g;
})();

/** A duck, beak along +x, sitting on the water at the origin. Put it inside a `Static`. */
function Duck({ color, size = 1 }: { color: string; size?: number }) {
  return (
    <group scale={size}>
      <mesh geometry={DUCK_BODY} material={mat(color)} castShadow receiveShadow />
      <Ball r={0.1} at={[0.18, 0.27, 0]} color={color === '#ffffff' ? color : '#2f7f55'} />
      <Box size={[0.12, 0.035, 0.08]} at={[0.31, 0.24, 0]} color="#f2a02a" shadow={false} />
      <Ball r={0.018} at={[0.24, 0.3, 0.07]} color="#22242a" shadow={false} />
      <Ball r={0.018} at={[0.24, 0.3, -0.07]} color="#22242a" shadow={false} />
    </group>
  );
}

/** One petal, standing on its foot: widest a third of the way up, then to a point. */
const PETAL = new LatheGeometry([[0.1, 0], [0.5, 0.35], [0.4, 0.65], [0, 1]].map(([x, y]) => new Vector2(x, y)), 6);

/** A water lily open on its leaf: a ring of petals lying wide, a ring standing up inside it, and a yellow heart. */
function WaterLily({ at }: { at: Vec3 }) {
  const ring = (n: number, lean: number, long: number, wide: number, color: string, turn = 0) =>
    Array.from({ length: n }, (_, i) => (
      <group key={`${n}${i}`} rotation={[0, turn + (i / n) * Math.PI * 2, 0]}>
        <mesh geometry={PETAL} material={mat(color)} position={[0.012, 0, 0]} rotation={[0, 0, -lean]} scale={[0.022, long, wide]} />
      </group>
    ));
  return (
    <group position={at}>
      {ring(8, 1.15, 0.14, 0.08, '#f390b6')}
      {ring(6, 0.6, 0.12, 0.07, '#fbc3d8', 0.3)}
      <Ball r={0.03} at={[0, 0.045, 0]} color="#ffd23f" shadow={false} />
    </group>
  );
}

/** The refinery cleans the water it has used and lets it into a pond with ducks, so anyone can see it is clean. Dried up when it struggles. */
function Pond({ health }: ArchetypeProps) {
  const motion = useMotion();
  const ducks = useRef<Group>(null);
  const drops = useRef<InstancedMesh>(null);
  const dry = HEALTH.indexOf(health) <= 0;
  const { at } = REFINERY.pond;
  useFrame(() => {
    if (ducks.current) {
      // a mother and three ducklings, one behind the other round the pond, a sliver of water between each
      let a = motion.t * 0.22;
      ducks.current.children.forEach((g, i) => {
        if (i) {
          const gap = i === 1 ? 0.61 : 0.45;
          const mid = a - gap / 1.48;
          a -= gap / Math.hypot(Math.sin(mid) * 0.82, Math.cos(mid) * 0.66);
        }
        g.position.set(Math.cos(a) * 0.82, 0.1 + wobble(Math.sin(motion.t * 2.4 + i * 1.4)) * 0.012, Math.sin(a) * 0.66);
        g.rotation.y = -Math.atan2(Math.cos(a) * 0.66, -Math.sin(a) * 0.82);
      });
    }
    const m = drops.current;
    if (!m) return;
    for (let i = 0; i < 9; i++) {
      const q = (motion.t * 0.8 + i / 9) % 1;
      dummy.position.set(0.1 + Math.sin(i * 4) * 0.04, 0.62 - q * q * 0.5, -0.72 + q * 0.28);
      dummy.rotation.set(0, i, 0);
      dummy.scale.set(0.06, 0.09, 0.06);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <PondBank />
        <mesh geometry={GEO.cyl} material={mat(dry ? '#a58a60' : WATER)} position={[0, 0.06, 0]} scale={[1.34, 0.06, 1.14]} receiveShadow />
        {!dry && <mesh geometry={GEO.cyl} material={mat('#7fcdea')} position={[-0.1, 0.08, 0.1]} scale={[0.8, 0.04, 0.6]} />}
        {dry && [[-0.5, 0.1, 0.4], [0.3, -0.2, 1.2], [0.1, 0.5, 2.3]].map(([x, z, r]) => <Box key={x} size={[0.8, 0.012, 0.04]} at={[x, 0.09, z]} rot={[0, r, 0]} color="#7f683f" shadow={false} />)}
        {/* the pipe the clean water comes out of */}
        <Rope from={[0.1, 0.66, -1.55]} to={[0.1, 0.66, -0.76]} r={0.12} color={STEEL} shadow />
        <Cyl r={0.15} h={0.08} at={[0.1, 0.66, -0.76]} rot={[Math.PI / 2, 0, 0]} color={STEEL_DARK} center />
        <Box size={[0.14, 0.6, 0.14]} at={[0.1, 0.03, -1.3]} color={STEEL_DARK} />
        {REEDS.map(([x, z, h], i) => (
          <group key={i} position={[x, 0.04, z]}>
            {[-0.09, 0, 0.09].map((o, k) => (
              <group key={o}>
                <Rope from={[o, 0, 0]} to={[o * 2, h * (0.8 + k * 0.12), o]} r={0.018} color={dry ? '#c2ad6a' : '#5f9a3c'} />
                {k !== 1 && <Rope from={[o * 1.7, h * 0.72, o * 0.8]} to={[o * 2, h * 0.98, o]} r={0.042} color={dry ? '#a3875a' : '#8a5a34'} />}
              </group>
            ))}
          </group>
        ))}
        {!dry && (
          <>
            {[[-0.72, 0.72], [0.2, 0.92], [0.98, 0.3]].map(([x, z], i) => (
              <group key={x}>
                <Cyl r={0.16} h={0.02} at={[x, 0.1, z]} color="#4f9a48" low shadow={false} />
                {i !== 1 && <WaterLily at={[x, 0.12, z]} />}
              </group>
            ))}
          </>
        )}
      </Static>
      {!dry && (
        <>
          <group ref={ducks}>
            {[1, 0.55, 0.55, 0.55].map((size, i) => (
              <group key={i}>
                <Static moving single cast={false}>
                  <Duck color={i ? '#ffd84a' : '#ffffff'} size={size} />
                </Static>
              </group>
            ))}
          </group>
          <Many ref={drops} args={[GEO.blob, mat('#d9f2fb'), 9]} frustumCulled={false} />
        </>
      )}
    </group>
  );
}

/** A pallet to each fuel, in the layers' order: four of drums, and gas in cylinders. */
const PALLETS = [-2.3, -1.15, 0, 1.15, 2.3];

function DrumBase() {
  const { w, d } = REFINERY.drums;
  return (
    <>
      <Box size={[w, 0.05, d]} color="#b9bab6" shadow={false} />
      {PALLETS.map((x) => (
        <Box key={x} size={[1.0, 0.08, 1.0]} at={[x, 0.05, 0]} color="#a37444" shadow={false} />
      ))}
    </>
  );
}

const DRUM_H = 0.52;
const drumPart = (points: [number, number][]) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), 16);
/** A steel drum: up its side over the two ribs it rolls on, over the edge and a little way down inside. */
const DRUM_SHELL = drumPart([[0.19, 0], [0.19, 0.145], [0.208, 0.16], [0.208, 0.18], [0.19, 0.195], [0.19, 0.325], [0.208, 0.34], [0.208, 0.36], [0.19, 0.375], [0.19, DRUM_H], [0.172, DRUM_H], [0.172, DRUM_H - 0.09]]);
const DRUM_BAND = drumPart([[0.193, 0.2], [0.193, 0.32]]);
const DRUM_RIM = drumPart([[0.2, DRUM_H - 0.015], [0.2, DRUM_H + 0.01], [0.168, DRUM_H + 0.01]]);
const DRUM_FOOT = drumPart([[0.2, 0], [0.2, 0.025], [0.19, 0.025]]);

/** A drum of oil: closed with a lid and its cap, or open and full of `oil`. */
function Drum({ at, color, oil }: { at: Vec3; color: string; oil?: string }) {
  return (
    <group position={at}>
      <mesh geometry={DRUM_SHELL} material={mat(color)} castShadow receiveShadow />
      <mesh geometry={DRUM_BAND} material={mat(WHITE)} receiveShadow />
      <mesh geometry={DRUM_RIM} material={mat(DARK)} receiveShadow />
      <mesh geometry={DRUM_FOOT} material={mat(DARK)} receiveShadow />
      {oil ? (
        <Cyl r={0.175} h={0.02} at={[0, DRUM_H - 0.08, 0]} color={oil} shadow={false} />
      ) : (
        <>
          <Cyl r={0.175} h={0.02} at={[0, DRUM_H - 0.035, 0]} color={color} shadow={false} />
          <Cyl r={0.038} h={0.03} at={[0.06, DRUM_H - 0.015, 0.08]} color={STEEL} low shadow={false} />
        </>
      )}
    </group>
  );
}

/** A gas cylinder: a foot ring, a body with round shoulders, a band, and a collar that guards the valve. */
const BOTTLE = drumPart([[0.1, 0], [0.1, 0.035], [0.135, 0.075], [0.142, 0.12], [0.142, 0.33], [0.125, 0.385], [0.075, 0.425], [0, 0.435]]);
const BOTTLE_BAND = drumPart([[0.145, 0.17], [0.145, 0.27]]);
const BOTTLE_COLLAR = drumPart([[0.08, 0.41], [0.08, 0.5], [0.064, 0.5], [0.064, 0.42]]);

function GasBottle({ at }: { at: Vec3 }) {
  return (
    <group position={at}>
      <mesh geometry={BOTTLE} material={mat('#ffffff')} castShadow receiveShadow />
      <mesh geometry={BOTTLE_BAND} material={mat(HOT)} receiveShadow />
      <mesh geometry={BOTTLE_COLLAR} material={mat(DARK)} receiveShadow />
      <Cyl r={0.026} h={0.06} at={[0, 0.42, 0]} color={SAFETY} low shadow={false} />
    </group>
  );
}

/** Drums waiting next to the tankers, a pallet to each liquid fuel, and a pallet of gas cylinders. Under sheets when no one buys them. */
function Drums({ health, seed }: ArchetypeProps) {
  const unsold = HEALTH.indexOf(health) <= 0;
  const { at } = REFINERY.drums;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <DrumBase />
        {PALLETS.map((x, p) => (
          <group key={x} position={[x, 0.13, 0]}>
            {unsold ? (
              <Box size={[0.96, 0.58, 0.96]} color="#b5b0a2" rounded={0.08} />
            ) : LAYERS[p].color === GAS ? (
              [-0.31, 0, 0.31].flatMap((dx) => [-0.31, 0, 0.31].map((dz) => <GasBottle key={`${dx}${dz}`} at={[dx, 0, dz]} />))
            ) : (
              <>
                {[-0.235, 0.235].flatMap((dx) => [-0.235, 0.235].map((dz) => <Drum key={`${dx}${dz}`} at={[dx, 0, dz]} color={LAYERS[p].color} />))}
                {(p + seed) % 3 !== 0 && <Drum at={[-0.1, DRUM_H + 0.01, -0.1]} color={LAYERS[p].color} />}
              </>
            )}
          </group>
        ))}
      </Static>
    </group>
  );
}

// ── what each refinery is known for ──────────────────────────────────────────

function KnownFor({ kind, accent }: { kind: Refinery; accent: string }) {
  const { at } = REFINERY.extra;
  return (
    <group position={[at[0], 0, at[1]]}>
      {kind === 'bitumen' && <RoadWork accent={accent} />}
      {kind === 'crude' && <Mooring accent={accent} />}
      {kind === 'jet' && <Refuelling accent={accent} />}
      {kind === 'oils' && <OilFilling accent={accent} />}
    </group>
  );
}

const ROAD = { z: 0.42, w: 1.35, from: -2.25, to: 2.25 };

/** Bitumen for roads: a roller goes over fresh asphalt, still steaming, next to the pot the bitumen is melted in. */
function RoadWork({ accent }: { accent: string }) {
  const motion = useMotion();
  const roller = useRef<Group>(null);
  const drum = useRef<Group>(null);
  const fire = useRef<Group>(null);
  const steam = useRef<InstancedMesh>(null);
  useFrame(() => {
    const p = (1 - Math.cos(motion.t * 0.5)) / 2;
    // it turns back well short of the cones at the road's end
    const x = -0.6 + p * 1.35;
    if (roller.current) roller.current.position.x = x;
    if (drum.current) drum.current.rotation.z = -x / 0.27;
    if (fire.current) fire.current.scale.y = 1 + wobble(Math.sin(motion.t * 9) * 0.1 + Math.sin(motion.t * 14.3) * 0.06);
    const m = steam.current;
    if (!m) return;
    for (let i = 0; i < 9; i++) {
      const q = (motion.t * 0.22 + i * 0.618) % 1;
      dummy.position.set(-0.3 + ((i * 0.382) % 1) * 2.3 + q * 0.15, 0.1 + q * 0.7, ROAD.z - 0.5 + ((i * 0.73) % 1));
      dummy.rotation.set(i, q * 2, 0);
      dummy.scale.setScalar(Math.max(TINY, 0.1 * Math.sin(Math.PI * q)));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        {/* gravel, the finished road with its lines, and the fresh black stretch, a step lower where the road ends */}
        <Box size={[4.55, 0.05, ROAD.w + 0.3]} at={[0, 0, ROAD.z]} color="#c4b48f" shadow={false} />
        <Box size={[1.95, 0.05, ROAD.w]} at={[-1.28, 0.05, ROAD.z]} color="#5c5e63" shadow={false} />
        <Box size={[2.2, 0.05, ROAD.w]} at={[0.79, 0.05, ROAD.z]} color="#2e2d2f" shadow={false} />
        {[-2.0, -1.4, -0.8].map((x) => (
          <Box key={x} size={[0.34, 0.012, 0.08]} at={[x, 0.1, ROAD.z]} color="#ffffff" shadow={false} />
        ))}
        {[-1, 1].map((s) => (
          <Box key={s} size={[1.95, 0.012, 0.05]} at={[-1.28, 0.1, ROAD.z + s * (ROAD.w / 2 - 0.08)]} color="#f2c94c" shadow={false} />
        ))}
        <TrafficCone at={[2.08, 0.05, ROAD.z - 0.5]} turn={0.2} />
        <TrafficCone at={[2.1, 0.05, ROAD.z + 0.5]} turn={-0.12} />
        {/* the melting pot on wheels: a tank over a fire box */}
        <group position={[-1.35, 0, -0.85]}>
          <Cyl r={0.3} h={1.15} at={[0, 0.62, 0]} rot={[0, 0, Math.PI / 2]} color={CRUDE} center />
          {[-0.4, 0.4].map((x) => (
            <Cyl key={x} r={0.315} h={0.08} at={[x, 0.62, 0]} rot={[0, 0, Math.PI / 2]} color={accent} center shadow={false} />
          ))}
          <Box size={[1.2, 0.3, 0.5]} at={[0, 0.1, 0]} color={STEEL_DARK} />
          {/* the mouth of the fire box, in a steel frame */}
          <Box size={[0.58, 0.27, 0.02]} at={[0, 0.115, 0.25]} color={STEEL} shadow={false} />
          <Box size={[0.5, 0.2, 0.02]} at={[0, 0.15, 0.257]} color="#1d1a19" shadow={false} />
          <Cyl r={0.06} h={0.42} at={[-0.35, 0.86, 0]} color={DARK} low />
          {[-0.46, 0.46].flatMap((x) => [-0.27, 0.27].map((z) => <Cyl key={`${x}${z}`} r={0.14} h={0.08} at={[x, 0.14, z]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />))}
        </group>
        {/* drums of bitumen, black to the brim, clear of the road's gravel edge */}
        {[[0.0, -1.03], [0.46, -1.03], [0.92, -1.03], [0.23, -0.66], [0.69, -0.66]].map(([x, z]) => (
          <Drum key={`${x}${z}`} at={[x, 0, z]} color={accent} oil={CRUDE} />
        ))}
        <Drum at={[0.46, DRUM_H + 0.01, -0.88]} color={accent} oil={CRUDE} />
      </Static>
      <group ref={fire} position={[-1.35, 0.155, -0.575]}>
        <Static moving single cast={false}>
          {[[-0.17, 0.13], [-0.055, 0.18], [0.06, 0.15], [0.17, 0.17]].map(([x, h]) => (
            <group key={x} position={[x, 0, 0]}>
              <mesh geometry={FLAME} material={mat('#ff8a2a', 0.6)} scale={[0.062, h, 0.03]} />
              <mesh geometry={FLAME} material={mat('#ffe27a', 0.8)} position={[0, 0, 0.018]} scale={[0.036, h * 0.6, 0.02]} />
            </group>
          ))}
        </Static>
      </group>
      <group position={[1.75, 0, -0.75]} rotation={[0, 0.2, 0]}>
        <Worker />
      </group>
      <group ref={roller} position={[0, 0.1, ROAD.z]}>
        <Static moving single>
          <Box size={[0.95, 0.2, 0.42]} at={[-0.12, 0.3, 0]} color={SAFETY} />
          <Box size={[0.42, 0.2, 0.5]} at={[-0.38, 0.5, 0]} color={SAFETY} />
          {/* the driver under a roof on four posts */}
          <Cyl r={0.12} h={0.28} at={[-0.02, 0.5, 0]} color="#ff7a1a" low />
          <Ball r={0.1} at={[-0.02, 0.86, 0]} color="#c98d62" shadow={false} />
          {[-0.25, 0.24].flatMap((x) => [-0.2, 0.2].map((z) => <Box key={`${x}${z}`} size={[0.03, 0.62, 0.03]} at={[x, 0.48, z]} color={DARK} shadow={false} />))}
          <Box size={[0.68, 0.06, 0.6]} at={[0, 1.08, 0]} color={accent} />
          {[-0.31, 0.31].map((z) => (
            <Box key={z} size={[0.62, 0.07, 0.05]} at={[0.38, 0.28, z]} color={DARK} shadow={false} />
          ))}
          {[-0.28, 0.28].map((z) => (
            <Cyl key={z} r={0.24} h={0.16} at={[-0.4, 0.24, z]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" center />
          ))}
        </Static>
        <group ref={drum} position={[0.55, 0.27, 0]}>
          <Static moving single>
            <Cyl r={0.27} h={0.56} rot={[Math.PI / 2, 0, 0]} color={STEEL} center />
            {[0, 1, 2].map((i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI) / 1.5]}>
                <Box size={[0.05, 0.16, 0.575]} at={[0, 0.08, 0]} color={STEEL_DARK} shadow={false} />
              </group>
            ))}
          </Static>
        </group>
      </group>
      <Many ref={steam} args={[GEO.blob, mat('#f3f1ee'), 9]} frustumCulled={false} />
    </>
  );
}

const BUOY: Vec3 = [-1.35, 0.1, 0.45];

/** Where ships unload: crude oil runs from a tanker through a floating hose to a buoy out at sea, and from there to the tank on shore. */
function Mooring({ accent }: { accent: string }) {
  const motion = useMotion();
  const ship = useRef<Group>(null);
  const buoy = useRef<Group>(null);
  const hose = useRef<InstancedMesh>(null);
  const waves = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    if (ship.current) {
      ship.current.position.y = 0.1 + wobble(Math.sin(t * 1.1)) * 0.03;
      ship.current.rotation.x = wobble(Math.sin(t * 0.8)) * 0.03;
    }
    if (buoy.current) {
      buoy.current.position.y = BUOY[1] + wobble(Math.sin(t * 1.6 + 1)) * 0.04;
      buoy.current.rotation.set(wobble(Math.sin(t * 1.3)) * 0.07, 0, wobble(Math.cos(t * 1.1)) * 0.07);
    }
    const m = hose.current;
    if (m) {
      for (let i = 0; i < 13; i++) {
        const q = i / 12;
        dummy.position.set(-1.05 + q * 1.0, 0.13 + wobble(Math.sin(t * 1.8 + i * 0.7)) * 0.018, 0.55 + Math.sin(q * Math.PI) * 0.34 - q * 0.42);
        dummy.rotation.set(0, 0, 0);
        // the oil going through swells it a little, from the ship toward the buoy
        const full = 0.066 + Math.max(0, wobble(Math.sin(t * 3 + i * 0.9))) * 0.02;
        dummy.scale.set(full, full, full);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    const w = waves.current;
    if (w) {
      for (let i = 0; i < 9; i++) {
        const q = (t * 0.1 + i * 0.29) % 1;
        dummy.position.set(-2.0 + q * 4.0, 0.105, -0.95 + ((i * 0.618) % 1) * 2.0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(Math.max(TINY, 0.34 * Math.sin(Math.PI * q)), 0.02, 0.045);
        dummy.updateMatrix();
        w.setMatrixAt(i, dummy.matrix);
      }
      w.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <Static>
        <Box size={[4.6, 0.07, 2.5]} color="#e3d2a0" shadow={false} />
        <Box size={[4.35, 0.05, 2.28]} at={[0, 0.05, 0]} color="#2f8fc0" shadow={false} />
        <Box size={[4.0, 0.012, 1.95]} at={[0, 0.095, 0]} color="#3f9fd0" shadow={false} />
        {/* the pipe that brings it ashore, to the black tank */}
        <Bend path={[[BUOY[0], 0.12, BUOY[2]], [-1.35, 0.12, -1.1], [-1.35, 0.5, -1.2], [-1.35, 0.5, -2.1]]} corner={0.14} r={0.06} color={CRUDE} shadow />
      </Static>
      <group ref={buoy} position={BUOY}>
        <Static moving single>
          <Cyl r={0.34} h={0.2} at={[0, -0.04, 0]} color="#d8372c" />
          <Cyl r={0.27} h={0.12} at={[0, 0.16, 0]} color={SAFETY} />
          <Cyl r={0.36} h={0.05} at={[0, 0.05, 0]} color={WHITE} shadow={false} />
          <Cyl r={0.045} h={0.46} at={[0, 0.26, 0]} color={DARK} low />
          <Ball r={0.085} at={[0, 0.78, 0]} color="#ffe08a" glow={0.9} shadow={false} />
        </Static>
      </group>
      <group ref={ship} position={[0.95, 0.1, -0.1]} rotation={[0, 0, 0]}>
        <Static moving single>
          {/* the bow points at the buoy (−x) */}
          <Box size={[1.7, 0.16, 0.74]} at={[0.15, -0.02, 0]} color="#b8382e" />
          <Box size={[1.72, 0.24, 0.76]} at={[0.15, 0.14, 0]} color="#33424c" />
          <group position={[-0.7, 0, 0]} rotation={[0, Math.PI / 4, 0]}>
            <Box size={[0.54, 0.24, 0.54]} at={[0, 0.14, 0]} color="#33424c" />
            <Box size={[0.5, 0.16, 0.5]} at={[0, -0.02, 0]} color="#b8382e" />
          </group>
          <Box size={[1.55, 0.03, 0.62]} at={[0.12, 0.38, 0]} color="#c46a4a" shadow={false} />
          {/* the deck: pipes along the middle, and hatches */}
          <Box size={[1.05, 0.06, 0.07]} at={[-0.1, 0.41, 0]} color={SAFETY} shadow={false} />
          {[-0.45, -0.1, 0.25].flatMap((x) => [-0.19, 0.19].map((z) => <Cyl key={`${x}${z}`} r={0.08} h={0.05} at={[x, 0.41, z]} color={STEEL} low shadow={false} />))}
          <Box size={[0.36, 0.42, 0.62]} at={[0.72, 0.38, 0]} color={WHITE} />
          <Box size={[0.4, 0.13, 0.76]} at={[0.68, 0.8, 0]} color={WHITE} />
          <Box size={[0.03, 0.08, 0.66]} at={[0.485, 0.82, 0]} color="#2f5a74" shadow={false} />
          <Box size={[0.24, 0.08, 0.03]} at={[0.7, 0.5, 0.32]} color="#2f5a74" shadow={false} />
          <Box size={[0.24, 0.08, 0.03]} at={[0.7, 0.66, 0.32]} color="#2f5a74" shadow={false} />
          <Cyl r={0.11} h={0.32} at={[0.8, 0.92, 0]} color={accent} low />
          <Cyl r={0.12} h={0.08} at={[0.8, 1.2, 0]} color={DARK} low shadow={false} />
        </Static>
      </group>
      <Many ref={hose} args={[GEO.ball, mat('#f0802a'), 13]} frustumCulled={false} />
      <Many ref={waves} args={[GEO.box, mat('#cfeaf6'), 9]} frustumCulled={false} />
    </>
  );
}

/** The jet fuel hose, round behind the plane's engine and up to its wing, and the way the fuel runs along it. */
const JET_HOSE: Vec3[] = [
  [0.9, 0.34, 0.95],
  [0.6, 0.1, 0.97],
  [-0.08, 0.1, 0.9],
  [-0.2, 0.385, 0.72],
];
const JET_WAY = bendPoints(JET_HOSE);

/** Jet fuel: a plane fills up from an airport fuel truck, a hose up to its wing. */
function Refuelling({ accent }: { accent: string }) {
  const motion = useMotion();
  const fans = useRef<(Group | null)[]>([]);
  const pulses = useRef<InstancedMesh>(null);
  useFrame(() => {
    fans.current.forEach((g) => {
      if (g) g.rotation.x = motion.t * 3;
    });
    const m = pulses.current;
    if (!m) return;
    for (let i = 0; i < 5; i++) {
      const q = ((motion.t * 0.35 + i / 5) % 1) * (JET_WAY.length - 1);
      const k = Math.min(JET_WAY.length - 2, Math.floor(q));
      const f = q - k;
      dummy.position.lerpVectors(JET_WAY[k], JET_WAY[k + 1], f);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.062);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        <Box size={[4.6, 0.05, 2.5]} color="#9a9da1" shadow={false} />
        {/* the painted line it rolls in along */}
        <Box size={[4.3, 0.012, 0.07]} at={[0, 0.05, -0.1]} color={SAFETY} shadow={false} />
        {/* the plane, drawn nose along −x and turned to face the tanks */}
        <group position={[0.15, 0, -0.1]} rotation={[0, Math.PI, 0]}>
          <Airliner accent={accent} />
        </group>
        {/* the fuel truck, with the same blue as the jet fuel tank */}
        <group position={[1.5, 0.05, 0.95]}>
          <Box size={[1.25, 0.1, 0.46]} at={[0, 0.16, 0]} color={DARK} />
          <Box size={[0.32, 0.42, 0.46]} at={[0.46, 0.24, 0]} color={accent} rounded={0.04} />
          <Box size={[0.04, 0.16, 0.36]} at={[0.625, 0.45, 0]} color="#cfe9f7" shadow={false} />
          <Cyl r={0.23} h={0.86} at={[-0.17, 0.48, 0]} rot={[0, 0, Math.PI / 2]} color={JET} center />
          {[-0.45, 0.1].map((x) => (
            <Cyl key={x} r={0.24} h={0.07} at={[x, 0.48, 0]} rot={[0, 0, Math.PI / 2]} color={WHITE} center shadow={false} />
          ))}
          {[-0.4, 0.42].map((x) => (
            <Cyl key={x} r={0.12} h={0.5} at={[x, 0.12, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
          ))}
        </group>
        <Bend path={JET_HOSE} r={0.04} color="#33383d" />
      </Static>
      {[-1, 1].map((s, i) => (
        <group
          key={s}
          position={[0.15 - (ENGINE_X - 0.22), BODY_Y - 0.33, -0.1 + s * 0.6]}
          ref={(el) => {
            fans.current[i] = el;
          }}
        >
          <Static moving single cast={false}>
            {[0, 1, 2].map((k) => (
              <group key={k} rotation={[(k * Math.PI) / 3, 0, 0]}>
                <Box size={[0.015, 0.19, 0.035]} at={[0, -0.095, 0]} color={WHITE} shadow={false} />
              </group>
            ))}
          </Static>
        </group>
      ))}
      <Many ref={pulses} args={[GEO.ball, mat(JET, 0.1), 5]} frustumCulled={false} />
    </>
  );
}

const SEATS = 6;
const TABLE = { at: [0.75, 0.25] as [number, number], r: 0.72 };
const GOLD = '#e2a21f';

/** Engine oil: a giant oil can pours into drums that come round on a turning table, one at a time. */
function OilFilling({ accent }: { accent: string }) {
  const motion = useMotion();
  const table = useRef<Group>(null);
  const stream = useRef<Group>(null);
  useFrame(() => {
    // the table stops under the spout, waits while a drum fills, then moves on by one place
    const p = motion.t * 0.22;
    const turn = Math.floor(p);
    const q = p - turn;
    const move = Math.min(1, Math.max(0, (q - 0.68) / 0.32));
    if (table.current) table.current.rotation.y = -((turn + move * move * (3 - 2 * move)) * Math.PI * 2) / SEATS;
    if (stream.current) {
      const on = Math.max(TINY, Math.min(1, q * 9, (0.68 - q) * 9));
      stream.current.scale.set(on, 1, on);
      stream.current.visible = q < 0.68;
    }
  });
  const [tx, tz] = TABLE.at;
  // the drum under the spout is the one on the left of the table
  const spout: Vec3 = [tx - TABLE.r, 1.42, tz];
  return (
    <>
      <Static>
        <Box size={[4.6, 0.05, 2.5]} color="#b9bab6" shadow={false} />
        {/* the can: a round body with a cone on top, a handle and a long bent spout */}
        <group position={[-1.3, 0.05, 0.05]}>
          <Cyl r={0.78} h={0.95} color={accent} />
          <Cyl r={0.8} h={0.34} at={[0, 0.3, 0]} color={WHITE} shadow={false} />
          <Cyl r={0.82} h={0.07} color={STEEL_DARK} shadow={false} />
          <Cyl r={0.82} h={0.07} at={[0, 0.92, 0]} color={STEEL} />
          <Cone r={0.76} h={0.62} at={[0, 0.98, 0]} color={accent} />
          <Cyl r={0.17} h={0.14} at={[0, 1.38, 0]} color={STEEL} low />
          {/* a golden drop on the label, toward the camera */}
          <group rotation={[0, Math.PI / 4, 0]}>
            <mesh geometry={OILS_MARK} material={mat(GOLD)} position={[0, 0.33, 0]} />
          </group>
          {/* the handle, at the back */}
          <Bend path={[[-0.74, 0.9, 0], [-0.98, 0.62, 0], [-0.76, 0.24, 0]]} r={0.06} color={STEEL_DARK} shadow />
        </group>
        <Bend path={[[-1.3, 1.5, 0.05], [-0.55, 1.78, 0.17], [spout[0], 1.64, spout[2]], spout]} corner={0.2} r={0.066} color={STEEL} shadow />
        {/* the table's foot, and full drums waiting */}
        <Cyl r={0.35} h={0.24} at={[tx, 0.05, tz]} color={STEEL_DARK} />
        {[[-0.35, -0.95], [0.1, -0.95], [0.55, -0.95], [1.0, -0.95], [1.45, -0.95]].map(([x, z]) => (
          <Drum key={x} at={[x, 0.05, z]} color={accent} />
        ))}
        {[-0.12, 0.78, 1.22].map((x) => (
          <Drum key={x} at={[x, DRUM_H + 0.06, -0.95]} color={accent} />
        ))}
      </Static>
      <group ref={table} position={[tx, 0.29, tz]}>
        <Static moving single>
          <Cyl r={TABLE.r + 0.27} h={0.07} color={STEEL} />
          {Array.from({ length: SEATS }, (_, i) => {
            const a = Math.PI + (i * Math.PI * 2) / SEATS;
            return <Drum key={i} at={[Math.cos(a) * TABLE.r, 0.07, Math.sin(a) * TABLE.r]} color={accent} oil={GOLD} />;
          })}
        </Static>
      </group>
      <group ref={stream} position={[spout[0], 0.81, spout[2]]}>
        <mesh geometry={GEO.cylLow} material={mat(GOLD, 0.15)} position={[0, 0.32, 0]} scale={[0.045, 0.64, 0.045]} />
      </group>
      <group position={[2.0, 0.05, 0.75]} rotation={[0, -Math.PI / 2 - 0.4, 0]}>
        <Worker />
      </group>
    </>
  );
}

