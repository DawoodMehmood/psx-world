import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { createRng } from '../../engine/rng';
import { useRosterStore } from '../../store/useRosterStore';
import { avenues, inflate, overlaps, parkRect, lotRect, districtStreets, center, outward, signSpot, LAND, LANES_IN, LOT_SIZE, SQUARE_HALF, type Rect } from '../../config/layout';
import { PAVED } from '../buildings/Exchange';
import { SECTORS, type SectorId } from '../../config/sectors';
import { Box, Car, Cyl, Trees, Ball, type Vec3 } from '../kit';
import { Static } from '../Static';
import { District } from './District';
import { SectorSign } from './SectorSign';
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
  return [...plots, plaza, ...roads, ...signs, ...landmarks].map((r) => inflate(r, 0.7));
}

/** Trees on the middle nine blocks, and on each outer one. */
const FOREST = { middle: 430, block: 40 };

/** Seeded trees on the free grass of one piece of land. */
function scatter(land: Rect, count: number, seed: number, blocked: Rect[]) {
  const rng = createRng(seed);
  const [cx, cz] = center(land);
  const out: { at: Vec3; size: number; color: string }[] = [];
  for (let tries = 0; out.length < count && tries < 12000; tries++) {
    const x = cx + (rng() * 2 - 1) * ((land.maxX - land.minX) / 2 - 1);
    const z = cz + (rng() * 2 - 1) * ((land.maxZ - land.minZ) / 2 - 1);
    const spot: Rect = { minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6 };
    if (blocked.some((b) => overlaps(b, spot))) continue;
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
    return LAND.flatMap((land, i) => scatter(land, i === 0 ? FOREST.middle : FOREST.block, 42 + i, blocked));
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
      <RingTraffic />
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
      {[
        [-4.5, -4.5],
        [4.5, 4.5],
        [-4.5, 4.5],
        [4.5, -4.5],
      ]
        .filter(([dx, dz]) => !(Math.sign(dx) === corner[0] && Math.sign(dz) === corner[1]))
        .map(([dx, dz]) => (
        <Ball key={`${dx}${dz}`} r={0.55} at={[dx, 0.4, dz]} color="#4c9e46" />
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
