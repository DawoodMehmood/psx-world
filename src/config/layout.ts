import { SECTOR_BY_ID, type SectorId } from './sectors';

/**
 * City layout on a tile grid (1 tile = 1 world unit). Origin is the Exchange.
 * x grows to the screen's lower-right, z to the screen's lower-left.
 *
 * Four districts fill the island's quadrants. Inside a district we use (u, v) =
 * distance along x and z from the district's origin (the Exchange for those
 * four), so the same layout works for every one. A fifth stands on its own
 * island at the end of the back avenue; the other three avenue ends are free.
 */

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Half-width of the main island. Zoom levels and hearing distance are measured from it, so new land doesn't change them. */
export const WORLD_HALF = 60;
/** The second island: a district wide, with a strip of grass round it. The gap is what keeps neighbouring districts out of each other's earshot. */
const SECOND_ISLAND: Rect = { minX: -26, maxX: 26, minZ: -119, maxZ: -67 };
/** All the land there is: the two islands and the causeway the back avenue crosses between them. */
export const LAND: Rect[] = [
  { minX: -WORLD_HALF, maxX: WORLD_HALF, minZ: -WORLD_HALF, maxZ: WORLD_HALF },
  SECOND_ISLAND,
  { minX: -2.5, maxX: 2.5, minZ: SECOND_ISLAND.maxZ, maxZ: -WORLD_HALF },
];
/** How far the back avenue runs: to the first street on the second island. */
export const BACK_AVENUE_END = 68.2;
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
  const { quadrant: [sx, sz], origin: [ox, oz] = [0, 0] } = SECTOR_BY_ID[sectorId];
  const xs = [ox + sx * u0, ox + sx * u1];
  const zs = [oz + sz * v0, oz + sz * v1];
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
  const { quadrant: [sx, sz], origin: [ox, oz] = [0, 0] } = SECTOR_BY_ID[sectorId];
  const uv = PARK_UV[0] + LOT_SIZE - 2.5;
  return [ox + sx * uv, oz + sz * uv];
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

/** Ring road around the plaza plus the two avenues that split the quadrants. */
export function mainRoads(): Rect[] {
  const r = RING_OUTER;
  const p = PLAZA_HALF;
  const a = AVENUE_HALF;
  const w = WORLD_HALF - 1;
  return [
    { minX: -r, maxX: r, minZ: -r, maxZ: -p },
    { minX: -r, maxX: r, minZ: p, maxZ: r },
    { minX: -r, maxX: -p, minZ: -p, maxZ: p },
    { minX: p, maxX: r, minZ: -p, maxZ: p },
    { minX: -a, maxX: a, minZ: -BACK_AVENUE_END, maxZ: -r },
    { minX: -a, maxX: a, minZ: r, maxZ: w },
    { minX: -w, maxX: -r, minZ: -a, maxZ: a },
    { minX: r, maxX: w, minZ: -a, maxZ: a },
  ];
}

export const center = (r: Rect): [number, number] => [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];

export function overlaps(a: Rect, b: Rect): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export function inflate(r: Rect, by: number): Rect {
  return { minX: r.minX - by, maxX: r.maxX + by, minZ: r.minZ - by, maxZ: r.maxZ + by };
}
