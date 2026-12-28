import { SECTOR_BY_ID, SECTORS, type SectorId } from './sectors';

/**
 * City layout on a tile grid (1 tile = 1 world unit). Origin is the Exchange.
 * x grows to the screen's lower-right, z to the screen's lower-left.
 *
 * The city is a grid of blocks, one district each, with an avenue between
 * neighbours. The first four blocks meet at the Exchange and make the original
 * square; each later one adds its own land, avenues and streets across to its
 * neighbour, all from the `cell` in sectors.ts. Next free block: [-1, -2],
 * beside power, which squares off the back of the city.
 *
 * Inside a district we use (u, v) = distance along x and z from the crossing at
 * its corner nearest the Exchange, so one layout works for every block.
 */

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Half-width of the original square. Zoom levels and hearing distance are measured from it, so new blocks don't change them. */
export const WORLD_HALF = 60;
export const PLAZA_HALF = 7;
export const RING_OUTER = 9;
export const AVENUE_HALF = 1;
/** Land reserved per company: room for its biggest possible site (SPEC §3). */
export const LOT_SIZE = 14;
const STREET_HALF = 0.8;

/** Street lines in (u, v): the district's edges and the streets between its 3 × 3 cells. */
const STREET_LINES = [10, 26, 42, 58];
const DISTRICT_MIN = STREET_LINES[0];
const DISTRICT_MAX = STREET_LINES[STREET_LINES.length - 1];
/** From one avenue to the next: a district and the green strip on each side of it. */
export const BLOCK_PITCH = DISTRICT_MIN + DISTRICT_MAX;

/** The crossing a district is laid out from, and which way it runs from there. */
function frame(sectorId: SectorId) {
  const axis = (cell: number) => (cell >= 0 ? { o: cell * BLOCK_PITCH, s: 1 } : { o: (cell + 1) * BLOCK_PITCH, s: -1 });
  const [col, row] = SECTOR_BY_ID[sectorId].cell;
  return { x: axis(col), z: axis(row) };
}

/** Which way a district runs from the Exchange: the signs of x and z. Its park and sign are in that corner. */
export function outward(sectorId: SectorId): [number, number] {
  const { x, z } = frame(sectorId);
  return [x.s, z.s];
}

/** Whether a district lies past the original square along x and along z. */
const beyond = (sectorId: SectorId): [boolean, boolean] => {
  const { x, z } = frame(sectorId);
  return [x.o !== 0, z.o !== 0];
};
const NEW_BLOCKS = SECTORS.map((s) => s.id).filter((id) => beyond(id).some(Boolean));

/**
 * Lot origins in (u, v), nearest the Exchange first. A district is a 3 × 3
 * grid of cells: eight lots and the park in the far corner. Lots 0–2 sit
 * where the original three always did.
 */
const LOT_UV: [number, number][] = [
  [11, 11],
  [27, 11],
  [11, 27],
  [43, 11],
  [27, 27],
  [11, 43],
  [43, 27],
  [27, 43],
];
const PARK_UV: [number, number] = [43, 43];

/** Number of lots a district has room for. */
export const LOT_COUNT = LOT_UV.length;

