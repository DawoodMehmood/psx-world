import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Object3D, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS, type Packs } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { FoodTruck, OfficeWorker, Workers, type Lane } from '../agents';
import { wobble } from '../calm';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Blob, Box, Cone, Cyl, GEO, mat, Roof, Rope, type Vec3 } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { COOKING, Pack, PACK_PAINT, packShape } from './packs';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { FOOD } from './siteFootprints';
import { BELT_Y, kitchenFloors, siloTall, spiralHeight, spiralTurns, SPIRAL_DROP } from './sitePlan';
import type { ArchetypeProps } from './types';

/*
 * Food plant on the shared plan (see shared.tsx): origin at the lot's back
 * corner, rows growing toward the camera. The work runs from left to right:
 *
 *   front row       what it cooks with (the larder), then pallets of cartons
 *                   next to the trucks; all low, so the pots and belt show
 *   in front        the pots, stirred and steaming; past the kitchen, the belt
 *                   from the spiral's foot through the packer
 *   back edge       silos, the kitchen that fills the packs, a glass lift that
 *                   takes them up, the cooling spiral they wind down, the cold
 *                   store (level 6) and the packing hall (level 2)
 *
 * Behind them come more halls, the plant's own field (tier 2) and a terrace
 * where people eat (tier 3).
 *
 * Activity sets the paddles, the steam, the packs, the diners, the lit windows
 * and how many trucks move. Decline shuts the newest halls and bays; a
 * struggling plant keeps one pot going, with unsold cartons under sheets, a
 * bare field, a closed terrace and weeds.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a food site. */
const TALL_SPIRAL = 0;
const COLD_STORE = 1;
const GREENHOUSE = 2;

const HALL_SLOT = [0, 1, 3];
const WALL = '#f5f1e6';
const TILES = '#a9cfd2';
const STEEL = '#cdd6da';
const STEEL_DARK = '#8f9ba1';
const SLATE = '#6f6a70';
const IDLE = '#b4b0a8';
const CONCRETE = '#bdb5a6';
const WOOD = '#a37444';
const LEAF = '#4f9d3f';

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

const hallSlot = (index: number, crane: [number, number]): SlotDesign => {
  const { at, w, d, h } = FOOD.halls[index];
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
  hallSlot(0, [8.3, 2.95]),
  hallSlot(1, [5.1, 7.2]),
  {
    at: [FOOD.field.at[0], FOOD.field.at[1]],
    w: FOOD.field.w,
    d: FOOD.field.d,
    h: 0.7,
    crane: [4.75, 9.5],
    built: (p) => <Field {...p} />,
    partial: () => (
      <group position={[FOOD.field.at[0], 0, FOOD.field.at[1]]}>
        <Static>
          <Soil />
        </Static>
      </group>
    ),
  },
  hallSlot(2, [5.95, 10.3]),
  {
    at: [FOOD.terrace.at[0], FOOD.terrace.at[1]],
    w: FOOD.terrace.w,
    d: FOOD.terrace.d,
    h: 1.2,
    crane: [5.95, 13.4],
    built: (p) => <Terrace {...p} />,
    partial: () => (
      <group position={[FOOD.terrace.at[0], 0, FOOD.terrace.at[1]]}>
        <Static>
          <Box size={[FOOD.terrace.w, 0.06, FOOD.terrace.d]} color={CONCRETE} shadow={false} />
          {[-1.2, 1.2].map((x) => (
            <Box key={x} size={[1.5, 0.5, 0.7]} at={[x, 0.06, -1.1]} color={WOOD} />
          ))}
        </Static>
      </group>
    ),
  },
  {
    at: [FOOD.pallets[1].at[0], FOOD.pallets[1].at[1]],
    w: FOOD.pallets[1].w,
    d: FOOD.pallets[1].d,
    h: 0.7,
    crane: [10.95, 12.3],
    built: (p) => <Pallets index={1} {...p} />,
    partial: () => <PalletBase index={1} />,
  },
];

