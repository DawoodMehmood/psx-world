import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Euler, Matrix4, MeshStandardMaterial, Object3D, Vector3, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax } from '../../engine/visual';
import { ClothTruck, Workers, type Lane } from '../agents';
import { wobble } from '../calm';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Box, Cone, Cyl, GEO, mat, Roof, Rope } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { ActivityWindows, BAY_Z, BayLines, BayVehicles, ClosedBay, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { TEX } from './siteFootprints';
import { dryingTowerHeight, millFloors, MILL_FLOOR_H } from './sitePlan';
import type { ArchetypeProps } from './types';

/*
 * Textile mill on the shared plan (see shared.tsx): origin at the lot's back
 * corner, rows growing toward the camera. The first six rows follow the work
 * from left to right:
 *
 *   back edge       the brick mill, the boiler house (level 6), the weaving hall
 *                   (level 2), then the tower the cloth dries on, beside the road
 *   in front        cones of thread, the loom, the cloth on its rollers, white
 *                   until the printer and patterned after it, then up the tower
 *   front row       cotton bales for the start of the line, then finished rolls
 *                   next to the trucks; all low, so the line stays in view
 *
 * Behind them come more halls, the dye vats (tier 2) and a catwalk (tier 3).
 *
 * Activity sets the cones, the loom, the cloth, the models, the lit windows and
 * the trucks. Decline shuts the newest hall; struggling leaves the brick mill,
 * with faded cloth on the tower, dry vats, covered rolls and weeds.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a textile site. */
const TALL_TOWER = 0;
const BOILER = 1;
const STUDIO = 2;

const HALL_SLOT = [0, 1, 3];
const BRICK = '#bd6a4e';
const BRICK_DARK = '#a4573f';
const TRIM = '#f1e4cb';
const TILE = '#6f6a70';
const IDLE = '#a29a94';
const CONCRETE = '#b8b0a2';
const WOOD = '#9a6b40';
const RAW = '#f6f1e2';

/** The cloth a mill makes: its own color, and six that go with any. */
export const cloths = (accent: string) => [accent, '#f2b632', '#e0564a', '#2f9a8f', '#f3e9d2', '#7d5bbe', '#e87fa3'];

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
const tint = new Color();
const place = new Matrix4();
const NOTHING = new Matrix4().makeScale(0, 0, 0);

const hallSlot = (index: number, crane: [number, number]): SlotDesign => {
  const { at, w, d, h } = TEX.halls[index];
  return {
    at: [at[0], at[1]],
    w,
    d,
    h: h + 0.6,
    crane,
    built: (p) => <Hall index={index} {...p} />,
    partial: () => (
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.15, d]} color={CONCRETE} />
          <Box size={[w, h * 0.5, 0.14]} at={[0, 0.15, -d / 2 + 0.07]} color={BRICK} />
          {[-0.45, -0.15, 0.15, 0.45].map((f) => (
            <Box key={f} size={[0.12, h, d - 0.2]} at={[f * w, 0.15, 0]} color={WOOD} />
          ))}
        </Static>
      </group>
    ),
  };
};

const SLOTS: SlotDesign[] = [
  hallSlot(0, [6.9, 2.95]),
  hallSlot(1, [5.1, 7.2]),
  {
    at: [TEX.vats.at[0], TEX.vats.at[1]],
    w: TEX.vats.w,
    d: TEX.vats.d,
    h: 0.6,
    crane: [4.75, 9.5],
    built: (p) => <DyeVats {...p} />,
    partial: () => (
      <group position={[TEX.vats.at[0], 0, TEX.vats.at[1]]}>
        <Static>
          <Box size={[TEX.vats.w, 0.12, TEX.vats.d]} color={CONCRETE} shadow={false} />
          {VAT_SPOTS.slice(0, 4).map(([x, z]) => (
            <Cyl key={`${x}${z}`} r={0.45} h={0.3} at={[x, 0.1, z]} color="#cdbd9f" />
          ))}
        </Static>
      </group>
    ),
  },
  hallSlot(2, [5.95, 10.3]),
  {
    at: [TEX.catwalk.at[0], TEX.catwalk.at[1]],
    w: TEX.catwalk.w,
    d: TEX.catwalk.d,
    h: 1.2,
    crane: [5.95, 13.4],
    built: (p) => <Catwalk {...p} />,
    partial: () => (
      <group position={[TEX.catwalk.at[0], 0, TEX.catwalk.at[1]]}>
        <Static>
          <Box size={[TEX.catwalk.w, 0.06, TEX.catwalk.d]} color={CONCRETE} shadow={false} />
          <Box size={[4.2, 0.18, 0.8]} at={[0.1, 0.06, 0]} color={WOOD} />
        </Static>
      </group>
    ),
  },
  {
    at: [TEX.racks[1].at[0], TEX.racks[1].at[1]],
    w: TEX.racks[1].w,
    d: TEX.racks[1].d,
    h: 0.7,
    crane: [10.95, 12.3],
    built: (p) => <Rack index={1} {...p} />,
    partial: () => <RackBase index={1} />,
  },
];

