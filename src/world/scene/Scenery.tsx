import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { createRng } from '../../engine/rng';
import { useRosterStore } from '../../store/useRosterStore';
import { avenues, inflate, overlaps, parkRect, lotRect, districtStreets, center, blockRect, BLOCKS, openBlocks, outward, signSpot, LANES_IN, LOT_SIZE, SQUARE_HALF, type Rect } from '../../config/layout';
import { PAVED } from '../buildings/Exchange';
import { STREET_X } from '../buildings/sitePlan';
import { SECTORS, type SectorId } from '../../config/sectors';
import { Blob, Box, Car, Cone, Cyl, Trees, type Vec3 } from '../kit';
import { Static } from '../Static';
import { District } from './District';
import { SectorSign } from './SectorSign';
import { badForTree, BUSH_R, BUSHES } from './parkPlan';
import { ambient } from '../calm';

const TREE_GREENS = ['#4fa83d', '#5cb84a', '#3f9a3a', '#6cc04f'];

/** `taken` is the lots with a company on them, as "sector plot". */
function blockedRects(taken: string[]): Rect[] {
  // Occupied lots are left alone: each company draws its own reserved land and trees. The spare lots take scenery like any open ground.
  const plots = taken.map((lot) => {
    const [id, plot] = lot.split(' ');
    return lotRect(id as SectorId, Number(plot));
  });
  const paved = PAVED / 2;
  const plaza: Rect = { minX: -paved, maxX: paved, minZ: -paved, maxZ: paved };
  const roads = [...avenues(), ...SECTORS.flatMap((s) => districtStreets(s.id))];
  const signs = SECTORS.map((s) => {
    const [x, z] = signSpot(s.id);
    return { minX: x - 1.6, maxX: x + 1.6, minZ: z - 1.6, maxZ: z + 1.6 };
  });
  // the middle of each park holds the district landmark, lamps and bunting
  const landmarks = SECTORS.map((s) => {
    const [x, z] = center(parkRect(s.id));
    return { minX: x - 3.8, maxX: x + 3.8, minZ: z - 3.8, maxZ: z + 3.8 };
  });
  const bushes = SECTORS.flatMap((s) => {
    const [x, z] = center(parkRect(s.id));
    return BUSHES.map(([bx, bz]) => inflate({ minX: x + bx, maxX: x + bx, minZ: z + bz, maxZ: z + bz }, BUSH_R));
  });
  const water = ponds().flatMap(({ x, z, size }) => POND.map(([px, pz, r]) => inflate({ minX: x + px * size, maxX: x + px * size, minZ: z + pz * size, maxZ: z + pz * size }, r * size)));
  return [...plots, plaza, ...roads, ...signs, ...landmarks, ...bushes, ...water].map((r) => inflate(r, 0.7));
}

/** Where vehicles come and go: from each taken lot's bays, along its right side, out to the street. A crown reaches 0.9 round its trunk. */
function driveways(taken: string[]): Rect[] {
  return taken.map((lot) => {
    const [id, plot] = lot.split(' ');
    const r = lotRect(id as SectorId, Number(plot));
    return inflate({ minX: r.maxX, maxX: r.minX + STREET_X + 1.8, minZ: r.minZ, maxZ: r.maxZ }, 0.9);
  });
}

/** Trees on each block, before the roads and sites take their share: more where nothing stands. */
const FOREST = { district: 40, open: 58 };
/** Open blocks with a pond on them, picked so that no two are side by side, and where in the block it is: [x, z, size]. */
const PONDS: Record<string, [number, number, number]> = { '-2,-1': [7, -6, 1.1], '0,-2': [-8, 5, 1], '2,-2': [4, 6, 1.15], '-2,1': [-4, 8, 1], '-1,2': [8, -5, 1.1], '1,2': [-7, -4, 1] };
/** Two rounds that overlap, so the shore isn't a circle: [x, z, radius]. */
const POND: [number, number, number][] = [
  [0, 0, 5.2],
  [4.6, 2.4, 3.7],
  [-3.4, 3.2, 3.2],
];

/** The ponds on blocks that are open now. */
function ponds() {
  return openBlocks().flatMap((b) => {
    const pond = PONDS[b.join()];
    if (!pond) return [];
    const [x, z] = center(blockRect(b));
    return [{ key: b.join(), x: x + pond[0], z: z + pond[1], size: pond[2] }];
  });
}

