import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, MeshStandardMaterial, Object3D, TorusGeometry, type Group, type InstancedMesh, type Mesh } from 'three';
import { SITE_TIERS, type Sugar } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { CaneTractor, OfficeWorker, SugarTruck, Worker, Workers, type Lane } from '../agents';
import { wobble } from '../calm';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Blob, Box, Cone, Cyl, Dome, GEO, mat, Rope, type Vec3 } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Many } from '../movers';
import { Static } from '../Static';
import { PACK_PAINT, packShape } from './packs';
import { PalletBase, Pallets } from './pallets';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { SUGAR } from './siteFootprints';
import { BELT_Y, panHeight } from './sitePlan';
import type { ArchetypeProps } from './types';

/*
 * Sugar mill on the shared plan (see shared.tsx): origin at the lot's back
 * corner, rows growing toward the camera. The work runs from left to right:
 *
 *   front row       cane from the fields, what the mill makes besides sugar,
 *                   and sacks waiting next to the trucks
 *   in front        the belt that carries the cane up, the heap of crushed
 *                   fibre, the spinner, and the belt with the cube press and
 *                   the bagger
 *   back edge       the crusher, the boiling pan, the boiler house that burns
 *                   the fibre (level 6), the first hall
 *
 * Behind them come more halls, a cane juice stall with rope beds to sit on
 * (tier 2) and a cane field (tier 3).
 *
 * Activity sets the rollers, the boil, the sugar on the belt, the lit windows,
 * the queue at the stall and how many trucks move. Decline shuts the newest
 * halls and bays; a struggling mill has little cane left to crush, its sacks
 * lie under sheets, the field is cut to stubble and the stall is shut.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a sugar site. */
const TALL_PAN = 0;
const BOILER_HOUSE = 1;
const CANDY_PIPE = 2;

const HALL_SLOT = [0, 1, 4];
const WALL = '#f4ead4';
const BASE = '#cdbb98';
const BRICK = '#b8694c';
const STEEL = '#b9c2c7';
const STEEL_DARK = '#66727a';
const DARK = '#3c454b';
const IDLE = '#aaa79f';
const CONCRETE = '#c9c5b8';
const WOOD = '#a37444';
const FIBRE = '#dcc38c';
const JUICE = '#a9c93f';
const SYRUP = '#e0922a';
const CANE = ['#9cbb4c', '#b3cb62', '#7f9f3c', '#8d6a86'];
const DRY_CANE = ['#c9b878', '#b8a566', '#d6c68c'];
/** The pale rings between a cane's joints. */
const RING = '#e3e6b4';

const GLASS = new MeshStandardMaterial({ color: '#e6f6fa', transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.3, flatShading: true });

const LANES: Lane[][] = [
  [
    [11.15, 3.6, 11.15, 5.8],
    [1.7, 4.36, 10.6, 4.36],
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
  const { at, w, d, h } = SUGAR.halls[index];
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
    at: [SUGAR.stall.at[0], SUGAR.stall.at[1]],
    w: SUGAR.stall.w,
    d: SUGAR.stall.d,
    h: 1.5,
    crane: [4.75, 9.5],
    built: (p) => <JuiceStall {...p} />,
    partial: () => (
      <group position={[SUGAR.stall.at[0], 0, SUGAR.stall.at[1]]}>
        <Static>
          <Box size={[SUGAR.stall.w, 0.06, SUGAR.stall.d]} color="#d3c3a0" shadow={false} />
          {[-0.67, 0.47].map((x) => (
            <Box key={x} size={[0.07, 0.95, 0.07]} at={[x, 0.06, -1.22]} color={WOOD} />
          ))}
        </Static>
      </group>
    ),
  },
  {
    at: [SUGAR.field.at[0], SUGAR.field.at[1]],
    w: SUGAR.field.w,
    d: SUGAR.field.d,
    h: 1.1,
    crane: [4.75, 13.4],
    built: (p) => <Field {...p} />,
    partial: () => (
      <group position={[SUGAR.field.at[0], 0, SUGAR.field.at[1]]}>
        <Static>
          <Soil />
        </Static>
      </group>
    ),
  },
  hallSlot(2, [5.95, 10.3]),
  {
    at: [SUGAR.pallets[1].at[0], SUGAR.pallets[1].at[1]],
    w: SUGAR.pallets[1].w,
    d: SUGAR.pallets[1].d,
    h: 0.7,
    crane: [10.95, 12.3],
    built: (p) => <Pallets site={SUGAR.pallets[1]} index={1} kind="cube" carton="sack" {...p} />,
    partial: () => <PalletBase site={SUGAR.pallets[1]} />,
  },
];