export function TextileMill(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const { tower, boiler } = TEX;
  const full = dryingTowerHeight(scale, true);
  return (
    <group>
      <Mill floors={millFloors(scale)} accent={accent} seed={seed} />
      <DryingTower height={dryingTowerHeight(scale, upgradeDone(props, TALL_TOWER))} accent={accent} seed={seed} faded={h <= 0} studio={upgradeDone(props, STUDIO)} />
      <ClothLine accent={accent} />
      {upgradeDone(props, BOILER) && <BoilerHouse accent={accent} />}
      <Bales accent={accent} />
      <Rack index={0} {...props} />

      <UpgradeSite state={props.upgrades[TALL_TOWER]} at={[tower.at[0], tower.at[1]]} w={tower.w + 0.2} d={tower.w + 0.2} h={full} />
      <UpgradeSite state={props.upgrades[BOILER]} at={[boiler.at[0], boiler.at[1]]} w={boiler.w} d={boiler.d} h={2.4} />
      <UpgradeSite state={props.upgrades[STUDIO]} at={[tower.at[0], tower.at[1]]} w={tower.w + 0.2} d={tower.w + 0.2} h={full + 1.3} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      <BayVehicles bays={open} vehicle={(i) => <ClothTruck cab={i % 2 === 0 ? accent : '#f4f4f2'} rolls={cloths(accent)} />} />

      <Slots designs={SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(4 + tier * 3, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.textile[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── the brick buildings ──────────────────────────────────────────────────────

/** A row of gables side by side, ends to the camera, over a w×d building whose walls stop at `y`. */
function Gables({ w, d, y, count, tile, wall }: { w: number; d: number; y: number; count: number; tile: string; wall: string }) {
  const step = w / count;
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[-w / 2 + step * (i + 0.5), y, 0]}>
          <Roof w={step} d={d - 0.06} h={0.5} color={tile} />
          {/* the brick end wall, just proud of the tiles */}
          <Roof w={step * 0.8} d={d + 0.04} h={0.36} color={wall} />
        </group>
      ))}
    </>
  );
}

/** The old spinning mill: always there and never shut, one floor more for each step of size. */
function Mill({ floors, accent, seed }: { floors: number; accent: string; seed: number }) {
  const { at, w, d } = TEX.mill;
  const h = 0.25 + floors * MILL_FLOOR_H;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={BRICK} />
        <Box size={[w + 0.06, 0.2, d + 0.06]} color={BRICK_DARK} shadow={false} />
        {Array.from({ length: floors - 1 }, (_, i) => (
          <Box key={i} size={[w + 0.05, 0.06, d + 0.05]} at={[0, 0.22 + (i + 1) * MILL_FLOOR_H, 0]} color={TRIM} shadow={false} />
        ))}
        <Box size={[w + 0.08, 0.14, d + 0.08]} at={[0, h - 0.1, 0]} color={accent} shadow={false} />
        <Gables w={w} d={d} y={h} count={3} tile={TILE} wall={BRICK_DARK} />
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={w} d={d} floors={floors} floorHeight={MILL_FLOOR_H} baseHeight={0.38} cols={4} seed={seed} />
    </group>
  );
}

/** A hall in build order. The newest are shut down first when health falls; the mill counts first and never shuts. */
function Hall({ index, accent, seed, health, slots }: ArchetypeProps & { index: number }) {
  const { at, w, d, h, gables } = TEX.halls[index];
  const built = 1 + HALL_SLOT.filter((s) => isBuilt(slots as SlotState[], s)).length;
  const running = index + 1 < runningCount(HEALTH.indexOf(health), built);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, h, d]} color={running ? TRIM : '#b9b3aa'} />
        <Box size={[w + 0.05, 0.24, d + 0.05]} color={running ? BRICK : IDLE} shadow={false} />
        <Box size={[w + 0.06, 0.12, d + 0.06]} at={[0, h - 0.1, 0]} color={running ? accent : '#83868a'} shadow={false} />
        <Gables w={w} d={d} y={h} count={gables} tile={running ? BRICK_DARK : '#7d7f82'} wall={running ? TRIM : '#b9b3aa'} />
        {!running && (
          <group position={[-w / 2 + 0.5, 0, d / 2 + 0.12]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <ActivityWindows at={[0, 0, 0]} w={w} d={d} floors={1} floorHeight={h * 0.7} baseHeight={h * 0.34} cols={gables} seed={seed + index + 1} closed={!running} />
    </group>
  );
}

/** The level-6 upgrade: a boiler house that heats the dye, with the mill's tall brick chimney. */
function BoilerHouse({ accent }: { accent: string }) {
  const { at, w, d } = TEX.boiler;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w - 0.1, 1.05, d - 0.7]} at={[0, 0, -0.3]} color={BRICK_DARK} />
        <Box size={[w, 0.12, d - 0.6]} at={[0, 1.05, -0.3]} color={TRIM} />
        {[0, 1, 2, 3].map((i) => (
          <Cyl key={i} r={0.34 - i * 0.03} h={1.25} at={[-0.2, i * 1.25, -0.5]} color={i % 2 ? BRICK_DARK : BRICK} />
        ))}
        <Cyl r={0.3} h={0.2} at={[-0.2, 5, -0.5]} color={TRIM} />
        <Cyl r={0.27} h={0.22} at={[-0.2, 4.55, -0.5]} color={accent} shadow={false} />
        {/* the copper that feeds hot water to the printer */}
        <Cyl r={0.28} h={0.95} at={[0.2, 0.34, 0.68]} rot={[0, 0, Math.PI / 2]} color="#c98a4b" center />
        <Box size={[0.8, 0.14, 0.4]} at={[0.2, 0, 0.68]} color={CONCRETE} />
      </Static>
    </group>
  );
}

// ── the line ─────────────────────────────────────────────────────────────────

const CLOTH_Y = 0.42;
const WARP_Y = 1.0;
/** How fast the cloth moves along the line. */
const CLOTH_SPEED = 0.35;
/** The roll of finished cloth at the end: high enough that the cloth has to rise onto it. */
const ROLL_R = 0.34;
const ROLL_Y = 0.52;
/** Where the cloth meets the roll, before its top, and how far round the print is followed, until it is out of sight underneath. */
const MEET = 0.45;
const WRAP = Math.PI * 1.2;