function uvRect(sectorId: SectorId, u0: number, v0: number, u1: number, v1: number): Rect {
  const { x, z } = frame(sectorId);
  const xs = [x.o + x.s * u0, x.o + x.s * u1];
  const zs = [z.o + z.s * v0, z.o + z.s * v1];
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export function lotRect(sectorId: SectorId, plot: number): Rect {
  const [u, v] = LOT_UV[plot];
  return uvRect(sectorId, u, v, u + LOT_SIZE, v + LOT_SIZE);
}

/**
 * A company's site of the given depth: the lot's full width, from its back
 * edge (−z, away from the camera) toward the front, so it grows toward the
 * camera and new buildings appear in front of old ones.
 */
export function siteRect(sectorId: SectorId, plot: number, depth: number): Rect {
  const lot = lotRect(sectorId, plot);
  return { minX: lot.minX, maxX: lot.maxX, minZ: lot.minZ, maxZ: lot.minZ + depth };
}

/**
 * The lot's back corner (−x, −z, farthest from the camera): the origin of site
 * coordinates. Sites extend into +x and +z from here, toward the camera.
 */
export function lotBackCorner(sectorId: SectorId, plot: number): [number, number] {
  const lot = lotRect(sectorId, plot);
  return [lot.minX, lot.minZ];
}

/** Centre of a lot on the ground: where the camera looks when it flies to a company. */
export function lotCenter(sectorId: SectorId, plot: number): [number, number] {
  return center(lotRect(sectorId, plot));
}

export function parkRect(sectorId: SectorId): Rect {
  const [u, v] = PARK_UV;
  return uvRect(sectorId, u, v, u + LOT_SIZE, v + LOT_SIZE);
}

/**
 * Where the district's name sign stands: near the park corner farthest from
 * the Exchange. The camera never rotates, and from there no tower stands
 * between the sign and the camera.
 */
export function signSpot(sectorId: SectorId): [number, number] {
  const { x, z } = frame(sectorId);
  const uv = PARK_UV[0] + LOT_SIZE - 2.5;
  return [x.o + x.s * uv, z.o + z.s * uv];
}

export function districtRect(sectorId: SectorId): Rect {
  return uvRect(sectorId, DISTRICT_MIN, DISTRICT_MIN, DISTRICT_MAX, DISTRICT_MAX);
}

/** Streets around every lot: a grid at STREET_LINES in both directions. */
export function districtStreets(sectorId: SectorId): Rect[] {
  const lo = DISTRICT_MIN - STREET_HALF;
  const hi = DISTRICT_MAX + STREET_HALF;
  return STREET_LINES.flatMap((line) => [
    uvRect(sectorId, lo, line - STREET_HALF, hi, line + STREET_HALF),
    uvRect(sectorId, line - STREET_HALF, lo, line + STREET_HALF, hi),
  ]);
}

/** Grass past the avenue where a new block's side is the edge of the city. */
const VERGE = 2.5;

/** All the land there is: the original square, then a piece for each new block, reaching back to the land before it. */
export const LAND: Rect[] = [
  { minX: -WORLD_HALF, maxX: WORLD_HALF, minZ: -WORLD_HALF, maxZ: WORLD_HALF },
  ...NEW_BLOCKS.map((id) => {
    const [bx, bz] = beyond(id);
    const near = WORLD_HALF - BLOCK_PITCH;
    return uvRect(id, bx ? near : -VERGE, bz ? near : -VERGE, WORLD_HALF, WORLD_HALF);
  }),
];

const sameRect = (a: Rect, b: Rect) => a.minX === b.minX && a.maxX === b.maxX && a.minZ === b.minZ && a.maxZ === b.maxZ;

/** The avenues: four from the Exchange, then the two along the inner sides of each new block (one that two blocks share is listed once). */
export function avenues(): Rect[] {
  const r = RING_OUTER;
  const a = AVENUE_HALF;
  const w = WORLD_HALF - 1;
  const all: Rect[] = [
    { minX: -a, maxX: a, minZ: -w, maxZ: -r },
    { minX: -a, maxX: a, minZ: r, maxZ: w },
    { minX: -w, maxX: -r, minZ: -a, maxZ: a },
    { minX: r, maxX: w, minZ: -a, maxZ: a },
    ...NEW_BLOCKS.flatMap((id) => {
      // past the square an avenue carries on from where the last one stopped
      const [fromX, fromZ] = beyond(id).map((b) => (b ? w - BLOCK_PITCH : -a));
      return [uvRect(id, -a, fromZ, a, w), uvRect(id, fromX, -a, w, a)];
    }),
  ];
  return all.filter((x, i) => all.findIndex((y) => sameRect(x, y)) === i);
}

/** Streets that carry on from a new block, over the avenue, into the district it is attached to. */
function links(): Rect[] {
  const gap = DISTRICT_MIN - STREET_HALF;
  return NEW_BLOCKS.flatMap((id) => {
    const [bx, bz] = beyond(id);
    return STREET_LINES.slice(1, -1).flatMap((line) => [
      ...(bx ? [uvRect(id, -gap, line - STREET_HALF, gap, line + STREET_HALF)] : []),
      ...(bz ? [uvRect(id, line - STREET_HALF, -gap, line + STREET_HALF, gap)] : []),
    ]);
  });
}

/** Ring road around the plaza, the avenues, and the streets that join new blocks to their neighbours. */
export function mainRoads(): Rect[] {
  const r = RING_OUTER;
  const p = PLAZA_HALF;
  return [
    { minX: -r, maxX: r, minZ: -r, maxZ: -p },
    { minX: -r, maxX: r, minZ: p, maxZ: r },
    { minX: -r, maxX: -p, minZ: -p, maxZ: p },
    { minX: p, maxX: r, minZ: -p, maxZ: p },
    ...avenues(),
    ...links(),
  ];
}

export const center = (r: Rect): [number, number] => [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];

export function overlaps(a: Rect, b: Rect): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export function inflate(r: Rect, by: number): Rect {
  return { minX: r.minX - by, maxX: r.maxX + by, minZ: r.minZ - by, maxZ: r.maxZ + by };
}