export function SugarMill(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier, sugar = 'molasses' } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { pan, boiler } = SUGAR;
  const top = panHeight(scale, upgradeDone(props, TALL_PAN));
  const poor = h <= 0;
  return (
    <group>
      <Carrier accent={accent} poor={poor} />
      <Crusher accent={accent} top={top} />
      <Fibre />
      <Pan top={top} accent={accent} poor={poor} pipe={upgradeDone(props, CANDY_PIPE)} />
      <Spinner accent={accent} />
      <Line accent={accent} />
      <Riders accent={accent} poor={poor} />
      {upgradeDone(props, BOILER_HOUSE) && <BoilerHouse accent={accent} />}
      <CaneYard poor={poor} />
      <Extra kind={sugar} accent={accent} />
      <Pallets site={SUGAR.pallets[0]} index={0} kind="cube" carton="sack" {...props} />

      <UpgradeSite state={props.upgrades[TALL_PAN]} at={[pan.at[0], pan.at[1]]} w={2.1} d={2.1} h={panHeight(scale, true) + 0.5} />
      <UpgradeSite state={props.upgrades[BOILER_HOUSE]} at={[boiler.at[0], boiler.at[1]]} w={boiler.w} d={boiler.d} h={2.2} />
      <UpgradeSite state={props.upgrades[CANDY_PIPE]} at={[pan.at[0], pan.at[1]]} w={2.2} d={2.2} h={top + 0.5} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      {/* cane comes in and sugar goes out */}
      <BayVehicles bays={open} vehicle={(i) => (i % 3 === 1 ? <CaneTractor accent={accent} /> : <SugarTruck cab={accent} accent={accent} />)} />

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {poor && <Weeds depth={SITE_TIERS.sugar[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── the cane ─────────────────────────────────────────────────────────────────

/** A pile of cut cane lying along x, its middle at the origin: `rows` stalks in each layer, from the ground up. */
function CanePile({ rows, long, colors = CANE, turn = 0 }: { rows: number[]; long: number; colors?: string[]; turn?: number }) {
  return (
    <>
      {rows.flatMap((n, y) =>
        Array.from({ length: n }, (_, i) => {
          const k = i * 7 + y * 5 + turn;
          const shows = y === rows.length - 1 || i === n - 1;
          const at: Vec3 = [((k % 4) - 1.5) * 0.05, 0.07 + y * 0.118, (i - (n - 1) / 2) * 0.132];
          return (
            <group key={`${y}${i}`}>
              <Cyl r={0.068} h={long * (0.9 + (k % 5) * 0.045)} at={at} rot={[0, 0, Math.PI / 2]} color={colors[k % colors.length]} low center shadow={shows} />
              {/* rings, on the canes that show */}
              {shows && [-0.36, -0.12, 0.12, 0.36].map((o) => <Cyl key={o} r={0.074} h={0.03} at={[at[0] + (o + ((k % 3) - 1) * 0.03) * long, at[1], at[2]]} rot={[0, 0, Math.PI / 2]} color={RING} low center shadow={false} />)}
            </group>
          );
        }),
      )}
    </>
  );
}

/** A rope's way over a full pile, [z, y], from the ground up one side and down the other: only the bit on top looked like a loose stick. */
const TIE: [number, number][] = [[0.55, 0], [0.55, 0.1], [0.42, 0.37], [0.25, 0.505], [-0.25, 0.505], [-0.42, 0.37], [-0.55, 0.1], [-0.55, 0]];

/** Cane from the fields, in tied piles. A struggling mill has a few dry stalks left. */
function CaneYard({ poor }: { poor: boolean }) {
  const { at, w, d } = SUGAR.cane;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.04, d]} color="#c3b48d" shadow={false} />
        {[-0.78, 0.78].map((x, i) => (
          <group key={x} position={[x, 0.04, 0]}>
            {poor ? <CanePile rows={i ? [3] : [5, 3]} long={1.25} colors={DRY_CANE} turn={i * 3} /> : <CanePile rows={[8, 7, 6, 4]} long={1.38} turn={i * 3} />}
            {!poor && [-0.36, 0.36].flatMap((dx) => TIE.slice(1).map(([z, y], k) => <Rope key={`${dx}${k}`} from={[dx, TIE[k][1], TIE[k][0]]} to={[dx, y, z]} r={0.02} color="#e6d3a2" />))}
          </group>
        ))}
      </Static>
    </group>
  );
}

const CX = SUGAR.carrier.at[0];
const FOOT: Vec3 = [CX, 0.3, 4.4];
const HEAD: Vec3 = [CX, 2.42, 2.16];
const STALKS = 9;

/** The belt that carries the cane from the yard up into the crusher. */
function Carrier({ accent, poor }: { accent: string; poor: boolean }) {
  const motion = useMotion();
  const stalks = useRef<InstancedMesh>(null);
  const rings = useRef<InstancedMesh>(null);
  const up = HEAD[1] - FOOT[1];
  const back = FOOT[2] - HEAD[2];
  const length = Math.hypot(up, back);
  const tilt = Math.atan2(up, back);
  const n = poor ? 2 : STALKS;
  useFrame(() => {
    const m = stalks.current;
    if (!m) return;
    for (let i = 0; i < n; i++) {
      const p = (motion.t * 0.14 + i / n) % 1;
      dummy.position.set(CX + Math.sin(i * 3.7) * 0.03, FOOT[1] + up * p + 0.13, FOOT[2] - back * p);
      dummy.rotation.set(0, Math.sin(i * 2.3) * 0.16, Math.PI / 2);
      dummy.scale.set(0.065, 0.66, 0.065);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      const { x, z } = dummy.position;
      dummy.scale.set(0.071, 0.03, 0.071);
      for (let k = 0; k < 3; k++) {
        const o = (k - 1) * 0.2 + ((i % 3) - 1) * 0.02;
        dummy.position.set(x + Math.cos(dummy.rotation.y) * o, dummy.position.y, z - Math.sin(dummy.rotation.y) * o);
        dummy.updateMatrix();
        rings.current?.setMatrixAt(i * 3 + k, dummy.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
    if (rings.current) rings.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        <group position={FOOT} rotation={[tilt, 0, 0]}>
          <Box size={[0.5, 0.06, length]} at={[0, -0.03, -length / 2]} color="#57626a" />
          {[-0.3, 0.3].map((x) => (
            <Box key={x} size={[0.07, 0.16, length]} at={[x, -0.05, -length / 2]} color={accent} />
          ))}
        </group>
        {[-0.3, 0.3].flatMap((x) => [0.28, 0.68].map((f) => <Box key={`${x}${f}`} size={[0.07, FOOT[1] + up * f, 0.07]} at={[CX + x, 0, FOOT[2] - back * f]} color={STEEL_DARK} />))}
      </Static>
      <Many key={n} ref={stalks} args={[GEO.cylLow, mat(poor ? DRY_CANE[0] : CANE[1]), n]} frustumCulled={false} castShadow />
      <Many key={`r${n}`} ref={rings} args={[GEO.cylLow, mat(RING), n * 3]} frustumCulled={false} />
    </>
  );
}

// ── the crusher ──────────────────────────────────────────────────────────────

const [KX, KZ] = SUGAR.crusher.at;
/** The two rollers in front, [height, distance forward], and which way each turns. */
const ROLLERS: [number, number, number][] = [
  [1.68, 0.62, 1],
  [0.92, 0.62, -1],
];
const ROLLER_R = 0.36;
const DRIPS = 9;
const BITS = 8;

/** Two ribbed rollers squeeze the cane: green juice runs into the tray and is piped to the pan, and dry fibre comes off the end. */
function Crusher({ accent, top }: { accent: string; top: number }) {
  const motion = useMotion();
  const rollers = useRef<(Group | null)[]>([]);
  const drips = useRef<InstancedMesh>(null);
  const bits = useRef<InstancedMesh>(null);
  const { w } = SUGAR.crusher;
  const [px, pz] = SUGAR.pan.at;
  useFrame(() => {
    rollers.current.forEach((g, i) => {
      if (g) g.rotation.x = ROLLERS[i][2] * motion.t * 1.1;
    });
    const m = drips.current;
    if (m) {
      for (let i = 0; i < DRIPS; i++) {
        const p = (motion.t * 0.7 + i * 0.37) % 1;
        dummy.position.set(KX - 0.75 + ((i * 0.618) % 1) * 1.5, 0.62 - p * p * 0.3, KZ + 0.86);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.035, 0.08, 0.035);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    const b = bits.current;
    if (b) {
      for (let i = 0; i < BITS; i++) {
        const p = (motion.t * 0.45 + i / BITS) % 1;
        // down the chute, then onto the heap
        dummy.position.set(KX + 0.62 + Math.sin(i * 4) * 0.12 + p * 0.25, 1.24 - p * 0.16 - Math.max(0, p - 0.45) ** 2 * 2, KZ + 0.95 + p * 0.95);
        dummy.rotation.set(i + p * 3, i * 2, 0);
        dummy.scale.set(0.17, 0.035, 0.05);
        dummy.updateMatrix();
        b.setMatrixAt(i, dummy.matrix);
      }
      b.instanceMatrix.needsUpdate = true;
    }
  });
  const riser: Vec3 = [px - 0.96, 0.34, pz + 0.5];
  return (
    <>
      <group position={[KX, 0, KZ]}>
        <Static>
          <Box size={[w, 0.16, SUGAR.crusher.d]} color={CONCRETE} />
          {/* the housing, and the two cheeks that hold the rollers */}
          <Box size={[2.1, 1.95, 1.1]} at={[0, 0.16, -0.42]} color={STEEL_DARK} />
          <Box size={[2.16, 0.12, 1.16]} at={[0, 2.11, -0.42]} color={accent} />
          {[-1.08, 1.08].map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <Box size={[0.18, 2.1, 1.75]} at={[0, 0.16, 0.06]} color={accent} />
              {ROLLERS.map(([y, z]) => (
                <Cyl key={y} r={0.2} h={0.26} at={[0, y, z]} rot={[0, 0, Math.PI / 2]} color="#f2c230" center shadow={false} />
              ))}
            </group>
          ))}
          {/* the mouth the cane falls into */}
          <Box size={[0.95, 0.42, 0.8]} at={[CX - KX, 2.2, 0.12]} color={STEEL} />
          <Box size={[0.75, 0.03, 0.6]} at={[CX - KX, 2.62, 0.12]} color={DARK} shadow={false} />
          {/* the juice tray */}
          <Box size={[1.9, 0.14, 0.5]} at={[0, 0.16, 0.76]} color={STEEL} />
          <Box size={[1.78, 0.03, 0.38]} at={[0, 0.29, 0.76]} color={JUICE} glow={0.15} shadow={false} />
          {/* the chute for the fibre, between the rollers */}
          <Box size={[0.55, 0.05, 0.5]} at={[0.62, 1.16, 1.12]} rot={[0.3, 0, 0]} color={STEEL} />
        </Static>
      </group>
      <Static>
        <Rope from={[KX + 0.95, 0.24, KZ + 0.86]} to={[riser[0], 0.24, KZ + 0.86]} r={0.075} color={JUICE} shadow />
        <Rope from={[riser[0], 0.24, KZ + 0.9]} to={[riser[0], 0.24, riser[2]]} r={0.075} color={JUICE} shadow />
        <Cyl r={0.075} h={top - 0.05} at={[riser[0], 0.18, riser[2]]} color={JUICE} low />
        <Rope from={[riser[0], top + 0.08, riser[2]]} to={[px, top + 0.2, pz]} r={0.075} color={JUICE} shadow />
      </Static>
      {ROLLERS.map(([y, z], i) => (
        <group
          key={y}
          position={[KX, y, KZ + z]}
          ref={(el) => {
            rollers.current[i] = el;
          }}
        >
          <Static moving single>
            <Cyl r={ROLLER_R - 0.03} h={1.94} rot={[0, 0, Math.PI / 2]} color="#8f9aa1" center />
            {Array.from({ length: 10 }, (_, k) => (
              <group key={k} rotation={[(k * Math.PI) / 5, 0, 0]}>
                <Box size={[1.94, 0.06, 0.09]} at={[0, ROLLER_R - 0.05, 0]} color="#d3dade" shadow={false} />
              </group>
            ))}
          </Static>
        </group>
      ))}
      <Many ref={drips} args={[GEO.blob, mat(JUICE, 0.15), DRIPS]} frustumCulled={false} />
      <Many ref={bits} args={[GEO.box, mat(FIBRE), BITS]} frustumCulled={false} />
    </>
  );
}

/** The heap of crushed cane under the chute: loose strips, as smooth lumps look like rock. */
function Fibre() {
  const { at, w, d } = SUGAR.fibre;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#c3b48d" shadow={false} />
        <Cone r={0.56} h={0.46} at={[0, 0.04, 0]} color="#dcc38c" />
        {/* strips of crushed cane all over it, lying any way round, and a few that slid off */}
        {Array.from({ length: 38 }, (_, i) => {
          const out = 0.05 + 0.6 * Math.sqrt((i + 0.5) / 38);
          return (
            <group key={i} rotation={[0, i * 2.4, 0]}>
              <Box size={[0.36, 0.035, 0.08]} at={[out, Math.max(0.06, 0.52 - out * 0.84), 0]} rot={[0, ((i * 7) % 5) * 0.4 - 0.8, out > 0.55 ? -0.08 : -0.6]} color={['#f0dfb0', '#c9ae72', '#e2cc94', '#b7c274'][i % 4]} shadow={i % 4 === 0} />
            </group>
          );
        })}
      </Static>
    </group>
  );
}

// ── the boiling pan ──────────────────────────────────────────────────────────

const [PX, PZ] = SUGAR.pan.at;
const BODY = SUGAR.pan.body;
const LEGS = 0.95;
/** A funnel: as wide as the pan at the top, narrow at the bottom. */
const FUNNEL = new CylinderGeometry(1, 0.32, 1, 18);
/** What the juice turns into on its way down, as shares of the glass from the top: green juice, syrup, caramel, sugar. */
const BOIL: [number, string][] = [
  [0.24, JUICE],
  [0.2, '#d6b23a'],
  [0.2, SYRUP],
  [0.16, '#c9742a'],
  [0.2, '#fff4dc'],
];
const BUBBLES = 26;
const PUFFS = 7;

/** The sector's signature: juice goes in at the top of a tall glass pan, boils down through gold and amber, and leaves it at the bottom as sugar. */
function Pan({ top, accent, poor, pipe }: { top: number; accent: string; poor: boolean; pipe: boolean }) {
  const motion = useMotion();
  const bubbles = useRef<InstancedMesh>(null);
  const steam = useRef<InstancedMesh>(null);
  const glass = top - LEGS - 0.1;
  const bands = useMemo(() => {
    let y = top;
    return BOIL.map(([share, color]) => {
      y -= share * glass;
      return { y, h: share * glass, color };
    });
  }, [top, glass]);
  useFrame(() => {
    const m = bubbles.current;
    const strength = (0.45 + motion.intensity * 0.6) * (poor ? 0.6 : 1);
    if (m) {
      const from = LEGS + 0.1 + glass * 0.2;
      for (let i = 0; i < BUBBLES; i++) {
        const p = (motion.t * (0.16 + (i % 5) * 0.02) + i * 0.618) % 1;
        const a = i * 2.4 + wobble(Math.sin(motion.t + i)) * 0.06;
        dummy.position.set(PX + Math.cos(a) * (BODY - 0.07), from + p * (top - from - 0.06), PZ + Math.sin(a) * (BODY - 0.07));
        dummy.rotation.set(0, i, 0);
        // they grow as they rise, and break at the surface
        dummy.scale.setScalar(p > 0.96 ? 0.0001 : (0.035 + p * 0.07) * (0.6 + strength * 0.6));
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    const s = steam.current;
    if (s) {
      for (let i = 0; i < PUFFS; i++) {
        const p = (motion.t * 0.14 + i / PUFFS) % 1;
        dummy.position.set(PX + p * 0.7, top + 1.15 + p * 1.9, PZ - p * 0.4);
        dummy.rotation.set(i, p * 2, 0);
        dummy.scale.setScalar(Math.max(0.0001, (0.11 + p * 0.34) * Math.sin(Math.PI * Math.min(1, p * 1.15)) * strength));
        dummy.updateMatrix();
        s.setMatrixAt(i, dummy.matrix);
      }
      s.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <group position={[PX, 0, PZ]}>
        <Static>
          <Cyl r={SUGAR.pan.r} h={0.12} color={CONCRETE} />
          {[0, 1, 2, 3].map((i) => {
            const a = Math.PI / 4 + (i * Math.PI) / 2;
            return <Cyl key={i} r={0.075} h={LEGS - 0.05} at={[Math.cos(a) * (BODY - 0.08), 0.12, Math.sin(a) * (BODY - 0.08)]} color={STEEL_DARK} low />;
          })}
          <mesh geometry={FUNNEL} material={mat(STEEL)} position={[0, LEGS - 0.27, 0]} scale={[BODY - 0.04, 0.55, BODY - 0.04]} castShadow receiveShadow />
          <Cyl r={BODY + 0.06} h={0.16} at={[0, LEGS - 0.04, 0]} color={accent} />
          {bands.map(({ y, h, color }) => (
            <Cyl key={color} r={BODY - 0.07} h={h} at={[0, y, 0]} color={poor && color === '#fff4dc' ? '#d8ccb0' : color} />
          ))}
          {/* the lid: a ring and a dome in the company's color, with a chimney for the steam */}
          <Cyl r={BODY + 0.06} h={0.16} at={[0, top - 0.02, 0]} color={STEEL} />
          <group position={[0, top + 0.14, 0]}>
            <Dome r={BODY} color={accent} />
          </group>
          <Cyl r={0.2} h={0.4} at={[0, top + 0.9, 0]} color={STEEL} low />
          <Cyl r={0.27} h={0.07} at={[0, top + 1.26, 0]} color={STEEL_DARK} low />
          {[0, 1, 2, 3].map((i) => {
            const a = (i * Math.PI) / 2;
            return <Box key={i} size={[0.07, glass, 0.07]} at={[Math.cos(a) * BODY, LEGS + 0.1, Math.sin(a) * BODY]} color="#eef2f3" shadow={false} />;
          })}
          {pipe && <CandyPipe from={LEGS + 0.25} to={top - 0.1} />}
        </Static>
        <mesh geometry={GEO.cyl} material={GLASS} position={[0, LEGS + 0.1 + glass / 2, 0]} scale={[BODY, glass, BODY]} />
      </group>
      <Many ref={bubbles} args={[GEO.blob, mat('#fff3c9'), BUBBLES]} frustumCulled={false} />
      <Many ref={steam} args={[GEO.blob, mat('#ffffff'), PUFFS]} frustumCulled={false} />
    </>
  );
}

const TURNS = 2.5;
const PIECES = 40;

/** The level-10 upgrade: a pipe striped like a candy cane, winding up the pan. */
function CandyPipe({ from, to }: { from: number; to: number }) {
  const at = (k: number): Vec3 => {
    const a = Math.PI / 4 + (k / PIECES) * TURNS * Math.PI * 2;
    return [Math.cos(a) * (BODY + 0.13), from + ((to - from) * k) / PIECES, Math.sin(a) * (BODY + 0.13)];
  };
  return (
    <>
      {Array.from({ length: PIECES }, (_, k) => (
        <Rope key={k} from={at(k)} to={at(k + (k % 2 ? 1.2 : 1))} r={k % 2 ? 0.08 : 0.092} color={k % 2 ? '#ffffff' : '#ee4c6d'} shadow />
      ))}
    </>
  );
}

// ── the spinner and the belt ─────────────────────────────────────────────────

const RIM = new TorusGeometry(0.62, 0.075, 6, 20).rotateX(Math.PI / 2);
const RIM_Y = 0.74;

/** A drum that spins the last of the syrup out of the sugar. */
function Spinner({ accent }: { accent: string }) {
  const motion = useMotion();
  const basket = useRef<Group>(null);
  useFrame(() => {
    if (basket.current) basket.current.rotation.y = motion.t * 5;
  });
  const { at, r } = SUGAR.spinner;
  return (
    <>
      <Static>
        {/* the chute from under the pan */}
        <Rope from={[PX, 0.5, PZ]} to={[PX, RIM_Y + 0.28, at[1] - 0.35]} r={0.13} color={STEEL} shadow />
        <Cyl r={0.17} h={0.14} at={[PX, RIM_Y + 0.12, at[1] - 0.33]} color={STEEL_DARK} low />
      </Static>
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Cyl r={r} h={0.1} color={STEEL_DARK} />
          <Cyl r={0.64} h={RIM_Y - 0.1} at={[0, 0.1, 0]} color={STEEL} />
          <Cyl r={0.66} h={0.2} at={[0, 0.3, 0]} color={accent} shadow={false} />
          <mesh geometry={RIM} material={mat('#e6ebee')} position={[0, RIM_Y, 0]} castShadow />
        </Static>
        <group ref={basket} position={[0, RIM_Y, 0]}>
          <Static moving single>
            <Cyl r={0.56} h={0.03} color="#ffffff" shadow={false} />
            {[0, 1, 2, 3].map((i) => (
              <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
                <Box size={[0.34, 0.03, 0.09]} at={[0.36, 0.02, 0]} rot={[0, 0.5, 0]} color={SYRUP} shadow={false} />
              </group>
            ))}
            <Cone r={0.17} h={0.24} at={[0, 0.02, 0]} color={STEEL_DARK} />
          </Static>
        </group>
      </group>
    </>
  );
}

/** From the spinner to the trucks: loose sugar as far as the press, cubes to the bagger, sacks to the end. */
function Line({ accent }: { accent: string }) {
  const { z, from, press, bagger, end, w } = SUGAR.belt;
  return (
    <Static>
      <Box size={[end - from, 0.08, w]} at={[(end + from) / 2, BELT_Y - 0.081, z]} color="#5b6970" />
      <Box size={[end - from, 0.05, 0.03]} at={[(end + from) / 2, BELT_Y - 0.06, z + w / 2 + 0.01]} color={accent} shadow={false} />
      {[5.75, 7.6, 9.45].flatMap((x) => [-0.14, 0.14].map((dz) => <Box key={`${x}${dz}`} size={[0.06, BELT_Y - 0.08, 0.06]} at={[x, 0, z + dz]} color={STEEL_DARK} shadow={false} />))}
      {/* the cube press, with a cube on its sign */}
      <Box size={[0.8, 0.86, 0.72]} at={[press, 0, z]} color={WALL} />
      <Box size={[0.86, 0.09, 0.78]} at={[press, 0.86, z]} color={accent} />
      <Box size={[0.82, 0.34, 0.42]} at={[press, BELT_Y - 0.02, z]} color={DARK} shadow={false} />
      <Box size={[0.36, 0.36, 0.36]} at={[press, 0.95, z]} rot={[0, 0.5, 0]} color="#ffffff" />
      {/* the bagger, with its hopper */}
      <Box size={[0.86, 0.94, 0.72]} at={[bagger, 0, z]} color={WALL} />
      <Box size={[0.92, 0.1, 0.78]} at={[bagger, 0.94, z]} color={accent} />
      <Box size={[0.88, 0.36, 0.42]} at={[bagger, BELT_Y - 0.02, z]} color={DARK} shadow={false} />
      <mesh geometry={FUNNEL} material={mat(STEEL)} position={[bagger, 1.2, z]} scale={[0.32, 0.34, 0.32]} castShadow />
      <Blob size={[0.27, 0.14, 0.27]} at={[bagger, 1.38, z]} color="#ffffff" />
      {/* the stacker at the end */}
      <Box size={[0.62, 0.86, 0.72]} at={[end, 0, z]} color={accent} />
      <Box size={[0.68, 0.08, 0.78]} at={[end, 0.86, z]} color={WALL} />
      <Box size={[0.03, 0.34, 0.4]} at={[end - 0.31, BELT_Y - 0.02, z]} color={DARK} shadow={false} />
    </Static>
  );
}

const SPEED = 0.42;

function Riders({ accent, poor }: { accent: string; poor: boolean }) {
  const motion = useMotion();
  const refs = useRef<(InstancedMesh | null)[]>([]);
  const { z, from, press, bagger, end } = SUGAR.belt;
  const shapes = useMemo(() => [GEO.blob, packShape('cube', accent), packShape('sack', accent)], [accent]);
  useEffect(() => () => shapes.slice(1).forEach((g) => g.dispose()), [shapes]);
  const starts = [from + 0.1, press, bagger];
  const runs = [press - from - 0.1, bagger - press, end - bagger];
  const counts = poor ? [2, 2, 1] : [6, 7, 4];
  useFrame(() => {
    const moved = motion.t * SPEED;
    refs.current.forEach((m, k) => {
      if (!m) return;
      for (let i = 0; i < counts[k]; i++) {
        const s = (moved + (i * runs[k]) / counts[k]) % runs[k];
        dummy.position.set(starts[k] + s, BELT_Y + (k === 0 ? 0.02 : 0), z);
        dummy.rotation.set(0, k === 1 ? Math.sin(i * 3) * 0.3 : k === 0 ? i : 0, 0);
        if (k === 0) dummy.scale.set(0.15, 0.1, 0.14);
        else dummy.scale.setScalar(1);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      {shapes.map((shape, k) => (
        <Many
          key={`${k}${accent}${poor}`}
          ref={(el) => {
            refs.current[k] = el;
          }}
          args={[shape, k === 0 ? mat('#ffffff') : PACK_PAINT, counts[k]]}
          frustumCulled={false}
        />
      ))}
    </>
  );
}

// ── the other buildings ──────────────────────────────────────────────────────

const SMOKE = 6;
const STACK = 3.9;

/** The level-6 upgrade: the crushed fibre is burned here to boil the pan. */
function BoilerHouse({ accent }: { accent: string }) {
  const motion = useMotion();
  const smoke = useRef<InstancedMesh>(null);
  const { at, w, d } = SUGAR.boiler;
  const chimney: Vec3 = [-0.55, 0, -0.55];
  useFrame(() => {
    const m = smoke.current;
    if (!m) return;
    for (let i = 0; i < SMOKE; i++) {
      const p = (motion.t * 0.12 + i / SMOKE) % 1;
      dummy.position.set(at[0] + chimney[0] + p * 0.8, STACK + 0.1 + p * 1.8, at[1] + chimney[2] - p * 0.4);
      dummy.rotation.set(i, p * 2, 0);
      dummy.scale.setScalar(Math.max(0.0001, (0.12 + p * 0.3) * Math.sin(Math.PI * Math.min(1, p * 1.15)) * (0.45 + motion.intensity * 0.7)));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.1, d]} color={CONCRETE} shadow={false} />
          <Box size={[1.9, 1.15, 1.1]} at={[0, 0.1, 0.35]} color={BRICK} />
          <Box size={[1.98, 0.12, 1.18]} at={[0, 1.25, 0.35]} color={accent} />
          {/* the furnace door, with the fibre burning behind it, and a heap waiting beside it */}
          <Box size={[0.72, 0.6, 0.05]} at={[-0.35, 0.18, 0.91]} color={DARK} shadow={false} />
          <Box size={[0.52, 0.4, 0.05]} at={[-0.35, 0.24, 0.93]} color="#ff9a2e" glow={0.9} shadow={false} />
          {[-0.17, 0, 0.17].map((x) => (
            <Box key={x} size={[0.04, 0.42, 0.05]} at={[-0.35 + x, 0.23, 0.95]} color={DARK} shadow={false} />
          ))}
          <Cyl r={0.17} h={0.05} at={[0.55, 0.72, 0.92]} rot={[Math.PI / 2, 0, 0]} color="#f4f4ee" center shadow={false} />
          <Box size={[0.03, 0.14, 0.03]} at={[0.57, 0.72, 0.95]} rot={[0, 0, -0.6]} color="#d8433a" shadow={false} />
          {/* the chimney */}
          <group position={chimney}>
            <Cyl r={0.36} h={0.5} at={[0, 0.1, 0]} color={BRICK} />
            <Cyl r={0.27} h={STACK - 0.5} at={[0, 0.5, 0]} color={BRICK} />
            {[0.55, 0.72, 0.89].map((f) => (
              <Cyl key={f} r={0.285} h={0.22} at={[0, STACK * f, 0]} color="#f4ead4" shadow={false} />
            ))}
            <Cyl r={0.33} h={0.12} at={[0, STACK - 0.06, 0]} color={DARK} />
          </group>
          {/* a steam pipe to the pan */}
          <Rope from={[-0.9, 0.95, 0.3]} to={[PX + BODY - at[0], 0.95, 0.12]} r={0.09} color={STEEL} shadow />
        </Static>
      </group>
      <Many ref={smoke} args={[GEO.blob, mat('#c9c4bb'), SMOKE]} frustumCulled={false} />
    </>
  );
}

/** A long hall under a gabled roof, its ridge along it, with a loading door. The newest are shut first when health falls; the mill itself counts first and never shuts. */
function Hall({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const { at, w, d, h } = SUGAR.halls[index];
  const built = 1 + HALL_SLOT.filter((s) => isBuilt(slots as SlotState[], s)).length;
  const running = index + 1 < runningCount(HEALTH.indexOf(health), built);
  const rise = 0.42;
  const slope = Math.atan2(rise, d / 2 + 0.06);
  const span = Math.hypot(rise, d / 2 + 0.06);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={running ? WALL : IDLE} />
        <Box size={[w + 0.04, 0.2, d + 0.04]} color={running ? BASE : '#8f8c84'} shadow={false} />
        {/* the gables, filled in steps, and the two slopes of the roof */}
        {[0, 1, 2].map((k) => (
          <Box key={k} size={[w - 0.02, rise / 3, d * (0.82 - k * 0.3)]} at={[0, h + (k * rise) / 3 - 0.02, 0]} color={running ? WALL : IDLE} />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={GEO.box} material={mat(running ? accent : '#83837f')} position={[0, h + rise / 2 + 0.04, (s * (d / 2 + 0.06)) / 2]} rotation={[s * slope, 0, 0]} scale={[w + 0.14, 0.07, span + 0.04]} castShadow receiveShadow />
        ))}
        <Box size={[w + 0.16, 0.07, 0.14]} at={[0, h + rise + 0.03, 0]} color={running ? '#ffffff' : '#a5a49d'} />
        {!running && (
          <group position={[-w / 2 + 0.5, 0, d / 2 + 0.12]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={w} d={d} floors={1} floorHeight={h * 0.7} baseHeight={h * 0.34} cols={Math.round(w / 0.8)} seed={seed + index + 1} closed={!running} />
    </group>
  );
}

const COPPER = '#d0793f';

/** What the mill makes besides sugar, in a corner of the front row. */
function Extra({ kind, accent }: { kind: Sugar; accent: string }) {
  const motion = useMotion();
  const wheel = useRef<Group>(null);
  const { at, w, d } = SUGAR.extra;
  useFrame(() => {
    if (wheel.current) wheel.current.rotation.z = -motion.t * 3;
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color={CONCRETE} shadow={false} />
        {kind === 'molasses' &&
          // barrels of molasses, one of them open
          (
            [
              [-0.45, 0, -0.25],
              [0.05, 0, -0.25],
              [0.52, 0, -0.2],
              [-0.2, 0, 0.24],
              [0.3, 0, 0.27],
              [-0.2, 0.47, -0.25],
            ] as Vec3[]
          ).map(([x, y, z], i) => (
            <group key={i} position={[x, 0.05 + y, z]}>
              <Cyl r={0.21} h={0.45} color="#8a5230" low />
              {[0.09, 0.31].map((b) => (
                <Cyl key={b} r={0.222} h={0.05} at={[0, b, 0]} color={accent} low shadow={false} />
              ))}
              <Cyl r={0.17} h={0.015} at={[0, 0.45, 0]} color={i === 4 ? '#3a1c10' : '#a46a40'} low shadow={false} />
            </group>
          ))}
        {kind === 'ethanol' && (
          // a copper still: the pot over its fire, the neck, and the barrel the spirit drips into
          <>
            <Cyl r={0.34} h={0.2} at={[-0.35, 0.05, 0]} color={BRICK} />
            {/* the fire in the brick base: a dark opening, flames in it and logs pushed in from the front */}
            <group position={[-0.35, 0.05, 0]} rotation={[0, Math.PI / 5, 0]}>
              <Box size={[0.32, 0.19, 0.06]} at={[0, 0, 0.315]} color={DARK} shadow={false} />
              {[[-0.09, 0.12], [0, 0.175], [0.09, 0.13]].map(([x, h]) => (
                <group key={x}>
                  <Cone r={0.055} h={h} at={[x, 0.02, 0.355]} color="#ff8a2a" glow={0.8} shadow={false} />
                  <Cone r={0.032} h={h * 0.6} at={[x, 0.02, 0.39]} color="#ffd75a" glow={0.9} shadow={false} />
                </group>
              ))}
              {[-0.075, 0.065].map((x, k) => (
                <Cyl key={x} r={0.034} h={0.24} at={[x, 0.035, 0.45]} rot={[Math.PI / 2, 0, k ? 0.25 : -0.2]} color="#7e4f28" low center shadow={false} />
              ))}
            </group>
            <Ball r={0.36} at={[-0.35, 0.52, 0]} color={COPPER} />
            <Cyl r={0.13} h={0.3} at={[-0.35, 0.8, 0]} color={COPPER} low />
            {/* the pipe bends down and goes in through the lid */}
            <Rope from={[-0.35, 1.07, 0]} to={[0.43, 0.98, 0]} r={0.06} color={COPPER} shadow />
            <Rope from={[0.43, 1.02, 0]} to={[0.43, 0.58, 0]} r={0.06} color={COPPER} shadow />
            <Cyl r={0.095} h={0.05} at={[0.43, 0.6, 0]} color="#a85a2a" low shadow={false} />
            {/* the barrel: upright boards and two hoops, shut with a lid, as spirit left open dries away */}
            <group position={[0.43, 0.05, 0]}>
              <Cyl r={0.265} h={0.51} color="#94602f" />
              <Cyl r={0.255} h={0.045} at={[0, 0.51, 0]} color="#c08a52" shadow={false} />
              {/* a tap, turned towards the shed so the camera sees it from the side; straight at the camera it was a yellow blob */}
              <group rotation={[0, -0.12, 0]}>
                <Cyl r={0.032} h={0.15} at={[0, 0.2, 0.35]} rot={[Math.PI / 2, 0, 0]} color="#f2c230" low center shadow={false} />
                <Cyl r={0.028} h={0.1} at={[0, 0.12, 0.405]} color="#f2c230" low shadow={false} />
                <Box size={[0.11, 0.025, 0.03]} at={[0, 0.235, 0.385]} color="#f2c230" shadow={false} />
              </group>
              {Array.from({ length: 12 }, (_, k) => (
                <group key={k} rotation={[0, (k * Math.PI) / 6, 0]}>
                  <Box size={[0.145, 0.5, 0.04]} at={[0, 0, 0.27]} color={k % 2 ? '#a8713f' : '#94602f'} shadow={k % 3 === 0} />
                  {[0.07, 0.36].map((y) => (
                    <Box key={y} size={[0.156, 0.06, 0.02]} at={[0, y, 0.294]} color={accent} shadow={false} />
                  ))}
                </group>
              ))}
            </group>
          </>
        )}
        {kind === 'power' && (
          // a generator, and the pole its current leaves by
          <>
            <Box size={[0.8, 0.12, 0.7]} at={[-0.25, 0.05, 0]} color={STEEL_DARK} />
            <Cyl r={0.29} h={0.62} at={[-0.25, 0.44, -0.04]} rot={[Math.PI / 2, 0, 0]} color={accent} center />
            <Box size={[0.3, 0.13, 0.32]} at={[-0.25, 0.7, -0.05]} color={STEEL} />
            <Box size={[0.08, 1.35, 0.08]} at={[0.5, 0.05, -0.2]} color={WOOD} />
            <Box size={[0.62, 0.07, 0.07]} at={[0.5, 1.2, -0.2]} color={WOOD} />
            {[-0.24, 0.24].map((x) => (
              <Cyl key={x} r={0.05} h={0.13} at={[0.5 + x, 1.27, -0.2]} color="#8fd3e8" low shadow={false} />
            ))}
            <Rope from={[-0.25, 0.82, -0.05]} to={[0.26, 1.36, -0.2]} color={DARK} />
            <Rope from={[-0.18, 0.82, -0.05]} to={[0.74, 1.36, -0.2]} color={DARK} />
            <Ball r={0.13} at={[0.5, 0.5, 0.12]} color="#ffe27a" glow={0.7} shadow={false} />
            <Cyl r={0.06} h={0.34} at={[0.5, 0.05, 0.12]} color={STEEL_DARK} low />
          </>
        )}
        {kind === 'paper' && (
          // two rolls of paper on their sides, one on top, and a ream beside them
          <>
            {(
              [
                [-0.42, 0.29, 0],
                [0.1, 0.29, 0],
                [-0.16, 0.73, 0],
              ] as Vec3[]
            ).map((p, i) => (
              <group key={i}>
                <Cyl r={0.255} h={0.85} at={p} rot={[Math.PI / 2, 0, 0]} color="#fdfcf6" center />
                <Cyl r={0.08} h={0.87} at={p} rot={[Math.PI / 2, 0, 0]} color={WOOD} low center shadow={false} />
                <Cyl r={0.262} h={0.16} at={p} rot={[Math.PI / 2, 0, 0]} color={accent} center shadow={false} />
              </group>
            ))}
            <Box size={[0.3, 0.3, 0.42]} at={[0.58, 0.05, 0.05]} color="#fdfcf6" />
            <Box size={[0.31, 0.07, 0.43]} at={[0.58, 0.16, 0.05]} color={accent} shadow={false} />
          </>
        )}
      </Static>
      {kind === 'power' && (
        <group ref={wheel} position={[-0.25, 0.44, 0.34]}>
          <Static moving single>
            <Cyl r={0.25} h={0.08} rot={[Math.PI / 2, 0, 0]} color="#f2c230" center />
            {[0, 1, 2].map((i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
                <Box size={[0.44, 0.06, 0.03]} at={[0, -0.03, 0.045]} color={DARK} shadow={false} />
              </group>
            ))}
          </Static>
        </group>
      )}
    </group>
  );
}

// ── the field ────────────────────────────────────────────────────────────────

function Soil() {
  const { w, d } = SUGAR.field;
  return (
    <>
      <Box size={[w, 0.06, d]} color="#a57a4c" shadow={false} />
      {[-1.2, -0.72, -0.24, 0.24, 0.72, 1.2].map((z) => (
        <Box key={z} size={[w - 0.2, 0.05, 0.22]} at={[0, 0.06, z]} color="#8f6438" shadow={false} />
      ))}
    </>
  );
}

const CLUMPS = 7;
const CUTTERS = 3;

/** One clump of standing cane: jointed stalks under a fountain of leaves. */
function Clump({ k }: { k: number }) {
  const tall = 0.72 + ((k * 7) % 5) * 0.05;
  return (
    <>
      {[-0.07, 0.06].map((x, i) => (
        <Cyl key={x} r={0.04} h={tall} at={[x, 0, (i - 0.5) * 0.08]} color={CANE[(k + i) % CANE.length]} low />
      ))}
      {[0, 1, 2, 3, 4].map((i) => {
        // long blades: they start up the stalk, stand up and fall outward at the tip
        const up = tall * (i < 2 ? 0.55 : 0.88);
        const color = (i + k) % 2 ? '#5fa83c' : '#7cc04c';
        return (
          <group key={i} position={[0, up, 0]} rotation={[0, i * 1.9 + k, 0]}>
            <Box size={[0.13, 0.32, 0.03]} at={[0.05, 0, 0]} rot={[0, 0, -0.42]} color={color} shadow={i === 2} />
            <Box size={[0.24, 0.03, 0.11]} at={[0.27, 0.25, 0]} rot={[0, 0, -0.35]} color={color} shadow={i > 2} />
          </group>
        );
      })}
    </>
  );
}

/** Cane as tall as the people cutting it, in rows that lean with the wind. A struggling company's is cut to stubble. */
function Field({ health }: ArchetypeProps) {
  const motion = useMotion();
  const rows = useRef<(Group | null)[]>([]);
  const cutters = useRef<(Group | null)[]>([]);
  const { at, w } = SUGAR.field;
  const grown = HEALTH.indexOf(health) > 0;
  useFrame(() => {
    rows.current.forEach((g, i) => {
      if (g) g.rotation.x = wobble(Math.sin(motion.t * 0.9 + i * 0.7)) * 0.05;
    });
    const n = agentCount(motion, CUTTERS, 1);
    cutters.current.forEach((g, i) => {
      if (!g) return;
      g.visible = i < n;
      g.rotation.x = 0.12 + wobble(Math.max(0, Math.sin(motion.t * 2.6 + i * 2))) * 0.3;
    });
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Soil />
        {(grown ? [0.72, 1.2] : [-1.2, -0.72, -0.24, 0.24, 0.72, 1.2]).flatMap((z) => Array.from({ length: 8 }, (_, i) => <Cyl key={`${z}${i}`} r={0.04} h={0.12 + (i % 3) * 0.03} at={[(i - 3.5) * 0.4, 0.1, z]} color={DRY_CANE[i % 3]} low shadow={false} />))}
        {grown &&
          [-0.95, 0.75].map((x, i) => (
            <group key={x} position={[x, 0.1, 1.2]}>
              <CanePile rows={[4, 3]} long={0.95} turn={i * 2} />
            </group>
          ))}
      </Static>
      {grown &&
        [-1.2, -0.72, -0.24, 0.24].map((z, r) => (
          <group
            key={z}
            position={[0, 0.1, z]}
            ref={(el) => {
              rows.current[r] = el;
            }}
          >
            <Static moving>
              {Array.from({ length: CLUMPS }, (_, i) => (
                <group key={i} position={[(i - (CLUMPS - 1) / 2) * ((w - 0.35) / CLUMPS), 0, 0]}>
                  <Clump k={i * 3 + r * 5} />
                </group>
              ))}
            </Static>
          </group>
        ))}
      {grown &&
        Array.from({ length: CUTTERS }, (_, i) => (
          <group key={i} position={[(i - 1) * 1.0 + 0.1, 0.1, 0.68]} rotation={[0, Math.PI, 0]}>
            <group
              ref={(el) => {
                cutters.current[i] = el;
              }}
            >
              <Worker helmet="#f0d9a0" />
              <Static moving single cast={false}>
                <Box size={[0.05, 0.05, 0.3]} at={[0.16, 0.42, 0.16]} color="#c98d62" shadow={false} />
                <Box size={[0.03, 0.12, 0.3]} at={[0.16, 0.42, 0.42]} color="#dfe6ea" shadow={false} />
              </Static>
            </group>
          </group>
        ))}
    </group>
  );
}

// ── the juice stall ──────────────────────────────────────────────────────────

/** Customers, [x, z]: off the cart's left end as the camera sees it, side by side. Anyone in front of the cart hides it. */
const QUEUE: [number, number][] = [
  [-0.88, -0.46],
  [-1.2, -0.28],
  [-1.42, 0.02],
];
const SITTERS: { at: Vec3; turn: number }[] = [
  { at: [0.6, 0.04, 1.13], turn: 0 },
  { at: [-0.62, 0.04, 1.13], turn: 0 },
  { at: [1.08, 0.04, 1.13], turn: 0 },
];
const SHIRTS = ['#4f7fd1', '#f0ede2', '#d65a5a', '#3f9a7a', '#f0b84a', '#8a6ad1', '#e58fb0'];

/** A rope bed, the bench of every roadside stall. */
function Charpai({ at }: { at: Vec3 }) {
  return (
    <group position={at}>
      <Box size={[1.35, 0.05, 0.58]} at={[0, 0.19, 0]} color="#f0e2bd" />
      {[-0.31, 0.31].map((z) => (
        <Box key={z} size={[1.45, 0.08, 0.07]} at={[0, 0.17, z]} color={WOOD} />
      ))}
      {[-0.7, 0.7].map((x) => (
        <Box key={x} size={[0.07, 0.08, 0.62]} at={[x, 0.17, 0]} color={WOOD} />
      ))}
      {[-0.7, 0.7].flatMap((x) => [-0.31, 0.31].map((z) => <Cyl key={`${x}${z}`} r={0.045} h={0.32} at={[x, 0, z]} color="#7e4f28" low />))}
      {[-0.45, -0.15, 0.15, 0.45].map((x) => (
        <Box key={x} size={[0.05, 0.02, 0.56]} at={[x, 0.24, 0]} color="#d9483b" shadow={false} />
      ))}
    </group>
  );
}

/** Where the cart stands, and how much smaller than drawn it is, so that its counter comes up to people's chests. */
const CART: { at: Vec3; scale: number } = { at: [-0.1, 0.06, -1.0], scale: 0.62 };
/** The press on the cart: how far along it, and the height of its two rollers. The cane goes in between them. */
const PRESS = { x: 0.5, lower: 1.08, upper: 1.34, r: 0.12 };
const CANE_IN = (PRESS.lower + PRESS.upper) / 2;
/** Crushed cane drops off the end of the chute onto a heap beside the cart: how far along both are, and the bits in the air. */
const CHUTE_END = PRESS.x + 0.68;
const HEAP = 1.36;
const CHIPS = 6;
/** The stalks in the tray, side by side: [across, color]. Each is as long as the tray to begin with. */
const FEED: [number, string][] = [
  [-0.1, CANE[0]],
  [0, CANE[3]],
  [0.1, CANE[1]],
];
const STALK = 0.92;
const KNOTS = 4;
/** The tub of cane they come from, along the cart. */
const TUB_X = -1.23;
const ease = (x: number) => {
  const q = Math.max(0, Math.min(1, x));
  return q * q * (3 - 2 * q);
};

/** A glass of juice, the one size there is. */
function JuiceGlass({ at }: { at: Vec3 }) {
  return (
    <group position={at}>
      <Cyl r={0.055} h={0.02} color="#f2f7ee" low shadow={false} />
      <Cyl r={0.062} h={0.13} at={[0, 0.02, 0]} color={JUICE} low />
      <Cyl r={0.067} h={0.025} at={[0, 0.15, 0]} color="#f2f7ee" low shadow={false} />
    </group>
  );
}

/** A ribbed roller, end on to the front of the cart. */
function Roller() {
  return (
    <>
      <Cyl r={PRESS.r - 0.015} h={0.42} rot={[Math.PI / 2, 0, 0]} color="#8f9aa1" low center />
      {Array.from({ length: 8 }, (_, i) => (
        <group key={i} rotation={[0, 0, (i * Math.PI) / 4]}>
          <Box size={[0.04, 0.025, 0.42]} at={[0, PRESS.r - 0.025, 0]} color="#dde3e6" shadow={false} />
        </group>
      ))}
      <Cyl r={0.055} h={0.46} rot={[Math.PI / 2, 0, 0]} color="#f2c230" low center shadow={false} />
    </>
  );
}

/** Fresh cane juice from a cart: stalks lie in a tray and go between two rollers, turned by the big wheel behind them; the juice runs into a glass, the crushed cane drops onto a heap on the ground, and people drink it on rope beds in front. */
function JuiceStall({ accent, health }: ArchetypeProps) {
  const motion = useMotion();
  const upper = useRef<Group>(null);
  const lower = useRef<Group>(null);
  const chips = useRef<InstancedMesh>(null);
  const stalks = useRef<(Mesh | null)[]>([]);
  const knots = useRef<InstancedMesh>(null);
  const queue = useRef<(Group | null)[]>([]);
  const sitters = useRef<(Group | null)[]>([]);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = SUGAR.stall;
  useFrame(() => {
    if (on) {
      if (upper.current) upper.current.rotation.z = motion.t * 1.6;
      if (lower.current) lower.current.rotation.z = -motion.t * 1.6;
      // each stalk lifts out of the tub, tips over into the tray, and is drawn between the rollers until it is gone
      FEED.forEach(([z], k) => {
        const p = (motion.t * 0.12 + k / FEED.length) % 1;
        const up = ease(p / 0.12);
        const over = ease((p - 0.1) / 0.2);
        const gone = Math.max(0, (p - 0.3) / 0.7) * STALK;
        const left = Math.max(0.001, STALK - gone);
        const lean = (1 - over) * (Math.PI / 2);
        const x = over < 1 ? TUB_X + (PRESS.x - STALK / 2 - TUB_X) * over : PRESS.x - left / 2;
        const y = 0.56 + up * 0.94 + (CANE_IN - 1.5) * over;
        const c = stalks.current[k];
        if (c) {
          c.position.set(x, y, z);
          c.rotation.z = lean - Math.PI / 2;
          c.scale.set(0.04, left, 0.04);
        }
        for (let i = 0; i < KNOTS; i++) {
          // how far up the stalk from its middle; the ones already between the rollers are gone
          const along = 0.1 + i * 0.22 - STALK / 2 + gone / 2;
          const r = along < left / 2 - 0.02 ? 0.047 : 0.0001;
          dummy.position.set(x + Math.cos(lean) * along, y + Math.sin(lean) * along, z);
          dummy.rotation.set(0, 0, lean - Math.PI / 2);
          dummy.scale.set(r, 0.025, r);
          dummy.updateMatrix();
          knots.current?.setMatrixAt(k * KNOTS + i, dummy.matrix);
        }
      });
      if (knots.current) knots.current.instanceMatrix.needsUpdate = true;
      if (chips.current) {
        for (let i = 0; i < CHIPS; i++) {
          const q = (motion.t * 0.8 + i / CHIPS) % 1;
          dummy.position.set(CHUTE_END + (HEAP - CHUTE_END) * q, 0.84 - q * q * 0.6, Math.sin(i * 2.4) * 0.1);
          dummy.rotation.set(i, i * 2, q * 5);
          dummy.scale.set(0.11, 0.02, 0.04);
          dummy.updateMatrix();
          chips.current.setMatrixAt(i, dummy.matrix);
        }
        chips.current.instanceMatrix.needsUpdate = true;
      }
    }
    const n = on ? agentCount(motion, QUEUE.length, 1) : 0;
    queue.current.forEach((g, i) => {
      if (g) g.visible = i < n;
    });
    const seated = on ? agentCount(motion, SITTERS.length, 1) : 0;
    sitters.current.forEach((g, i) => {
      if (g) g.visible = i < seated;
    });
  });
  const cart = CART.at;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.06, d]} color="#d3c3a0" shadow={false} />
        <group position={cart} scale={CART.scale}>
          {/* the cart on its two big wheels */}
          <Box size={[1.9, 0.34, 0.8]} at={[0, 0.32, 0]} color={on ? accent : '#9a958a'} />
          <Box size={[2.0, 0.07, 0.9]} at={[0, 0.66, 0]} color={WOOD} />
          {[-0.55, 0.55].map((x) => (
            <group key={x} position={[x, 0.3, 0.5]}>
              <Cyl r={0.3} h={0.06} rot={[Math.PI / 2, 0, 0]} color="#5a3d26" center />
              <Cyl r={0.21} h={0.07} rot={[Math.PI / 2, 0, 0]} color="#e9c877" center shadow={false} />
              {/* the axle, from the cart out through the wheel */}
              <Cyl r={0.07} h={0.2} at={[0, 0, -0.05]} rot={[Math.PI / 2, 0, 0]} color="#5a3d26" low center shadow={false} />
            </group>
          ))}
          {/* a striped awning on two posts at the back, so it hides nothing */}
          {[-0.92, 0.92].map((x) => (
            <Box key={x} size={[0.07, 1.6, 0.07]} at={[x, 0.7, -0.36]} color={WOOD} />
          ))}
          {Array.from({ length: 8 }, (_, i) => (
            <Box key={i} size={[0.27, 0.05, 0.72]} at={[(i - 3.5) * 0.27, 2.2, -0.14]} rot={[0.28, 0, 0]} color={i % 2 ? '#ffffff' : on ? accent : '#9a958a'} />
          ))}
          {/* the press: a juice tray on four legs, its spout, and the post that carries the rollers */}
          {[-0.19, 0.19].flatMap((x) => [-0.17, 0.17].map((z) => <Box key={`${x}${z}`} size={[0.05, 0.2, 0.05]} at={[PRESS.x + x, 0.73, z]} color={STEEL_DARK} shadow={false} />))}
          <Box size={[0.46, 0.05, 0.46]} at={[PRESS.x, 0.92, 0]} color={STEEL} />
          <Box size={[0.13, 0.04, 0.14]} at={[PRESS.x, 0.92, 0.29]} color={STEEL} shadow={false} />
          <Box size={[0.12, PRESS.upper - 0.65, 0.05]} at={[PRESS.x, 0.73, -0.25]} color={STEEL_DARK} />
          {/* the tray the cane lies in, on its legs, and the chute that hangs out over the end of the cart */}
          <Box size={[0.68, 0.03, 0.36]} at={[PRESS.x - 0.51, CANE_IN - 0.07, 0]} color={WOOD} />
          {[-0.18, 0.18].map((z) => (
            <Box key={z} size={[0.68, 0.08, 0.03]} at={[PRESS.x - 0.51, CANE_IN - 0.07, z]} color="#7e4f28" shadow={false} />
          ))}
          {[-0.15, 0.15].map((z) => (
            <Box key={z} size={[0.05, CANE_IN - 0.8, 0.05]} at={[PRESS.x - 0.79, 0.73, z]} color="#7e4f28" />
          ))}
          <Box size={[0.64, 0.03, 0.34]} at={[PRESS.x + 0.4, 1.0, 0]} rot={[0, 0, -0.5]} color={STEEL} shadow={false} />
          {/* a tray of lemons: four side by side and one in the hollow between them */}
          <Box size={[0.36, 0.03, 0.36]} at={[-0.72, 0.73, -0.12]} color="#7e4f28" shadow={false} />
          {[-0.18, 0.18].flatMap((o) => [
            <Box key={`x${o}`} size={[0.03, 0.08, 0.39]} at={[-0.72 + o, 0.73, -0.12]} color="#7e4f28" shadow={false} />,
            <Box key={`z${o}`} size={[0.39, 0.08, 0.03]} at={[-0.72, 0.73, -0.12 + o]} color="#7e4f28" shadow={false} />,
          ])}
          {on && (
            <>
              {[-0.09, 0, 0.09].map((z) => (
                <Box key={z} size={[0.7, 0.02, 0.07]} at={[PRESS.x + 0.4, 1.035, z]} rot={[0, 0, -0.5]} color="#ead7a6" shadow={false} />
              ))}
              {/* the heap, with strips of cane lying on it */}
              <Cone r={0.36} h={0.3} at={[HEAP, 0, 0]} color={FIBRE} />
              {Array.from({ length: 26 }, (_, i) => {
                const out = 0.05 + 0.36 * Math.sqrt((i + 0.5) / 26);
                return (
                  <group key={i} position={[HEAP, 0, 0]} rotation={[0, i * 2.4, 0]}>
                    <Box size={[0.24, 0.022, 0.06]} at={[out, Math.max(0.02, 0.33 - out * 0.8), 0]} rot={[0, ((i * 7) % 5) * 0.4 - 0.8, out > 0.36 ? -0.1 : -0.55]} color={['#f0dfb0', '#c9ae72', '#e2cc94', '#b7c274'][i % 4]} shadow={i % 3 === 0} />
                  </group>
                );
              })}
              <Box size={[0.4, 0.015, 0.4]} at={[PRESS.x, 0.965, 0]} color={JUICE} glow={0.15} shadow={false} />
              <Box size={[0.08, 0.015, 0.14]} at={[PRESS.x, 0.955, 0.295]} color={JUICE} glow={0.15} shadow={false} />
              {/* one glass filling under the spout, the rest in a row */}
              <Cyl r={0.022} h={0.12} at={[PRESS.x, 0.84, 0.36]} color={JUICE} low shadow={false} />
              {[PRESS.x, -0.8, -0.6, -0.4, -0.2].map((x) => (
                <JuiceGlass key={x} at={[x, 0.73, x === PRESS.x ? 0.36 : 0.28]} />
              ))}
              {[[-0.075, 0, -0.075], [0.075, 0, -0.075], [-0.075, 0, 0.075], [0.075, 0, 0.075], [0, 0.106, 0]].map(([x, y, z], i) => (
                <Ball key={i} r={0.075} at={[-0.72 + x, 0.835 + y, -0.12 + z]} color="#f4d63c" shadow={false} />
              ))}
            </>
          )}
        </group>
        {/* cane for the day, stood in a tub beside the cart */}
        <group position={cart} scale={CART.scale}>
          <group position={[TUB_X, 0, -0.05]}>
            <Cyl r={0.19} h={0.36} color="#b9824c" low />
            <Cyl r={0.2} h={0.06} at={[0, 0.24, 0]} color="#7e4f28" low shadow={false} />
            {on &&
              Array.from({ length: 7 }, (_, i) => {
                const [a, k] = [i * 2.4, i ? 1 : 0];
                const point = (q: number): Vec3 => [Math.cos(a) * (0.09 + 0.11 * q) * k, 0.1 + (1.05 + (i % 3) * 0.12) * q, Math.sin(a) * (0.09 + 0.11 * q) * k];
                return (
                  <group key={i}>
                    <Rope from={point(0)} to={point(1)} r={0.045} color={CANE[i % CANE.length]} shadow />
                    {[0.42, 0.62, 0.82].map((q) => <Rope key={q} from={point(q + (i % 3) * 0.03)} to={point(q + (i % 3) * 0.03 + 0.025)} r={0.052} color={RING} />)}
                  </group>
                );
              })}
          </group>
        </group>
        <Charpai at={[-0.82, 0.06, 0.98]} />
        <Charpai at={[0.82, 0.06, 0.98]} />
      </Static>
      {on && (
        <group position={cart} scale={CART.scale}>
          {FEED.map(([z, paint], k) => (
            <mesh
              key={z}
              ref={(el) => {
                stalks.current[k] = el;
              }}
              geometry={GEO.cylLow}
              material={mat(paint)}
              rotation={[0, 0, Math.PI / 2]}
            />
          ))}
          <Many ref={knots} args={[GEO.cylLow, mat(RING), KNOTS * FEED.length]} frustumCulled={false} />
          <Many ref={chips} args={[GEO.box, mat('#ead7a6'), CHIPS]} frustumCulled={false} />
        </group>
      )}
      <group ref={upper} position={[cart[0] + PRESS.x * CART.scale, cart[1] + PRESS.upper * CART.scale, cart[2]]} scale={CART.scale}>
        <Static moving single>
          <Roller />
          {/* the big wheel, behind the press and clear of the counter */}
          <group position={[0, 0, -0.33]}>
            {Array.from({ length: 12 }, (_, i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI) / 6]}>
                <Box size={[0.2, 0.06, 0.06]} at={[0, 0.31, 0]} color="#e8463a" shadow={i % 2 === 0} />
              </group>
            ))}
            {[0, 1, 2].map((i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
                <Box size={[0.045, 0.66, 0.04]} at={[0, -0.33, 0]} color="#e8463a" shadow={false} />
              </group>
            ))}
            <Cyl r={0.05} h={0.2} at={[0, 0, 0.06]} rot={[Math.PI / 2, 0, 0]} color={STEEL} low center shadow={false} />
          </group>
        </Static>
      </group>
      <group ref={lower} position={[cart[0] + PRESS.x * CART.scale, cart[1] + PRESS.lower * CART.scale, cart[2]]} scale={CART.scale}>
        <Static moving single>
          <Roller />
        </Static>
      </group>
      {on && (
        <group position={[1.22, cart[1], cart[2] - 0.2]} rotation={[0, -Math.PI / 2, 0]}>
          <OfficeWorker shirt="#ffffff" hair="#ffffff" />
        </group>
      )}
      {QUEUE.map(([x, z], i) => (
        <group
          key={i}
          position={[x, 0.06, z]}
          rotation={[0, 2.5, 0]}
          ref={(el) => {
            queue.current[i] = el;
          }}
        >
          <OfficeWorker shirt={SHIRTS[i]} />
        </group>
      ))}
      {SITTERS.map(({ at: seat, turn }, i) => (
        <group
          key={i}
          position={seat}
          rotation={[0, turn, 0]}
          ref={(el) => {
            sitters.current[i] = el;
          }}
        >
          <OfficeWorker shirt={SHIRTS[i + 4]} legs={false} />
          <Static moving single cast={false}>
            {/* thighs resting on the bed's frame, shins hanging down in front of it, feet on the ground */}
            {[-0.065, 0.065].map((x) => (
              <group key={x} position={[x, 0, 0]}>
                <Box size={[0.105, 0.09, 0.27]} at={[0, 0.28, 0.135]} color="#2f3440" shadow={false} />
                <Box size={[0.1, 0.26, 0.075]} at={[0, 0.02, 0.24]} color="#2f3440" shadow={false} />
                <Box size={[0.1, 0.05, 0.13]} at={[0, 0.02, 0.265]} color="#1d2028" shadow={false} />
              </group>
            ))}
            <group position={[0.1, 0.37, 0.2]} scale={0.72}>
              <JuiceGlass at={[0, 0, 0]} />
            </group>
          </Static>
        </group>
      ))}
    </group>
  );
}