/** The printed cloth from inside the printer to the roll: it sags in between, as cloth does. [x, y] points close together. */
const PRINTED: [number, number][] = (() => {
  const { printer, end } = TEX.line;
  const last = [end - Math.sin(MEET) * ROLL_R, ROLL_Y + Math.cos(MEET) * ROLL_R];
  const p = [[printer + 0.4, CLOTH_Y + 0.02], [printer + 1.05, CLOTH_Y - 0.16], [last[0] - Math.cos(MEET) * 0.6, last[1] - Math.sin(MEET) * 0.6], last];
  const curve = Array.from({ length: 19 }, (_, i): [number, number] => {
    const [t, u] = [i / 18, 1 - i / 18];
    const at = (k: 0 | 1) => u ** 3 * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t ** 3 * p[3][k];
    return [at(0), at(1)];
  });
  return [[printer, CLOTH_Y + 0.02], ...curve];
})();
/** The white cloth from the loom to the printer, sagging too. */
const WHITE: [number, number][] = Array.from({ length: 11 }, (_, i) => {
  const [a, b] = [TEX.line.loom + 0.26, TEX.line.printer];
  return [a + ((b - a) * i) / 10, CLOTH_Y + 0.02 - Math.sin((i / 10) * Math.PI) * 0.13];
});
const RUN = PRINTED.reduce<number[]>((sum, [x, y], i) => [...sum, i ? sum[i - 1] + Math.hypot(x - PRINTED[i - 1][0], y - PRINTED[i - 1][1]) : 0], []);
const FLAT = RUN[RUN.length - 1];
const PRINT_PATH = FLAT + WRAP * ROLL_R;

/** Where the print is after `along` from the printer: [x, y, slope], along the cloth and then round the roll. */
function printAt(along: number): [number, number, number] {
  if (along >= FLAT) {
    const a = (along - FLAT) / ROLL_R - MEET;
    return [TEX.line.end + Math.sin(a) * ROLL_R, ROLL_Y + Math.cos(a) * ROLL_R, -a];
  }
  const i = Math.max(1, RUN.findIndex((d) => d > along));
  const [[ax, ay], [bx, by]] = [PRINTED[i - 1], PRINTED[i]];
  const k = (along - RUN[i - 1]) / (RUN[i] - RUN[i - 1]);
  return [ax + (bx - ax) * k, ay + (by - ay) * k, Math.atan2(by - ay, bx - ax)];
}

/** Smooth cloth seen from both sides. */
const CLOTH = new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.95 });