/** A pond with a sandy shore, reeds and stones. */
function Pond({ x, z, size }: { x: number; z: number; size: number }) {
  return (
    <group position={[x, 0, z]} scale={[size, 1, size]}>
      {POND.map(([px, pz, r], i) => (
        <group key={i} position={[px, 0, pz]}>
          <Cyl r={r + 0.5} h={0.03} at={[0, -0.005 + i * 0.004, 0]} color="#dccb98" shadow={false} />
          <Cyl r={r} h={0.03} at={[0, 0.02 + i * 0.004, 0]} color="#6fc0de" shadow={false} />
          <Cyl r={r * 0.62} h={0.03} at={[0, 0.034 + i * 0.004, 0]} color="#8fd3ea" shadow={false} />
        </group>
      ))}
      {[[-5.2, -1.6], [-4.8, -2.3], [8.1, 1.2], [7.7, 0.4], [1.2, -5.3], [-6.4, 4.6]].map(([rx, rz], i) => (
        <group key={i} position={[rx, 0, rz]}>
          {i % 2 ? <Blob size={[0.5, 0.32, 0.42]} at={[0, 0.16, 0]} color="#b9b3a6" /> : [-0.18, 0, 0.16].map((dx, k) => <Cone key={k} r={0.1} h={0.9 - k * 0.15} at={[dx, 0, k * 0.12]} color="#4f9a45" />)}
        </group>
      ))}
    </group>
  );
}

/** Seeded trees on the free grass of one block and half of the avenues round it. */
function scatter(land: Rect, count: number, seed: number, blocked: Rect[]) {
  const rng = createRng(seed);
  const [cx, cz] = center(land);
  const parks = SECTORS.map((s) => center(parkRect(s.id)));
  const out: { at: Vec3; size: number; color: string }[] = [];
  for (let tries = 0; out.length < count && tries < 12000; tries++) {
    const x = cx + (rng() * 2 - 1) * ((land.maxX - land.minX) / 2 - 1);
    const z = cz + (rng() * 2 - 1) * ((land.maxZ - land.minZ) / 2 - 1);
    const spot: Rect = { minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6 };
    if (blocked.some((b) => overlaps(b, spot))) continue;
    if (parks.some(([px, pz]) => badForTree(x - px, z - pz))) continue;
    if (out.some((t) => Math.hypot(t.at[0] - x, t.at[2] - z) < 1.5)) continue;
    out.push({ at: [x, 0, z], size: 0.75 + rng() * 0.5, color: TREE_GREENS[Math.floor(rng() * TREE_GREENS.length)] });
  }
  return out;
}

/** Scattered trees, plus a small park in each district. */
export function Scenery() {
  // the trees are planted again only when a lot fills up or empties, not when two companies trade places
  const taken = useRosterStore((s) => SECTORS.flatMap(({ id }) => s.roster[id].flatMap((t, plot) => (t ? [`${id} ${plot}`] : []))).join('|'));
  const trees = useMemo(() => {
    const blocked = blockedRects(taken.split('|'));
    const open = new Set(openBlocks().map((b) => b.join()));
    const ways = driveways(taken.split('|'));
    // taken out afterwards, so that every other tree stays where it was
    return [[0, 0] as [number, number], ...BLOCKS]
      .flatMap((b, i) => scatter(blockRect(b), open.has(b.join()) ? FOREST.open : FOREST.district, 42 + i, blocked))
      .filter(({ at: [x, , z] }) => !ways.some((w) => x > w.minX && x < w.maxX && z > w.minZ && z < w.maxZ));
  }, [taken]);

  return (
    <group>
      {SECTORS.map((s) => (
        <group key={s.id}>
          <Park rect={parkRect(s.id)} corner={outward(s.id)} />
          <SectorSign sector={s} />
          <District sector={s} />
        </group>
      ))}
      <Trees trees={trees} />
      <Static>
        {ponds().map(({ key, ...pond }) => (
          <Pond key={key} {...pond} />
        ))}
      </Static>
      <RingTraffic />
    </group>
  );
}