export function FoodPlant(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier, packs = 'milk' } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { spiral, cold, kitchen } = FOOD;
  const tall = upgradeDone(props, TALL_SPIRAL);
  const floors = kitchenFloors(scale);
  const roof = kitchenHeight(floors);
  return (
    <group>
      <Silos height={siloTall(scale)} accent={accent} />
      <Pots packs={packs} accent={accent} cooking={h <= 0 ? 1 : 3} />
      <Kitchen floors={floors} accent={accent} seed={seed} greenhouse={upgradeDone(props, GREENHOUSE)} />
      <Lift top={spiralHeight(scale, tall)} accent={accent} />
      <Spiral turns={spiralTurns(scale, tall)} accent={accent} />
      <Belt accent={accent} />
      <Riders turns={spiralTurns(scale, tall)} packs={packs} accent={accent} />
      {upgradeDone(props, COLD_STORE) && <ColdStore accent={accent} />}
      <Larder packs={packs} accent={accent} />
      <Pallets index={0} {...props} />

      <UpgradeSite state={props.upgrades[TALL_SPIRAL]} at={[spiral.at[0], spiral.at[1]]} w={2.1} d={2.1} h={spiralHeight(scale, true) + 0.4} />
      <UpgradeSite state={props.upgrades[COLD_STORE]} at={[cold.at[0], cold.at[1]]} w={cold.w} d={cold.d} h={2.4} />
      <UpgradeSite state={props.upgrades[GREENHOUSE]} at={[kitchen.at[0], kitchen.at[1]]} w={kitchen.w} d={kitchen.d} h={roof + 1.1} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => <FoodTruck cab={i % 2 === 0 ? accent : '#f4f4f2'} accent={accent} packs={packs} />} />

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.food[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── the cooking ──────────────────────────────────────────────────────────────

/** Two steel silos of what comes in by the truckload, taller for a bigger company. */
function Silos({ height, accent }: { height: number; accent: string }) {
  const { x, z, r } = FOOD.silos;
  return (
    <Static>
      {x.map((sx, i) => {
        const h = height - i * 0.3;
        return (
          <group key={sx} position={[sx, 0, z]}>
            <Cyl r={r} h={0.16} color={CONCRETE} />
            <Cyl r={r - 0.03} h={h} at={[0, 0.16, 0]} color={STEEL} />
            {Array.from({ length: Math.floor(h / 0.6) }, (_, k) => (
              <Cyl key={k} r={r - 0.01} h={0.05} at={[0, 0.6 + k * 0.6, 0]} color={STEEL_DARK} shadow={false} />
            ))}
            <Cyl r={r} h={0.2} at={[0, h - 0.18, 0]} color={accent} shadow={false} />
            <Cone r={r + 0.02} h={0.32} at={[0, h + 0.16, 0]} color={STEEL_DARK} />
          </group>
        );
      })}
    </Static>
  );
}

const POT_H = 0.62;
const POT_Y = 0.12;
const PUFFS = 4;

/** Three steel pots on burners, fed from the silos and piped into the kitchen. The paddles and the steam follow the work. */
function Pots({ packs, accent, cooking }: { packs: Packs; accent: string; cooking: number }) {
  const motion = useMotion();
  const { x, z, r } = FOOD.pots;
  const { silos, kitchen } = FOOD;
  const paddles = useRef<(Group | null)[]>([]);
  const steam = useRef<InstancedMesh>(null);
  const top = POT_Y + POT_H;
  const wall = kitchen.at[1] + kitchen.d / 2;
  useFrame(() => {
    paddles.current.forEach((g, i) => {
      if (g) g.rotation.y = motion.t * (1.6 + i * 0.25);
    });
    const m = steam.current;
    if (!m) return;
    const amount = 0.55 + motion.intensity * 0.6;
    for (let i = 0; i < cooking * PUFFS; i++) {
      const pot = i % cooking;
      const p = (motion.t * 0.22 + i / PUFFS + pot * 0.31) % 1;
      dummy.rotation.set(0, i, 0);
      dummy.position.set(x[pot] + Math.sin(i * 2.4) * 0.14 + p * 0.25, top + 0.15 + p * 1.15 * amount, z + Math.cos(i * 2.4) * 0.12 - p * 0.15);
      dummy.scale.setScalar(Math.max(0.001, (0.1 + p * 0.15) * amount * Math.sin(Math.PI * Math.min(1, 0.12 + p * 0.88))));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        {x.map((px, i) => (
          <group key={px} position={[px, 0, z]}>
            <Cyl r={r - 0.06} h={POT_Y} color="#4c4a4d" />
            <Cyl r={r - 0.1} h={0.05} at={[0, POT_Y - 0.03, 0]} color={i < cooking ? '#ff9a2e' : '#5d5a5a'} glow={i < cooking ? 0.7 : 0} shadow={false} />
            <Cyl r={r - 0.03} h={POT_H} at={[0, POT_Y, 0]} color={STEEL} />
            <Cyl r={r} h={0.07} at={[0, top - 0.06, 0]} color={STEEL_DARK} />
            <Cyl r={r - 0.01} h={0.1} at={[0, POT_Y + 0.22, 0]} color={accent} shadow={false} />
            <Cyl r={r - 0.07} h={0.02} at={[0, top + 0.005, 0]} color={i < cooking ? COOKING[packs] : '#6b6660'} shadow={false} />
          </group>
        ))}
        {/* from the silos, along behind the pots, and down into each */}
        {silos.x.map((sx) => (
          <Cyl key={sx} r={0.06} h={0.72} at={[sx, 1.08, 2.16]} rot={[Math.PI / 2, 0, 0]} color={STEEL_DARK} low center />
        ))}
        <Cyl r={0.07} h={x[2] - silos.x[0] + 0.14} at={[(x[2] + silos.x[0]) / 2, 1.08, 2.52]} rot={[0, 0, Math.PI / 2]} color={STEEL_DARK} low center />
        {x.map((px) => (
          <group key={px}>
            <Cyl r={0.05} h={0.96} at={[px, 1.08, 3.0]} rot={[Math.PI / 2, 0, 0]} color={STEEL_DARK} low center shadow={false} />
            <Cyl r={0.05} h={0.3} at={[px, 0.82, z - 0.24]} color={STEEL_DARK} low shadow={false} />
          </group>
        ))}
        {/* what is cooked runs back into the kitchen to be filled */}
        <Cyl r={0.07} h={x[2] - x[0]} at={[(x[0] + x[2]) / 2, 0.24, z - r - 0.06]} rot={[0, 0, Math.PI / 2]} color={accent} low center />
        <Cyl r={0.07} h={z - r - wall} at={[x[2], 0.24, (wall + z - r) / 2]} rot={[Math.PI / 2, 0, 0]} color={accent} low center />
      </Static>
      {x.map((px, i) =>
        i < cooking ? (
          <group
            key={px}
            position={[px, top, z]}
            ref={(el) => {
              paddles.current[i] = el;
            }}
          >
            <Static moving single>
              <Cyl r={0.03} h={0.36} color={WOOD} low />
              <Box size={[0.62, 0.05, 0.08]} at={[0, 0.02, 0]} color={WOOD} />
            </Static>
          </group>
        ) : null,
      )}
      <instancedMesh key={cooking} ref={steam} args={[GEO.blob, mat('#fbfbf8', 0.12), cooking * PUFFS]} frustumCulled={false} />
    </>
  );
}

const FLOOR_H = 0.85;
const kitchenHeight = (floors: number) => 0.3 + floors * FLOOR_H;

/** The kitchen, always there and never shut: white walls on a tiled base, one floor more for each step of size. */
function Kitchen({ floors, accent, seed, greenhouse }: { floors: number; accent: string; seed: number; greenhouse: boolean }) {
  const { at, w, d } = FOOD.kitchen;
  const h = kitchenHeight(floors);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={WALL} />
        <Box size={[w + 0.05, 0.34, d + 0.05]} color={TILES} shadow={false} />
        {Array.from({ length: floors - 1 }, (_, i) => (
          <Box key={i} size={[w + 0.04, 0.05, d + 0.04]} at={[0, 0.26 + (i + 1) * FLOOR_H, 0]} color={TILES} shadow={false} />
        ))}
        <Box size={[w + 0.12, 0.14, d + 0.12]} at={[0, h - 0.04, 0]} color={accent} />
        <Box size={[w - 0.05, 0.03, d - 0.05]} at={[0, h + 0.1, 0]} color={SLATE} shadow={false} />
        {greenhouse ? (
          <Greenhouse y={h + 0.12} />
        ) : (
          [-0.4, 0.4].map((x) => (
            <group key={x} position={[x, h + 0.12, -0.2]}>
              <Cyl r={0.17} h={0.3} color={STEEL} />
              <Cone r={0.27} h={0.18} at={[0, 0.34, 0]} color={STEEL_DARK} />
            </group>
          ))
        )}
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={w} d={d} floors={floors} floorHeight={FLOOR_H} baseHeight={0.42} cols={3} seed={seed} />
    </group>
  );
}

/** The level-10 upgrade: a greenhouse on the kitchen roof, where the cooks grow herbs and try new recipes. */
function Greenhouse({ y }: { y: number }) {
  const { w: kw, d: kd } = FOOD.kitchen;
  const [w, d] = [kw - 0.3, kd - 0.3];
  return (
    <group position={[0, y, 0]}>
      <Box size={[w, 0.2, d]} color={WOOD} />
      <Box size={[w - 0.04, 0.36, d - 0.04]} at={[0, 0.2, 0]} color="#8cc873" />
      <Roof w={w} d={d} h={0.5} at={[0, 0.62, 0]} color="#bfe6e2" />
      <Roof w={w * 0.7} d={d + 0.02} h={0.32} at={[0, 0.64, 0]} color="#8cc873" />
      {[-0.5, -1 / 6, 1 / 6, 0.5].map((k) => (
        <group key={k}>
          <Box size={[0.05, 0.46, 0.05]} at={[k * w, 0.18, d / 2]} color="#ffffff" shadow={false} />
          <Box size={[0.05, 0.46, 0.05]} at={[w / 2, 0.18, k * d]} color="#ffffff" shadow={false} />
        </group>
      ))}
      <Box size={[w + 0.06, 0.05, d + 0.06]} at={[0, 0.6, 0]} color="#ffffff" />
      {[
        [-0.5, '#e0463a'],
        [0.02, '#f6c93a'],
        [0.5, '#e0463a'],
      ].map(([x, c]) => (
        <Ball key={x} r={0.07} at={[x as number, 0.4, d / 2]} color={c as string} shadow={false} />
      ))}
    </group>
  );
}

// ── the spiral ───────────────────────────────────────────────────────────────

const [CX, CZ] = FOOD.spiral.at;
const R = FOOD.spiral.belt;
const FOOT_X = CX + R;

/** The glass lift against the kitchen's side: full packs ride up to the top of the spiral and cross to it. */
function Lift({ top, accent }: { top: number; accent: string }) {
  const { at, w } = FOOD.lift;
  const h = top + 0.55;
  const edge = w / 2 - 0.04;
  const bands = Math.max(3, Math.round(h / 0.9));
  return (
    <Static>
      <group position={[at[0], 0, at[1]]}>
        <Box size={[w, 0.24, w]} color={CONCRETE} />
        {/* dark inside, so the packs stand out */}
        <Box size={[0.05, h - 0.1, w - 0.06]} at={[-edge, 0.1, 0]} color="#54636b" />
        <Box size={[w - 0.06, h - 0.1, 0.05]} at={[0, 0.1, -edge]} color="#61727a" />
        {[
          [edge, edge],
          [edge, -edge],
          [-edge, edge],
        ].map(([x, z]) => (
          <Box key={`${x}${z}`} size={[0.07, h, 0.07]} at={[x, 0, z]} color={STEEL} />
        ))}
        {Array.from({ length: bands - 1 }, (_, i) => (
          <group key={i} position={[0, ((i + 1) * h) / bands, 0]}>
            <Box size={[w - 0.04, 0.04, 0.04]} at={[0, 0, edge]} color={STEEL} shadow={false} />
            <Box size={[0.04, 0.04, w - 0.04]} at={[edge, 0, 0]} color={STEEL} shadow={false} />
          </group>
        ))}
        <Box size={[w + 0.1, 0.16, w + 0.1]} at={[0, h, 0]} color={accent} />
      </group>
      {/* the bridge across to the spiral */}
      <Box size={[CX - R - at[0] + 0.12, 0.07, FOOD.belt.w]} at={[(CX - R + at[0]) / 2 + 0.06, top - 0.07, CZ]} color="#5b6167" />
    </Static>
  );
}

const STEPS = 20;

/** The belt of the spiral as one ramp: its top, its two edges and its underside. */
function ramp(turns: number): BufferGeometry {
  const at: number[] = [];
  const [inner, outer] = [R - FOOD.belt.w / 2, R + FOOD.belt.w / 2];
  const n = Math.round((turns - 0.5) * STEPS);
  const edge = (i: number, r: number, drop: number): Vec3 => {
    const a = Math.PI + (i / STEPS) * Math.PI * 2;
    return [Math.cos(a) * r, BELT_Y + (turns - 0.5 - i / STEPS) * SPIRAL_DROP - drop, Math.sin(a) * r];
  };
  const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) => at.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    const T = 0.08;
    quad(edge(i, inner, 0), edge(i + 1, inner, 0), edge(i + 1, outer, 0), edge(i, outer, 0));
    quad(edge(i, outer, 0), edge(i + 1, outer, 0), edge(i + 1, outer, T), edge(i, outer, T));
    quad(edge(i, inner, T), edge(i + 1, inner, T), edge(i + 1, inner, 0), edge(i, inner, 0));
    quad(edge(i, outer, T), edge(i + 1, outer, T), edge(i + 1, inner, T), edge(i, inner, T));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.computeVertexNormals();
  return g;
}

/** The cooling spiral: a belt that winds down round a post, open on all sides so the packs can be seen going round. */
function Spiral({ turns, accent }: { turns: number; accent: string }) {
  const belt = useMemo(() => ramp(turns), [turns]);
  useEffect(() => () => belt.dispose(), [belt]);
  const top = BELT_Y + (turns - 0.5) * SPIRAL_DROP;
  const h = top + 0.62;
  const posts = [0, 1, 2, 3].map((i) => Math.PI / 4 + (i * Math.PI) / 2).filter((_, i) => i !== 0);
  return (
    <group position={[CX, 0, CZ]}>
      <Static>
        <Cyl r={1.0} h={0.12} color={CONCRETE} />
        <Cyl r={0.17} h={h} color={STEEL} />
        {/* none on the corner that faces the camera */}
        {posts.map((a) => (
          <Cyl key={a} r={0.045} h={h} at={[Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95]} color={STEEL_DARK} low />
        ))}
        {Array.from({ length: turns * 2 - 1 }, (_, i) => {
          const y = top - 0.13 - (i * SPIRAL_DROP) / 2;
          return <Box key={i} size={[R, 0.05, 0.07]} at={[((i % 2 ? 1 : -1) * R) / 2, y - 0.02, 0]} color={STEEL_DARK} shadow={false} />;
        })}
        <mesh geometry={belt} material={mat('#5b6167')} castShadow receiveShadow />
        <Cyl r={1.0} h={0.1} at={[0, h, 0]} color={SLATE} />
        <Cyl r={1.04} h={0.06} at={[0, h - 0.02, 0]} color={accent} shadow={false} />
        <Cone r={0.8} h={0.3} at={[0, h + 0.1, 0]} color={SLATE} />
      </Static>
    </group>
  );
}

/** From the spiral's foot to the front, then along it: through the packer, and into the machine that stacks the pallets. */
function Belt({ accent }: { accent: string }) {
  const { z, packer, end, w } = FOOD.belt;
  const leg = (x: number, lz: number) => <Box key={`${x}${lz}`} size={[0.06, BELT_Y - 0.08, 0.06]} at={[x, 0, lz]} color={STEEL_DARK} shadow={false} />;
  return (
    <Static>
      <Box size={[w, 0.08, z - CZ + w / 2]} at={[FOOT_X, BELT_Y - 0.08, (z + w / 2 + CZ) / 2]} color="#5b6167" />
      <Box size={[end - FOOT_X, 0.08, w]} at={[(end + FOOT_X) / 2, BELT_Y - 0.081, z]} color="#5b6167" />
      <Box size={[end - FOOT_X, 0.05, 0.03]} at={[(end + FOOT_X) / 2, BELT_Y - 0.06, z + w / 2 + 0.01]} color={accent} shadow={false} />
      {[7.35, 9.3].flatMap((x) => [leg(x, z - 0.14), leg(x, z + 0.14)])}
      {leg(FOOT_X, z + 0.1)}
      {/* the packer: packs go in on the left and cartons come out on the right */}
      <Box size={[0.86, 0.94, 0.72]} at={[packer, 0, z]} color={WALL} />
      <Box size={[0.92, 0.1, 0.78]} at={[packer, 0.94, z]} color={accent} />
      <Box size={[0.88, 0.36, 0.42]} at={[packer, BELT_Y - 0.02, z]} color="#3d474d" shadow={false} />
      <Box size={[0.46, 0.26, 0.03]} at={[packer - 0.08, 0.52, z + 0.36]} color="#bfe3ee" shadow={false} />
      <Ball r={0.06} at={[packer + 0.3, 0.68, z + 0.37]} color="#58c26a" glow={0.5} shadow={false} />
      <Cyl r={0.03} h={0.24} at={[packer + 0.3, 1.04, z - 0.2]} color={STEEL_DARK} low shadow={false} />
      <Ball r={0.07} at={[packer + 0.3, 1.32, z - 0.2]} color="#ffb52e" glow={0.6} shadow={false} />
      {/* the stacker at the end */}
      <Box size={[0.62, 0.86, 0.72]} at={[end, 0, z]} color={accent} />
      <Box size={[0.68, 0.08, 0.78]} at={[end, 0.86, z]} color={WALL} />
      <Box size={[0.03, 0.34, 0.4]} at={[end - 0.31, BELT_Y - 0.02, z]} color="#3d474d" shadow={false} />
      <Box size={[0.4, 0.4, 0.03]} at={[end, 0.12, z + 0.36]} color="#3d474d" shadow={false} />
    </Static>
  );
}

/** How fast packs move, and how far apart they and the cartons are. */
const PACK_SPEED = 0.5;
const PACK_GAP = 0.36;
const CARTON_GAP = 0.56;
const TILT = Math.atan2(SPIRAL_DROP, Math.PI * 2 * R);

/** Where a pack is after `along` from the bottom of the lift: x, y, z and the way it faces. */
export function packPath(turns: number) {
  const { at } = FOOD.lift;
  const { z, packer } = FOOD.belt;
  const top = BELT_Y + (turns - 0.5) * SPIRAL_DROP;
  const rise = top - 0.3;
  const across = CX - R - at[0];
  const sweep = (turns - 0.5) * Math.PI * 2;
  const wind = (sweep * R) / Math.cos(TILT);
  const out = z - CZ;
  const total = rise + across + wind + out + packer - FOOT_X;
  const spot = (along: number): [number, number, number, number] => {
    let s = along;
    if (s < rise) return [at[0], 0.3 + s, CZ, 0];
    if ((s -= rise) < across) return [at[0] + s, top, CZ, 0];
    if ((s -= across) < wind) {
      const a = Math.PI + (s / wind) * sweep;
      return [CX + Math.cos(a) * R, top - (s / wind) * (top - BELT_Y), CZ + Math.sin(a) * R, -a];
    }
    if ((s -= wind) < out) return [FOOT_X, BELT_Y, CZ + s, 0];
    return [FOOT_X + s - out, BELT_Y, z, 0];
  };
  return { total, spot };
}

/** The packs, all the way from the lift to the packer, and the cartons from there to the end. */
function Riders({ turns, packs, accent }: { turns: number; packs: Packs; accent: string }) {
  const motion = useMotion();
  const packed = useRef<InstancedMesh>(null);
  const boxed = useRef<InstancedMesh>(null);
  const path = useMemo(() => packPath(turns), [turns]);
  const shapes = useMemo(() => [packShape(packs, accent), packShape('carton', accent)], [packs, accent]);
  useEffect(() => () => shapes.forEach((g) => g.dispose()), [shapes]);
  const { packer, end, z } = FOOD.belt;
  const n = Math.floor(path.total / PACK_GAP);
  const run = end - packer;
  const cartons = Math.floor(run / CARTON_GAP);
  useFrame(() => {
    const moved = motion.t * PACK_SPEED;
    for (let i = 0; i < n; i++) {
      const [x, y, pz, turn] = path.spot((moved + (i * path.total) / n) % path.total);
      dummy.position.set(x, y, pz);
      dummy.rotation.set(0, turn, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      packed.current?.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < cartons; i++) {
      dummy.position.set(packer + ((moved * 0.6 + (i * run) / cartons) % run), BELT_Y, z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      boxed.current?.setMatrixAt(i, dummy.matrix);
    }
    for (const m of [packed.current, boxed.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh key={`p${n}${packs}`} ref={packed} args={[shapes[0], PACK_PAINT, n]} frustumCulled={false} />
      <instancedMesh key="c" ref={boxed} args={[shapes[1], PACK_PAINT, cartons]} frustumCulled={false} castShadow />
    </>
  );
}

// ── the other buildings ──────────────────────────────────────────────────────

/** The level-6 upgrade: a windowless cold store, with a snowflake on the front and its fans turning on the roof. */
function ColdStore({ accent }: { accent: string }) {
  const motion = useMotion();
  const fans = useRef<(Group | null)[]>([]);
  useFrame(() => {
    fans.current.forEach((g) => {
      if (g) g.rotation.y = motion.t * 5;
    });
  });
  const { at, w, d } = FOOD.cold;
  const h = 2.1;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color="#e6f1f5" />
        <Box size={[w + 0.04, 0.2, d + 0.04]} color="#7fb6cf" shadow={false} />
        {[-0.4, 0, 0.4].map((k) => (
          <Box key={k} size={[0.03, h - 0.3, d]} at={[w / 2, 0.2, k * d * 0.4]} color="#bcd6e0" shadow={false} />
        ))}
        <Box size={[w + 0.08, 0.12, d + 0.08]} at={[0, h - 0.02, 0]} color={accent} />
        <Box size={[w - 0.04, 0.03, d - 0.04]} at={[0, h + 0.1, 0]} color={SLATE} shadow={false} />
        <Box size={[0.94, 0.94, 0.04]} at={[0, 0.94, d / 2 + 0.02]} color="#3f8fc0" shadow={false} />
        {[0, 1, 2].map((i) => (
          <group key={i} position={[0, 1.41, d / 2 + 0.05]} rotation={[0, 0, (i * Math.PI) / 3]}>
            <Box size={[0.07, 0.76, 0.04]} at={[0, -0.38, 0]} color="#ffffff" shadow={false} />
            {[-1, 1].flatMap((side) =>
              [-1, 1].map((lean) => <Box key={`${side}${lean}`} size={[0.05, 0.17, 0.04]} at={[lean * 0.055, side * 0.25 - 0.085 + side * 0.03, 0]} rot={[0, 0, -lean * side * 0.75]} color="#ffffff" shadow={false} />),
            )}
          </group>
        ))}
        {[-0.5, 0.5].map((z) => (
          <group key={z} position={[0, h + 0.12, z]}>
            <Box size={[0.94, 0.26, 0.86]} color={STEEL} />
            <Cyl r={0.36} h={0.02} at={[0, 0.26, 0]} color="#3d474d" shadow={false} />
          </group>
        ))}
      </Static>
      {[-0.5, 0.5].map((z, i) => (
        <group
          key={z}
          position={[0, h + 0.41, z]}
          ref={(el) => {
            fans.current[i] = el;
          }}
        >
          <Static moving single>
            <Box size={[0.64, 0.03, 0.13]} color="#eef3f5" />
            <Box size={[0.13, 0.03, 0.64]} color="#eef3f5" />
          </Static>
        </group>
      ))}
    </group>
  );
}

/** How high an arch of a hall's roof is, for its width. */
const VAULT = 0.32;

/** A packing hall under arched roofs. The newest are shut down first when health falls; the kitchen counts first and never shuts. */
function Hall({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const { at, w, d, h, vaults } = FOOD.halls[index];
  const built = 1 + HALL_SLOT.filter((s) => isBuilt(slots as SlotState[], s)).length;
  const running = index + 1 < runningCount(HEALTH.indexOf(health), built);
  const step = w / vaults;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={running ? WALL : IDLE} />
        <Box size={[w + 0.04, 0.22, d + 0.04]} color={running ? TILES : '#96938d'} shadow={false} />
        {Array.from({ length: vaults }, (_, i) => (
          // an arch on the wall: a colored roof, and an end wall set in it that carries the shed's own wall up
          <group key={i} position={[-w / 2 + step * (i + 0.5), h - 0.01, 0]}>
            <mesh geometry={GEO.arch} material={mat(running ? accent : '#84878a')} scale={[step / 2, VAULT * step, d + 0.08]} castShadow receiveShadow />
            <mesh geometry={GEO.arch} material={mat(running ? WALL : IDLE)} scale={[step / 2 - 0.09, VAULT * step - 0.08, d + 0.12]} receiveShadow />
          </group>
        ))}
        {!running && (
          <group position={[-w / 2 + 0.5, 0, d / 2 + 0.12]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={w} d={d} floors={1} floorHeight={h * 0.7} baseHeight={h * 0.34} cols={vaults} seed={seed + index + 1} closed={!running} />
    </group>
  );
}

// ── the yard ─────────────────────────────────────────────────────────────────

/** What fills the larder's crates: two kinds of produce for each kind of pack. */
const PRODUCE: Record<Packs, [string, string]> = { milk: ['#f6e3a1', '#f6e3a1'], snacks: ['#c98a45', '#f1d7a0'], jars: ['#e0463a', '#4f9d3f'], drinks: ['#f08a24', '#d8432f'], oil: ['#f2c12e', '#3f3329'] };

/** What the plant cooks with, in front of the pots and lower than they are: crates of produce, or churns of milk and hay. */
function Larder({ packs, accent }: { packs: Packs; accent: string }) {
  const { at, w, d } = FOOD.larder;
  const crate = (x: number, y: number, z: number, color: string) => (
    <group key={`${x}${y}${z}`} position={[x, y, z]}>
      <Box size={[0.56, 0.2, 0.44]} color={WOOD} />
      <Box size={[0.48, 0.03, 0.36]} at={[0, 0.19, 0]} color={color} shadow={false} />
      {[-0.15, 0, 0.15].flatMap((bx) => [-0.09, 0.09].map((bz) => <Blob key={`${bx}${bz}`} size={[0.09, 0.08, 0.09]} at={[bx, 0.23, bz]} color={color} shadow={false} />))}
    </group>
  );
  const churn = (x: number, z: number) => (
    <group key={`${x}${z}`} position={[x, 0.05, z]}>
      <Cyl r={0.17} h={0.34} color={STEEL} low />
      <Cyl r={0.175} h={0.07} at={[0, 0.1, 0]} color={accent} low shadow={false} />
      <Cyl r={0.1} h={0.1} at={[0, 0.34, 0]} color={STEEL_DARK} low />
      <Cyl r={0.13} h={0.05} at={[0, 0.44, 0]} color={STEEL} low shadow={false} />
    </group>
  );
  const [a, b] = PRODUCE[packs];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#c8bda8" shadow={false} />
        {packs === 'milk' ? (
          <>
            {[-1.8, -1.38, -0.96, -0.54, -0.12].flatMap((x, i) => [-0.24, 0.22].map((z) => churn(x + (z > 0 ? 0.08 : 0), z + (i % 2) * 0.03)))}
            {[0.75, 1.55].flatMap((x) => [-0.27, 0.27].map((z) => <Box key={`${x}${z}`} size={[0.66, 0.3, 0.42]} at={[x, 0.05, z]} color="#e8c65a" />))}
            {[0.75, 1.55].flatMap((x) => [-0.27, 0.27].flatMap((z) => [-0.16, 0.16].map((s) => <Box key={`${x}${z}${s}`} size={[0.04, 0.31, 0.43]} at={[x + s, 0.05, z]} color="#b98a34" shadow={false} />)))}
          </>
        ) : (
          <>
            {[-1.76, -1.1, -0.44, 0.22].flatMap((x, i) => [-0.27, 0.27].map((z) => crate(x, 0.05, z, (i + (z > 0 ? 1 : 0)) % 2 ? b : a)))}
            {/* sacks beside them */}
            {[0.85, 1.32, 1.78].flatMap((x) => [-0.24, 0.24].map((z) => <Box key={`${x}${z}`} size={[0.4, 0.2, 0.42]} at={[x, 0.05, z]} color="#efe4c6" rounded={0.07} />))}
            {[1.08, 1.55].map((x) => (
              <Box key={x} size={[0.4, 0.2, 0.42]} at={[x, 0.24, -0.12]} color="#e6d8b4" rounded={0.07} />
            ))}
          </>
        )}
      </Static>
    </group>
  );
}

function PalletBase({ index }: { index: number }) {
  const { at, w, d } = FOOD.pallets[index];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#c8bda8" shadow={false} />
        {PALLETS.map((x) => (
          <Box key={x} size={[0.98, 0.08, 1.0]} at={[(x * w) / 4.8, 0.05, 0]} color={WOOD} shadow={false} />
        ))}
      </Static>
    </group>
  );
}

const PALLETS = [-1.8, -0.6, 0.6, 1.8];
/** Cartons on a pallet, three by three on the ground and fewer on top: [across, layer, deep]. */
const PILE: [number, number, number][] = [
  ...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((k): [number, number, number] => [i, 0, k])),
  [-1, 1, -1],
  [0, 1, -1],
  [1, 1, -1],
  [-1, 1, 0],
];

/** Finished cartons, and one pallet of open crates that shows the packs. A struggling company can't sell them, so they lie under sheets. */
function Pallets({ index, accent, seed, health, packs = 'milk' }: ArchetypeProps & { index: number }) {
  const { at, w } = FOOD.pallets[index];
  const unsold = HEALTH.indexOf(health) <= 0;
  const shown = (seed + index) % 3;
  return (
    <>
      <PalletBase index={index} />
      <group position={[at[0], 0.13, at[1]]}>
        <Static>
          {PALLETS.map((x, p) => (
            <group key={x} position={[(x * w) / 4.8, 0, 0]}>
              {unsold ? (
                <>
                  <Box size={[0.94, 0.27, 0.96]} color="#b5b0a2" rounded={0.06} />
                  <Box size={[0.86, 0.22, 0.36]} at={[0, 0.25, -0.28]} color="#bdb8aa" rounded={0.06} />
                </>
              ) : p === shown ? (
                [-0.25, 0.25].flatMap((z) => [
                  <Box key={`c${z}`} size={[0.94, 0.12, 0.46]} at={[0, 0, z]} color={accent} />,
                  ...[-0.3, 0, 0.3].flatMap((px) => [-0.1, 0.1].map((dz) => <Pack key={`${px}${z}${dz}`} kind={packs} accent={accent} at={[px, 0.09, z + dz]} />)),
                ])
              ) : (
                PILE.filter(([, layer], i) => !layer || (i + p + seed) % 4 !== 0).map(([i, layer, k]) => <Pack key={`${i}${layer}${k}`} kind="carton" accent={accent} at={[i * 0.31, layer * 0.245, k * 0.31]} rotY={(i + k) % 2 ? Math.PI / 2 : 0} />)
              )}
            </group>
          ))}
        </Static>
      </group>
    </>
  );
}

// ── the field and the terrace ────────────────────────────────────────────────

const ROWS = [-1.15, -0.58, 0, 0.58, 1.15];

function Soil({ grass = false }: { grass?: boolean }) {
  const { w, d } = FOOD.field;
  return (
    <>
      <Box size={[w, 0.06, d]} color={grass ? '#8ecb58' : '#a9794a'} shadow={false} />
      {!grass && ROWS.map((z) => <Box key={z} size={[w - 0.4, 0.08, 0.3]} at={[0, 0.05, z]} color="#875c36" shadow={false} />)}
    </>
  );
}

/** What the plant grows for its pots: cows for a dairy, or rows of its own crop. A struggling one leaves it bare. */
function Field({ packs = 'milk', health }: ArchetypeProps) {
  const { at, w, d } = FOOD.field;
  const tended = HEALTH.indexOf(health) > 0;
  const herd = packs === 'milk';
  const [hw, hd] = [w / 2 - 0.05, d / 2 - 0.05];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Soil grass={herd && tended} />
        {/* a low white fence */}
        {[0.2, 0.36].map((y) => (
          <group key={y}>
            {[-hd, hd].map((z) => (
              <Box key={z} size={[w - 0.1, 0.05, 0.03]} at={[0, y, z]} color="#fbf8ee" shadow={false} />
            ))}
            {[-hw, hw].map((x) => (
              <Box key={x} size={[0.03, 0.05, d - 0.1]} at={[x, y, 0]} color="#fbf8ee" shadow={false} />
            ))}
          </group>
        ))}
        {[-1, -0.5, 0, 0.5, 1].flatMap((k) => [
          ...[-hd, hd].map((z) => <Box key={`a${k}${z}`} size={[0.07, 0.46, 0.07]} at={[k * hw, 0, z]} color="#fbf8ee" shadow={false} />),
          ...(Math.abs(k) === 1 ? [] : [-hw, hw].map((x) => <Box key={`b${k}${x}`} size={[0.07, 0.46, 0.07]} at={[x, 0, k * hd]} color="#fbf8ee" shadow={false} />)),
        ])}
        {tended && !herd && <Crop packs={packs} />}
        {tended && herd && (
          <group position={[1.05, 0.06, -0.95]}>
            <Box size={[0.7, 0.2, 0.3]} color={WOOD} />
            <Box size={[0.6, 0.02, 0.2]} at={[0, 0.2, 0]} color="#6fc0de" shadow={false} />
          </group>
        )}
      </Static>
      {tended && herd && <Herd />}
    </group>
  );
}

function Crop({ packs }: { packs: Packs }) {
  if (packs === 'drinks')
    return (
      <>
        {[-1.05, 0, 1.05].flatMap((x) =>
          [-1.0, 0, 1.0].map((z) => (
            <group key={`${x}${z}`} position={[x, 0.08, z]}>
              <Cyl r={0.06} h={0.3} color="#8a5a34" low />
              <Blob size={[0.36, 0.34, 0.36]} at={[0, 0.5, 0]} color={LEAF} />
              {[[0.26, 0.5, 0.14], [0.1, 0.62, 0.26], [0.22, 0.72, 0.06], [-0.1, 0.46, 0.3]].map((p) => (
                <Ball key={p.join()} r={0.055} at={p as Vec3} color="#f08a24" shadow={false} />
              ))}
            </group>
          )),
        )}
      </>
    );
  return (
    <>
      {ROWS.flatMap((z, row) =>
        [-1.2, -0.72, -0.24, 0.24, 0.72, 1.2].map((x, i) => (
          <group key={`${x}${z}`} position={[x + (row % 2) * 0.12 - 0.06, 0.12, z]}>
            {packs === 'jars' && (
              <>
                <Blob size={[0.17, 0.2, 0.15]} at={[0, 0.17, 0]} color={LEAF} />
                <Ball r={0.055} at={[0.12, 0.16, 0.08]} color="#e0463a" shadow={false} />
                <Ball r={0.055} at={[-0.03, 0.27, 0.12]} color="#e0463a" shadow={false} />
              </>
            )}
            {packs === 'snacks' && [-0.09, 0.02, 0.11].map((dx, k) => <Cone key={dx} r={0.05} h={0.42 + ((i + k) % 3) * 0.05} at={[dx, 0, (k - 1) * 0.06]} color={k % 2 ? '#e3b83c' : '#f0cd5c'} />)}
            {packs === 'oil' && (
              <>
                <Cyl r={0.025} h={0.4} color={LEAF} low shadow={false} />
                <Box size={[0.2, 0.02, 0.09]} at={[0, 0.17, 0]} rot={[0, i, 0.2]} color={LEAF} shadow={false} />
                {/* they face the sun, and the camera */}
                <group position={[0, 0.44, 0]} rotation={[0.75, 0.4, 0]}>
                  <Cyl r={0.15} h={0.03} color="#f7c52c" low />
                  <Cyl r={0.075} h={0.05} color="#5d3f26" low shadow={false} />
                </group>
              </>
            )}
          </group>
        )),
      )}
    </>
  );
}

/** [x, z, heading, how brown] */
const COWS: [number, number, number, boolean][] = [
  [-0.95, -0.55, 0.4, false],
  [0.15, 0.6, -0.5, true],
  [1.0, 0.45, 2.6, false],
];

/** Three cows, grazing: their heads go up and down. */
function Herd() {
  const motion = useMotion();
  const heads = useRef<(Group | null)[]>([]);
  useFrame(() => {
    heads.current.forEach((g, i) => {
      if (g) g.rotation.z = -0.55 + wobble(Math.sin(motion.t * 0.8 + i * 2.1)) * 0.45;
    });
  });
  return (
    <>
      {COWS.map(([x, z, turn, brown], i) => {
        const coat = brown ? '#a8623a' : '#fbf8f0';
        const patch = brown ? '#fbf8f0' : '#3c3838';
        return (
          <group key={i} position={[x, 0.06, z]} rotation={[0, turn, 0]}>
            <Static moving single>
              <Box size={[0.56, 0.27, 0.28]} at={[0, 0.2, 0]} color={coat} rounded={0.05} />
              <Box size={[0.2, 0.16, 0.29]} at={[-0.1, 0.31, 0]} color={patch} />
              <Box size={[0.1, 0.12, 0.29]} at={[0.18, 0.24, 0]} color={patch} />
              <Box size={[0.13, 0.06, 0.13]} at={[-0.14, 0.15, 0]} color="#f3b3ae" />
              {[-0.2, 0.2].flatMap((lx) => [-0.09, 0.09].map((lz) => <Box key={`${lx}${lz}`} size={[0.07, 0.22, 0.07]} at={[lx, 0, lz]} color={coat} />))}
            </Static>
            <group
              position={[0.27, 0.4, 0]}
              ref={(el) => {
                heads.current[i] = el;
              }}
            >
              <Static moving single>
                <Box size={[0.24, 0.18, 0.18]} at={[0.13, -0.09, 0]} color={coat} />
                <Box size={[0.08, 0.13, 0.19]} at={[0.26, -0.09, 0]} color="#f3b3ae" />
                {[-0.12, 0.12].map((ez) => (
                  <Box key={ez} size={[0.05, 0.05, 0.1]} at={[0.05, 0.03, ez]} color={patch} />
                ))}
              </Static>
            </group>
          </group>
        );
      })}
    </>
  );
}

const TABLES: [number, number][] = [
  [-1.5, 0.75],
  [0, 0.45],
  [1.5, 0.75],
];
const DINERS = 9;

/** Where people eat what the plant makes: two stalls under striped awnings, and tables with parasols that fill up when it is busy. */
function Terrace({ accent, health, packs = 'milk' }: ArchetypeProps) {
  const motion = useMotion();
  const diners = useRef<(Group | null)[]>([]);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = FOOD.terrace;
  useFrame(() => {
    const n = agentCount(motion, DINERS, 2);
    diners.current.forEach((g, i) => {
      if (g) g.visible = i < n;
    });
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.06, d]} color={on ? '#d99a6a' : '#a8a199'} shadow={false} />
        {on && [-1.6, 0, 1.6].flatMap((x, i) => [-0.8, 0.8].map((z, k) => <Box key={`${x}${z}`} size={[1.5, 0.012, 1.5]} at={[x, 0.06, z]} color={(i + k) % 2 ? '#e8b283' : '#d08e5e'} shadow={false} />))}
        {[-1.25, 1.25].map((x, s) => (
          <group key={x} position={[x, 0.06, -1.12]}>
            <Box size={[1.7, 0.46, 0.5]} at={[0, 0, 0.1]} color={on ? WALL : IDLE} />
            <Box size={[1.76, 0.05, 0.58]} at={[0, 0.46, 0.1]} color={WOOD} />
            {[-0.8, 0.8].map((px) => (
              <Box key={px} size={[0.06, 1.0, 0.06]} at={[px, 0, -0.28]} color={WOOD} />
            ))}
            {[-0.8, 0.8].map((px) => (
              <Box key={px} size={[0.05, 0.86, 0.05]} at={[px, 0, 0.34]} color={WOOD} shadow={false} />
            ))}
            {on ? (
              <>
                {Array.from({ length: 7 }, (_, i) => (
                  <group key={i} position={[-0.78 + i * 0.26, 0.94, 0.03]} rotation={[0.2, 0, 0]}>
                    <Box size={[0.26, 0.05, 0.9]} color={i % 2 ? '#fff6e0' : s ? '#e0a02a' : accent} />
                    <Box size={[0.26, 0.13, 0.03]} at={[0, -0.12, 0.45]} color={i % 2 ? '#fff6e0' : s ? '#e0a02a' : accent} shadow={false} />
                  </group>
                ))}
                {[-0.5, -0.2, 0.1, 0.4].map((px) => (
                  <Pack key={px} kind={packs} accent={accent} at={[px, 0.51, 0.2]} size={0.9} />
                ))}
              </>
            ) : (
              <Box size={[1.6, 0.4, 0.05]} at={[0, 0.5, 0.34]} color="#8b867e" shadow={false} />
            )}
          </group>
        ))}
        {TABLES.map(([x, z], i) => (
          <group key={x} position={[x, 0.06, z]}>
            <Cyl r={0.05} h={0.36} color={WOOD} low shadow={false} />
            <Cyl r={0.34} h={0.05} at={[0, 0.34, 0]} color="#fbf6e8" />
            {on ? (
              <>
                <Cyl r={0.025} h={0.8} at={[0, 0.38, 0]} color={WOOD} low shadow={false} />
                <Cone r={0.52} h={0.26} at={[0, 1.02, 0]} color={i % 2 ? '#fff3d6' : accent} />
                {[0.5, 2.6, 4.7].map((a) => (
                  <Cyl key={a} r={0.08} h={0.03} at={[Math.cos(a) * 0.2, 0.39, Math.sin(a) * 0.2]} color={i % 2 ? '#f6c93a' : '#e0744a'} low shadow={false} />
                ))}
              </>
            ) : (
              <Cone r={0.09} h={0.8} at={[0, 0.38, 0]} color="#99948a" />
            )}
          </group>
        ))}
        {/* lights strung between the stalls and the front */}
        {on && [-2.2, 2.2].map((x) => <Cyl key={x} r={0.03} h={1.25} at={[x, 0.06, 1.4]} color={WOOD} low shadow={false} />)}
        {on && <Rope from={[-2.2, 1.28, 1.4]} to={[2.2, 1.28, 1.4]} r={0.015} />}
        {on && Array.from({ length: 8 }, (_, i) => <Ball key={i} r={0.05} at={[-1.9 + i * 0.543, 1.22, 1.4]} color="#ffe08a" glow={0.7} shadow={false} />)}
      </Static>
      {on &&
        Array.from({ length: DINERS }, (_, i) => {
          const [x, z] = TABLES[i % 3];
          const a = 0.5 + Math.floor(i / 3) * 2.1 + (i % 3) * 0.3;
          return (
            <group
              key={i}
              position={[x + Math.cos(a) * 0.52, 0, z + Math.sin(a) * 0.52]}
              ref={(el) => {
                diners.current[i] = el;
              }}
            >
              <OfficeWorker shirt={['#4f7fd1', '#e8e3d6', '#d65a5a', '#3f9a7a', '#f0b84a', '#8a6ad1'][(i * 5) % 6]} hair={['#3a2a20', '#1f1a18', '#6b4a30'][i % 3]} />
            </group>
          );
        })}
    </group>
  );
}