/** Both lengths of cloth on the line, as one thin sheet each. */
function lineCloth(accent: string): BufferGeometry {
  const { z, w } = TEX.line;
  const [at, paint, index]: number[][] = [[], [], []];
  for (const [points, color] of [[WHITE, RAW], [PRINTED, accent]] as const) {
    tint.set(color);
    const first = at.length / 3;
    points.forEach(([x, y], i) => {
      at.push(x, y, z - w / 2, x, y, z + w / 2);
      paint.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
      const v = first + i * 2;
      if (i) index.push(v - 2, v - 1, v, v, v - 1, v + 1);
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(paint), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A flower lying flat: five round petals to be tinted, and a darker heart. */
const FLOWER = (() => {
  const [at, up, paint]: number[][] = [[], [], []];
  const disc = (cx: number, cz: number, y: number, r: number, shade: number) => {
    for (let k = 0; k < 7; k++) {
      const [a, b] = [(k / 7) * Math.PI * 2, ((k + 1) / 7) * Math.PI * 2];
      at.push(cx, y, cz, cx + Math.sin(a) * r, y, cz + Math.cos(a) * r, cx + Math.sin(b) * r, y, cz + Math.cos(b) * r);
      for (let v = 0; v < 3; v++) {
        up.push(0, 1, 0);
        paint.push(shade, shade * 0.75, shade * 0.45);
      }
    }
  };
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    disc(Math.sin(a) * 0.6, Math.cos(a) * 0.6, 0, 0.42, 1);
  }
  for (let v = 0; v < paint.length; v++) paint[v] = 1;
  disc(0, 0, 0.1, 0.32, 0.8);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(up), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(paint), 3));
  return g;
})();
/** A diamond lying flat, taller than wide. */
const DIAMOND = (() => {
  const g = new BufferGeometry();
  const [a, b, c, d] = [[0, 0, 1.35], [1, 0, 0], [0, 0, -1.35], [-1, 0, 0]];
  g.setAttribute('position', new BufferAttribute(new Float32Array([a, b, c, a, c, d].flat()), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(Array.from({ length: 6 }, () => [0, 1, 0]).flat()), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(18).fill(1), 3));
  return g;
})();
const FLOWER_PAINT = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
/** The print, scattered so that no rows show: [share of the pattern's length, across, size, tint]. It repeats without a seam. */
const PRINT: [number, number, number, number][] = Array.from({ length: 34 }, (_, i) => [
  (i + 0.3 * Math.sin(i * 5.1)) / 34 + 0.01,
  [-0.24, 0.1, 0.27, -0.07, 0.2, -0.27, 0.02][i % 7] + 0.03 * Math.sin(i * 2.7),
  [0.1, 0.075, 0.085, 0.06, 0.095][i % 5],
  i % 3,
]);
const FLOWER_TINTS = ['#fff3cf', '#ffd98a', '#ffffff'];

/** Thread runs from the turning cones into the loom; the cloth leaves it white, is printed, and is wound up on a thick roll. */
function ClothLine({ accent }: { accent: string }) {
  const motion = useMotion();
  const { z, cones, loom, printer, end, w } = TEX.line;
  const spools = useRef<(Group | null)[]>([]);
  const reed = useRef<Group>(null);
  const flowers = useRef<InstancedMesh>(null);
  const roll = useRef<Group>(null);
  const colors = cloths(accent);
  const cloth = useMemo(() => lineCloth(accent), [accent]);
  useEffect(() => () => cloth.dispose(), [cloth]);
  useLayoutEffect(() => {
    PRINT.forEach(([, , , c], i) => flowers.current?.setColorAt(i, tint.set(FLOWER_TINTS[c])));
    if (flowers.current?.instanceColor) flowers.current.instanceColor.needsUpdate = true;
  }, []);
  useFrame(() => {
    spools.current.forEach((g, i) => {
      if (g) g.rotation.y = motion.t * (2.4 + i * 0.3);
    });
    if (reed.current) reed.current.position.x = 0.16 + Math.sin(motion.t * 5) * 0.1;
    // winds the cloth on over its top, as fast as the cloth arrives
    if (roll.current) roll.current.rotation.z = (-motion.t * CLOTH_SPEED) / ROLL_R;
    const m = flowers.current;
    if (!m) return;
    PRINT.forEach(([share, across, size], i) => {
      const [x, y, slope] = printAt((((motion.t * CLOTH_SPEED) / PRINT_PATH + share) % 1) * PRINT_PATH);
      // just clear of the cloth, and of the roll's curve
      dummy.position.set(x - Math.sin(slope) * 0.018, y + Math.cos(slope) * 0.018, z + across);
      dummy.rotation.set(0, 0, slope);
      dummy.scale.set(size, 0.1, size);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        <Box size={[cones[3] - cones[0] + 0.5, 0.12, 0.6]} at={[(cones[0] + cones[3]) / 2, 0, z]} color={WOOD} />
        {/* the threads, gathered from the cone tips into the back of the loom */}
        {cones.map((x, i) => (
          <Rope key={x} from={[x, 1.02, z]} to={[loom - 0.3, WARP_Y + 0.04 + i * 0.02, z - 0.24 + i * 0.16]} color={colors[i % 4]} r={0.022} />
        ))}
        {/* the loom: a frame open at the sides, with the warp coming in high and the cloth leaving low */}
        {[-0.36, 0.36].map((dz) => (
          <group key={dz} position={[loom, 0, z + dz]}>
            <Box size={[0.74, 0.12, 0.12]} color={WOOD} />
            <Box size={[0.1, 1.3, 0.1]} at={[-0.3, 0, 0]} color={WOOD} />
            <Box size={[0.1, 1.3, 0.1]} at={[0.3, 0, 0]} color={WOOD} />
            <Box size={[0.74, 0.1, 0.12]} at={[0, 1.3, 0]} color={WOOD} />
          </group>
        ))}
        <Cyl r={0.12} h={0.76} at={[loom - 0.3, WARP_Y, z]} rot={[Math.PI / 2, 0, 0]} color={RAW} center />
        <Box size={[0.78, 0.03, 0.62]} at={[loom, 0.7, z]} rot={[0, 0, -0.75]} color={RAW} shadow={false} />
        <Box size={[0.12, 0.12, 0.84]} at={[loom, 1.4, z]} color={accent} />

        {/* the printer: two rollers under a tank for each ink */}
        <Box size={[0.9, 0.62, 0.86]} at={[printer, CLOTH_Y + 0.12, z]} color="#e4e7e8" />
        <Box size={[0.96, 0.1, 0.92]} at={[printer, CLOTH_Y + 0.74, z]} color={accent} />
        {['#f2b632', '#fff3cf', '#e0564a'].map((c, i) => (
          <Cyl key={c} r={0.12} h={0.26} at={[printer - 0.28 + i * 0.28, CLOTH_Y + 0.84, z]} color={c} />
        ))}
        {[-0.38, 0.38].flatMap((dx) => [-0.36, 0.36].map((dz) => <Box key={`${dx}${dz}`} size={[0.1, CLOTH_Y + 0.12, 0.1]} at={[printer + dx, 0, z + dz]} color="#7c847f" shadow={false} />))}
        {/* the stand of the roll */}
        {[-0.46, 0.46].map((dz) => (
          <Box key={dz} size={[0.14, ROLL_Y + 0.08, 0.07]} at={[end, 0, z + dz]} color={WOOD} />
        ))}
      </Static>
      <mesh geometry={cloth} material={CLOTH} castShadow receiveShadow />
      {/* the roll: its ends show the layers, wound a little off center, so the turning shows */}
      <group position={[end, ROLL_Y, z]} ref={roll}>
        <Static moving single>
          <Cyl r={ROLL_R} h={w + 0.02} rot={[Math.PI / 2, 0, 0]} color={accent} center />
          {[0.28, 0.22, 0.16, 0.1].map((r, i) => (
            <Cyl key={r} r={r} h={w + 0.035 + i * 0.012} at={[i % 2 ? -0.015 : 0.02, i % 2 ? 0.012 : -0.015, 0]} rot={[Math.PI / 2, 0, 0]} color={i % 2 ? accent : RAW} center shadow={false} />
          ))}
          <Cyl r={0.055} h={w + 0.3} rot={[Math.PI / 2, 0, 0]} color={WOOD} center low />
        </Static>
      </group>
      <instancedMesh ref={flowers} args={[FLOWER, FLOWER_PAINT, PRINT.length]} frustumCulled={false} />
      <group position={[loom, 0, z]}>
        <group ref={reed}>
          <Static moving single>
            <Box size={[0.06, 0.5, 0.66]} at={[0, 0.5, 0]} color="#e0564a" />
          </Static>
        </group>
      </group>
      {cones.map((x, i) => (
        <group
          key={x}
          position={[x, 0.12, z]}
          ref={(el) => {
            spools.current[i] = el;
          }}
        >
          <Static moving single>
            <ThreadCone color={colors[i % 4]} />
          </Static>
        </group>
      ))}
    </>
  );
}

/** A big cone of thread on its tube, wound in ridges, with a dark notch so its turning shows. */
function ThreadCone({ color }: { color: string }) {
  return (
    <>
      <Cyl r={0.09} h={0.92} color={WOOD} low />
      {[0, 1, 2, 3, 4].map((i) => (
        <Cyl key={i} r={0.27 - i * 0.028} h={0.13} at={[0, 0.06 + i * 0.145, 0]} color={color} />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <Cyl key={i} r={0.225 - i * 0.028} h={0.03} at={[0, 0.18 + i * 0.145, 0]} color="#fff6e0" shadow={false} />
      ))}
      <Box size={[0.05, 0.05, 0.5]} at={[0, 0.76, 0]} color="#5b4230" shadow={false} />
    </>
  );
}

// ── the drying tower ─────────────────────────────────────────────────────────

const HALF = TEX.tower.w / 2;
const STRIPS = 3;
const PIECE = 0.3;

/** How far a strip of cloth hangs out from the tower's side at height `y`, as the wind bends it: pinned at the top, free below. */
const clothSway = (t: number, y: number, top: number, strip: number) => 0.09 + wobble(Math.sin(t * 1.5 - y * 1.5 + strip * 1.3)) * 0.1 * Math.min(1, (top - y) / 1.5);

/**
 * Where each strip rips on a big drop: how far up the tower, and whether the
 * loose end stays on by a corner and streams in the wind. The first strip holds.
 * The wind blows toward the camera's left.
 */
const TEARS: ({ cut: number; streams: boolean } | null)[] = [null, { cut: 0.52, streams: false }, { cut: 0.74, streams: true }, { cut: 0.46, streams: false }, { cut: 0.8, streams: true }, { cut: 0.6, streams: false }];

/** The strips with a print on them; the others are striped. The first carries the flowers of the cloth on the line. */
const PRINTS: ('flowers' | 'diamonds' | null)[] = ['flowers', null, 'diamonds', null, null, 'flowers'];
/** What is printed on piece `i` of such a strip: [across, up, size], from the piece's middle. */
const printOn = (kind: 'flowers' | 'diamonds', i: number): [number, number, number][] => {
  if (kind === 'diamonds') return i % 2 ? [[0, 0, 0.1]] : [[-0.2, 0, 0.075], [0.2, 0, 0.075]];
  const u = [-0.17, 0.15, -0.03, 0.2, -0.21, 0.07][i % 6];
  const big: [number, number, number] = [u, 0.03 * Math.sin(i * 2.3), [0.115, 0.09, 0.105][i % 3]];
  return i % 3 === 1 ? [big] : [big, [u > 0 ? u - 0.31 : u + 0.31, -0.08, 0.06]];
};

/** An open tower with long lengths of cloth hanging down the two sides the camera sees, stirring in the wind. */
function DryingTower({ height, accent, seed, faded, studio }: { height: number; accent: string; seed: number; faded: boolean; studio: boolean }) {
  const motion = useMotion();
  const mesh = useRef<InstancedMesh>(null);
  const prints = useRef<Record<'flowers' | 'diamonds', InstancedMesh | null>>({ flowers: null, diamonds: null });
  const top = height - 0.12;
  const pieces = useMemo(() => {
    const colors = cloths(accent);
    const out: { side: 0 | 1; u: number; y: number; color: string; strip: number; base: string; trim: string; hem: boolean }[] = [];
    for (const side of [0, 1] as const)
      for (let s = 0; s < STRIPS; s++) {
        // a struggling mill has only a few lengths left out, bleached by the sun
        if (faded && (s + side) % 2 === 1) continue;
        const strip = side * STRIPS + s;
        const first = strip === 0;
        const base = first ? accent : colors[(strip + seed) % 7];
        const trim = base === '#f3e9d2' ? accent : '#fff3cf';
        // the first ends above the roll of cloth
        const low = (first ? 1.05 : 0.45) + ((strip * 5 + seed) % 4) * 0.2;
        const n = Math.floor((top - low) / PIECE);
        for (let i = 0; i < n; i++) {
          // printed with a plain hem, banded or striped, by strip
          const banded = PRINTS[strip] ? i === n - 1 : strip % 3 === 0 ? i % 4 === 2 : strip % 3 === 1 ? i % 2 === 1 : i > n - 3;
          const color = faded ? (banded ? '#cfc8ba' : '#b7afa2') : banded ? trim : base;
          out.push({ side, u: (s - 1) * 0.82, y: top - PIECE * (i + 0.5), color, strip, base, trim, hem: i === n - 1 });
        }
      }
    return out;
  }, [accent, seed, faded, top]);
  const motifs = useMemo(() => {
    const out: Record<'flowers' | 'diamonds', { piece: number; at: Matrix4; across: number; size: number; color: string }[]> = { flowers: [], diamonds: [] };
    const count: Record<number, number> = {};
    pieces.forEach(({ side, strip, base, trim, hem }, piece) => {
      const i = (count[strip] = (count[strip] ?? -1) + 1);
      const kind = PRINTS[strip];
      if (!kind || hem) return;
      for (const [across, up, size] of printOn(kind, i)) {
        // laid on the face that the camera sees
        const at = new Matrix4().makeRotationFromEuler(new Euler(side ? 0 : Math.PI / 2, 0, side ? -Math.PI / 2 : 0));
        // a diamond stands up on both sides
        if (side && kind === 'diamonds') at.multiply(new Matrix4().makeRotationY(Math.PI / 2));
        at.scale(new Vector3(size, 0.1, size)).setPosition(side ? 0.024 : across, up, side ? -across : 0.024);
        out[kind].push({ piece, at, across, size, color: faded ? '#dcd6c8' : size < 0.07 && base !== '#f3e9d2' && base !== '#f2b632' ? '#ffd98a' : trim });
      }
    });
    return out;
  }, [pieces, faded]);
  useLayoutEffect(() => {
    for (const kind of ['flowers', 'diamonds'] as const) {
      const m = prints.current[kind];
      motifs[kind].forEach((p, i) => m?.setColorAt(i, tint.set(p.color)));
      if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }, [motifs]);
  // each piece's place and tilt without its size, and how much of its width is left, for the print on it
  const spots = useMemo(() => pieces.map(() => ({ at: new Matrix4(), wide: 0.7, mid: 0 })), [pieces]);
  useLayoutEffect(() => {
    pieces.forEach((p, i) => mesh.current?.setColorAt(i, tint.set(p.color)));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [pieces]);
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    // the wind blows whatever the market does, but not on a halted plot
    const t = motion.halted ? 0 : clock.elapsedTime;
    // where the last piece of a streaming length ended
    let [endU, endY] = [0, 0];
    pieces.forEach(({ side, u, y, strip }, i) => {
      const bend = (k: number) => clothSway(t, k, top, strip);
      const out = HALF + bend(y);
      const lean = Math.atan2(bend(y - PIECE / 2) - bend(y + PIECE / 2), PIECE);
      dummy.rotation.set(side ? 0 : -lean, 0, side ? lean : 0);
      dummy.position.set(side ? out : u, y, side ? -u : out);
      dummy.scale.set(side ? 0.035 : 0.7, PIECE * 1.06, side ? 0.7 : 0.035);
      const tear = motion.torn > 0 ? TEARS[strip] : null;
      if (tear) {
        const cut = top * tear.cut;
        const below = cut - y;
        if (below > 0 && tear.streams) {
          // swings out sideways and streams, each piece hung from the end of the one above; pieces come from the top down
          if (below <= PIECE) [endU, endY] = [u, y + PIECE / 2];
          const swing = motion.torn * (0.95 * Math.min(1, below / 0.7) + wobble(Math.sin(t * 2.1 + strip)) * 0.14 + wobble(Math.sin(t * 4.4 - below * 2.2 + strip)) * 0.3 * Math.min(1, below));
          const along = endU - (Math.sin(swing) * PIECE) / 2;
          const down = endY - (Math.cos(swing) * PIECE) / 2;
          endU -= Math.sin(swing) * PIECE;
          endY -= Math.cos(swing) * PIECE;
          const clear = HALF + 0.16 + below * 0.12 * motion.torn;
          dummy.position.set(side ? clear : along, down, side ? -along : clear);
          dummy.rotation.set(side ? -swing : 0, 0, side ? 0 : -swing);
          const wide = 0.7 * Math.max(0.3, 1 - below * 0.16 * motion.torn);
          dummy.scale.set(side ? 0.035 : wide, PIECE * 1.3, side ? wide : 0.035);
        } else if (below > 0) {
          // blown clean away, from the bottom up
          if (y < cut * motion.torn) dummy.scale.setScalar(0.0001);
        } else if (!tear.streams && below > -PIECE * 3) {
          // a ragged edge: the last pieces narrow to a point at one side or the other
          const wide = 0.7 * (1 - motion.torn * (1 - (0.22 - (below / (PIECE * 3)) * 0.7)));
          const shift = ((0.7 - wide) / 2) * (strip % 2 ? 1 : -1);
          if (side) {
            dummy.scale.z = wide;
            dummy.position.z -= shift;
          } else {
            dummy.scale.x = wide;
            dummy.position.x += shift;
          }
        }
      }
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (PRINTS[strip]) {
        const spot = spots[i];
        spot.wide = side ? dummy.scale.z : dummy.scale.x;
        spot.mid = tear && !tear.streams ? (side ? -dummy.position.z : dummy.position.x) - u : 0;
        // the print stays where it was on the cloth when an edge is torn off
        if (side) dummy.position.z += spot.mid;
        else dummy.position.x -= spot.mid;
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        spot.at.copy(dummy.matrix);
      }
    });
    m.instanceMatrix.needsUpdate = true;
    for (const kind of ['flowers', 'diamonds'] as const) {
      const print = prints.current[kind];
      if (!print) continue;
      motifs[kind].forEach(({ piece, at, across, size }, i) => {
        const { at: spot, wide, mid } = spots[piece];
        // gone where the cloth has torn away under it
        if (Math.abs(across - mid) + size * 0.6 > wide / 2) print.setMatrixAt(i, NOTHING);
        else print.setMatrixAt(i, place.multiplyMatrices(spot, at));
      });
      print.instanceMatrix.needsUpdate = true;
    }
  });
  const posts: [number, number][] = [-1, 1].flatMap((x) => [-1, 1].map((z): [number, number] => [x * (HALF - 0.08), z * (HALF - 0.08)]));
  const levels = Math.max(2, Math.round(height / 1.5));
  return (
    <group position={[TEX.tower.at[0], 0, TEX.tower.at[1]]}>
      <Static>
        <Box size={[TEX.tower.w, 0.16, TEX.tower.w]} color={CONCRETE} />
        {posts.map(([x, z]) => (
          <Box key={`${x}${z}`} size={[0.15, height, 0.15]} at={[x, 0, z]} color={WOOD} />
        ))}
        {/* louvred boards on the two far sides, for the cloth to stand out against */}
        <Box size={[0.06, height - 0.3, TEX.tower.w - 0.2]} at={[-HALF + 0.06, 0.2, 0]} color="#e2d3b4" />
        <Box size={[TEX.tower.w - 0.2, height - 0.3, 0.06]} at={[0, 0.2, -HALF + 0.06]} color="#ecdfc4" />
        {Array.from({ length: levels }, (_, i) => {
          const y = (height / levels) * (i + 1) - 0.1;
          return (
            <group key={i}>
              <Box size={[TEX.tower.w - 0.1, 0.1, 0.1]} at={[0, y, HALF - 0.08]} color={WOOD} shadow={false} />
              <Box size={[0.1, 0.1, TEX.tower.w - 0.1]} at={[HALF - 0.08, y, 0]} color={WOOD} shadow={false} />
            </group>
          );
        })}
        <Box size={[TEX.tower.w + 0.36, 0.14, TEX.tower.w + 0.36]} at={[0, height, 0]} color={TRIM} />
        <Box size={[TEX.tower.w + 0.4, 0.09, TEX.tower.w + 0.4]} at={[0, height + 0.02, 0]} color={accent} shadow={false} />
        {studio ? <Studio y={height + 0.14} accent={accent} lit={!faded} /> : <Roof w={1.5} d={1.5} h={0.55} at={[0, height + 0.14, 0]} color={BRICK_DARK} />}
      </Static>
      <instancedMesh key={pieces.length} ref={mesh} args={[GEO.box, mat('#ffffff'), pieces.length]} frustumCulled={false} castShadow receiveShadow />
      {(['flowers', 'diamonds'] as const).map((kind) => (
        <instancedMesh
          key={`${kind}${motifs[kind].length}`}
          ref={(el) => {
            prints.current[kind] = el;
          }}
          args={[kind === 'flowers' ? FLOWER : DIAMOND, FLOWER_PAINT, motifs[kind].length]}
          frustumCulled={false}
          receiveShadow
        />
      ))}
    </group>
  );
}

/** Loose cloth drawn as a strip of flat folds, seen from both sides. */
export const RIBBON = new MeshStandardMaterial({ vertexColors: true, flatShading: true, side: DoubleSide, roughness: 0.9 });

/** The level-10 upgrade: the designers' studio on top of the tower, glass all round under a striped awning. */
function Studio({ y, accent, lit }: { y: number; accent: string; lit: boolean }) {
  const w = TEX.tower.w - 0.7;
  const n = 7;
  const step = (w + 0.5) / n;
  return (
    <group position={[0, y, 0]}>
      <Box size={[w, 0.62, w]} color={lit ? '#f3df9a' : '#5b6068'} />
      {[-1, -1 / 3, 1 / 3, 1].map((k) => (
        <group key={k}>
          <Box size={[0.07, 0.62, 0.07]} at={[(k * w) / 2, 0, w / 2]} color={WOOD} shadow={false} />
          <Box size={[0.07, 0.62, 0.07]} at={[w / 2, 0, (k * w) / 2]} color={WOOD} shadow={false} />
        </group>
      ))}
      {Array.from({ length: n }, (_, i) => {
        const c = i % 2 ? '#fff6e0' : accent;
        const at = -(w + 0.5) / 2 + step * (i + 0.5);
        return (
          <group key={i}>
            <Box size={[step, 0.1, w + 0.5]} at={[at, 0.62, 0]} color={c} />
            {/* the valance, hanging over both faces the camera sees */}
            <Box size={[step, 0.18, 0.04]} at={[at, 0.47, (w + 0.5) / 2]} color={c} shadow={false} />
            <Box size={[0.04, 0.18, step]} at={[(w + 0.5) / 2, 0.47, at]} color={c} shadow={false} />
          </group>
        );
      })}
    </group>
  );
}

// ── the yard ─────────────────────────────────────────────────────────────────

/** Raw cotton for the start of the line: strapped bales and a loose heap. Kept low, so the line shows over it. */
function Bales({ accent }: { accent: string }) {
  const { at, w, d } = TEX.bales;
  const bale = (x: number, y: number, z: number) => (
    <group key={`${x}${y}${z}`} position={[x, y, z]}>
      <Box size={[0.62, 0.27, 0.42]} color="#fbf8ef" rounded={0.06} />
      {[-0.16, 0.16].map((dx) => (
        <Box key={dx} size={[0.05, 0.28, 0.44]} at={[dx, 0, 0]} color={accent} shadow={false} />
      ))}
    </group>
  );
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#c3b9a6" shadow={false} />
        {[-1.7, -1.02, -0.34].flatMap((x) => [-0.27, 0.27].map((z) => bale(x, 0.05, z)))}
        {[-1.36, -0.68].map((x) => bale(x, 0.32, -0.2))}
        {(
          [
            [0.62, 0.14, 0.12, 0.27],
            [0.7, 0.16, -0.2, 0.28],
            [1.0, 0.18, 0.24, 0.3],
            [1.08, 0.2, -0.16, 0.32],
            [1.42, 0.14, 0.14, 0.27],
            [1.46, 0.12, -0.22, 0.22],
            [0.84, 0.36, 0.02, 0.26],
            [1.2, 0.36, 0.06, 0.24],
            [1.74, 0.09, 0.0, 0.16],
          ] as const
        ).map(([x, y, z, r], i) => (
          <Ball key={i} r={r} at={[x, y, z]} color="#fdfbf4" />
        ))}
      </Static>
    </group>
  );
}

function RackBase({ index }: { index: number }) {
  const { at, w, d } = TEX.racks[index];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#c3b9a6" shadow={false} />
        {[-0.4, 0.4].map((z) => (
          <Box key={z} size={[w - 0.1, 0.07, 0.12]} at={[0, 0.05, z]} color={WOOD} shadow={false} />
        ))}
      </Static>
    </group>
  );
}

const ROLLS = 11;

/** Finished cloth in rolls, ends to the camera, two high. A struggling company can't sell it, so it lies under a sheet. */
function Rack({ index, accent, seed, health }: ArchetypeProps & { index: number }) {
  const { at, w, d } = TEX.racks[index];
  const unsold = HEALTH.indexOf(health) <= 0;
  const colors = cloths(accent);
  const r = (w - 0.2) / ROLLS / 2;
  const x = (i: number) => -w / 2 + 0.1 + r * (2 * i + 1);
  return (
    <>
      <RackBase index={index} />
      <group position={[at[0], 0.12, at[1]]}>
        <Static>
          {unsold ? (
            <>
              <Box size={[w - 0.2, 0.34, d - 0.2]} color="#b5b0a2" rounded={0.08} />
              <Box size={[w * 0.6, 0.16, d - 0.4]} at={[0.2, 0.32, 0]} color="#bdb8aa" rounded={0.06} />
            </>
          ) : (
            [0, 1].flatMap((row) =>
              Array.from({ length: ROLLS - row }, (_, i) => {
                // a gap here and there on the top row
                if (row && (i * 3 + seed + index) % 5 === 0) return null;
                const c = colors[(i * 3 + row * 2 + seed + index) % 7];
                const px = x(i) + row * r;
                const y = r + row * r * 1.74;
                return (
                  <group key={`${row}${i}`} position={[px, y, 0]}>
                    <Cyl r={r * 0.97} h={d - 0.26} rot={[Math.PI / 2, 0, 0]} color={c} center />
                    <Cyl r={r * 0.36} h={d - 0.16} rot={[Math.PI / 2, 0, 0]} color="#e9d9b8" low center shadow={false} />
                  </group>
                );
              }),
            )
          )}
        </Static>
      </group>
    </>
  );
}

const VAT_SPOTS: [number, number][] = [-1.05, 0, 1.05].flatMap((x) => [-1, 0, 1].map((z): [number, number] => [x, z]));

/** Nine stone vats, each full of a different dye; dry when the company struggles. */
function DyeVats({ accent, health }: ArchetypeProps) {
  const full = HEALTH.indexOf(health) > 0;
  const { at, w, d } = TEX.vats;
  const dyes = [accent, '#f2b632', '#d8432f', '#2f9a8f', '#f08a3c', '#5a48b0', '#e0508f', '#3f86d6', '#8fbf3f'];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.12, d]} color="#c9b894" shadow={false} />
        {VAT_SPOTS.map(([x, z], i) => (
          <group key={i} position={[x, 0.12, z]}>
            <Cyl r={0.47} h={0.34} color="#d9c8a4" />
            <Cyl r={0.38} h={0.02} at={[0, 0.34, 0]} color={full ? dyes[i] : '#8a7c66'} shadow={false} />
          </group>
        ))}
        {/* a stirring pole left in two of them */}
        {full && [1, 6].map((i) => <Box key={i} size={[0.06, 1.0, 0.06]} at={[VAT_SPOTS[i][0] - 0.1, 0.3, VAT_SPOTS[i][1]]} rot={[0.25, 0, -0.3]} color={WOOD} />)}
      </Static>
    </group>
  );
}