/** A bush's lumps of leaves, [x, z, height of the middle, half-width, half-height, green]: a big one in the middle and smaller ones leaning on it, all sunk a little into the ground. */
const BUSH: [number, number, number, number, number, string][] = [
  [0, 0, 0.32, 0.54, 0.5, '#4c9e46'],
  [0.42, 0.14, 0.15, 0.38, 0.36, '#5cb84a'],
  [-0.4, 0.2, 0.18, 0.4, 0.38, '#439541'],
  [0.06, 0.42, 0.1, 0.35, 0.31, '#58b04a'],
  [0.1, -0.42, 0.16, 0.38, 0.36, '#439541'],
];

/** A low, uneven clump of leaves with the trees' facets. `turn` keeps two from looking the same. */
function Bush({ at, turn }: { at: Vec3; turn: number }) {
  return (
    <group position={at} rotation={[0, turn, 0]}>
      {BUSH.map(([x, z, y, wide, tall, color], i) => (
        <Blob key={i} size={[wide, tall, wide]} at={[x, y, z]} rot={[0.2, i * 1.3, 0.15]} color={color} />
      ))}
    </group>
  );
}

/** District park: a path cross with planters. The outer corner is left clear for the district sign. */
function Park({ rect, corner }: { rect: Rect; corner: [number, number] }) {
  const [x, z] = center(rect);
  return (
    <group position={[x, 0, z]}>
      <Static>
      <Box size={[1.2, 0.05, LOT_SIZE - 1]} color="#ede3c8" shadow={false} />
      <Box size={[LOT_SIZE - 1, 0.05, 1.2]} color="#ede3c8" shadow={false} />
      <Cyl r={2.2} h={0.06} color="#ede3c8" shadow={false} />
      {BUSHES
        .filter(([dx, dz]) => !(Math.sign(dx) === corner[0] && Math.sign(dz) === corner[1]))
        .map(([dx, dz]) => (
          <Bush key={`${dx}${dz}`} at={[dx, 0, dz]} turn={dx * 0.3 + dz * 0.2} />
        ))}
      </Static>
    </group>
  );
}

/** The two lanes on the Exchange's side of the avenues around its block; the districts' cars have the other carriageway. */
const RING_LANES = LANES_IN.map((d) => SQUARE_HALF + d);
const RING_CARS = 8;
/** Laps a second. One speed for all, so nobody drives through the car in front. */
const RING_SPEED = 0.007;
const CAR_COLORS = ['#e8524a', '#f0c94a', '#4a90e2', '#f4f4f4', '#7bc96f', '#ff9f43'];

/** Position and heading on a square loop of half-size `h` at progress s ∈ [0, 1). */
function onSquare(h: number, s: number): [number, number, number] {
  const side = Math.floor(s * 4);
  const t = s * 4 - side;
  const a = -h + 2 * h * t;
  switch (side) {
    case 0:
      return [a, h, 0];
    case 1:
      return [h, -a, Math.PI / 2];
    case 2:
      return [-a, -h, Math.PI];
    default:
      return [-h, a, -Math.PI / 2];
  }
}

/** Ambient cars circling the Exchange on the avenues, keeping left, against the districts' cars on the far carriageway. */
function RingTraffic() {
  const refs = useRef<(Group | null)[]>([]);
  const cars = useMemo(
    () =>
      Array.from({ length: RING_CARS }, (_, i) => ({
        offset: (i + (i % 3) * 0.2) / RING_CARS,
        color: CAR_COLORS[i % CAR_COLORS.length],
      })),
    [],
  );
  const time = useRef(0);
  useFrame((_, frameDt) => {
    const t = (time.current += ambient(Math.min(frameDt, 0.1)));
    cars.forEach((c, i) => {
      const g = refs.current[i];
      if (!g) return;
      const s = (((c.offset + t * RING_SPEED) % 1) + 1) % 1;
      const [x, z, heading] = onSquare(RING_LANES[i % 2], s);
      g.position.set(x, 0.05, z);
      g.rotation.y = heading;
    });
  });
  return (
    <>
      {cars.map((c, i) => (
        <group key={i} ref={(el) => {
            refs.current[i] = el;
          }} scale={0.8}>
          <Car color={c.color} />
        </group>
      ))}
    </>
  );
}