const MODELS = 3;
const RUNWAY = { from: -1.55, to: 2.0, y: 0.3 };

/** An open-air fashion show: up to three models walking the runway in the mill's cloth, with an audience down both sides. */
function Catwalk({ accent, health }: ArchetypeProps) {
  const motion = useMotion();
  const models = useRef<(Group | null)[]>([]);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = TEX.catwalk;
  const colors = cloths(accent);
  useFrame(() => {
    const n = agentCount(motion, MODELS, 1);
    models.current.forEach((g, i) => {
      if (!g) return;
      g.visible = i < n;
      const f = (motion.t * 0.07 + i / MODELS) % 1;
      const out = f < 0.5;
      const s = out ? f * 2 : 2 - f * 2;
      g.position.set(RUNWAY.from + (RUNWAY.to - RUNWAY.from) * s, RUNWAY.y + Math.abs(wobble(Math.sin(motion.t * 6 + i))) * 0.03, out ? 0.16 : -0.16);
      g.rotation.y = out ? 0 : Math.PI;
    });
  });
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.06, d]} color={on ? '#8f7aa0' : '#a39a94'} shadow={false} />
        <Box size={[4.3, 0.24, 0.86]} at={[0.15, 0.06, 0]} color="#fbf8ef" />
        {[-0.45, 0.45].map((z) => (
          <Box key={z} size={[4.3, 0.1, 0.05]} at={[0.15, 0.22, z]} color={on ? '#ffd76a' : '#8d8a84'} glow={on ? 0.5 : 0} shadow={false} />
        ))}
        {/* the backdrop they come out from behind */}
        <Box size={[0.14, 1.5, 1.9]} at={[-2.05, 0.06, 0]} color={on ? accent : IDLE} />
        <Box size={[0.16, 1.06, 0.6]} at={[-2.04, 0.3, 0]} color="#3a3340" shadow={false} />
        <Box size={[0.2, 0.12, 2.0]} at={[-2.05, 1.5, 0]} color={TRIM} />
        {[-1, 1].map((side) => (
          <group key={side} position={[0.35, 0.06, side * 1.12]}>
            <Box size={[3.5, 0.16, 0.3]} color={WOOD} />
            {on &&
              Array.from({ length: 7 }, (_, i) =>
                (i + (side > 0 ? 2 : 0)) % 5 === 4 ? null : (
                  <group key={i} position={[-1.5 + i * 0.5, 0.16, 0]}>
                    <Cyl r={0.12} h={0.3} color={colors[(i * 2 + (side > 0 ? 3 : 0)) % 7]} low />
                    <Ball r={0.1} at={[0, 0.39, 0]} color="#c98d62" shadow={false} />
                  </group>
                ),
              )}
          </group>
        ))}
      </Static>
      {on &&
        Array.from({ length: MODELS }, (_, i) => (
          <group
            key={i}
            ref={(el) => {
              models.current[i] = el;
            }}
          >
            <Static moving single>
              {/* a long dress with a contrasting hem and a shawl */}
              <Cone r={0.21} h={0.66} color={colors[(i * 2) % 7]} />
              <Cyl r={0.2} h={0.07} color={colors[(i * 2 + 1) % 7]} shadow={false} />
              <Cyl r={0.11} h={0.18} at={[0, 0.42, 0]} color={colors[(i * 2 + 1) % 7]} low />
              <Ball r={0.11} at={[0, 0.72, 0]} color="#c98d62" shadow={false} />
              <Ball r={0.115} at={[-0.035, 0.75, 0]} color="#2a211c" shadow={false} />
            </Static>
          </group>
        ))}
    </group>
  );
}
