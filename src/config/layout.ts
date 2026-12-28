import { SECTOR_BY_ID, SECTORS, type SectorId } from './sectors';

/**
 * City layout on a tile grid (1 tile = 1 world unit). Origin is the Exchange.
 * x grows to the screen's lower-right, z to the screen's lower-left.
 *
 * The city is a grid of blocks with an avenue between neighbours. The Exchange
 * has the middle one, [0, 0]; districts take the eight around it, and those
 * without one are open ground. Free now: [-1, -1] and [1, 1]. A block
 * further out (a 2 or -2 in its `cell`, in sectors.ts) adds its own land and
 * avenues when it is used.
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

/** What zoom levels and hearing distance are measured in: at zoom 1 a square of this half-width fills the view. */
export const VIEW_HALF = 60;
/** Half-width of the ground the opening view shows. */
export const OPENING_HALF = 56;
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

/** From the Exchange to the avenues on each side of its block. */
const FIRST_AVENUE = BLOCK_PITCH / 2;
/** The Exchange's square, out to the middle of the street around it. */
export const SQUARE_HALF = FIRST_AVENUE - DISTRICT_MIN;
/** Half-width of the nine middle blocks and the grass at their edge. */
export const CITY_HALF = FIRST_AVENUE + DISTRICT_MAX + 2;

/** Along one axis: the avenue a block is laid out from, and which way it runs from there. */
const axis = (cell: number) => (cell < 0 ? { o: -FIRST_AVENUE + (cell + 1) * BLOCK_PITCH, s: -1 } : { o: -FIRST_AVENUE + cell * BLOCK_PITCH, s: 1 });

function frame(sectorId: SectorId) {
  const [col, row] = SECTOR_BY_ID[sectorId].cell;
  return { x: axis(col), z: axis(row) };
}

/** The corner of a district farthest from its (u, v) origin, as signs of x and z. Its park and sign are there. */
export function outward(sectorId: SectorId): [number, number] {
  const { x, z } = frame(sectorId);
  return [x.s, z.s];
}

/** Blocks outside the middle nine. */
const OUTER = SECTORS.filter((s) => s.cell.some((c) => Math.abs(c) > 1));

/**
 * Lot origins in (u, v), nearest the Exchange first. A district is a 3 × 3
 * grid of cells: eight lots and the park in the far corner. Lots 0–2 sit
 * where the original three always did, and the first four make a square.
 */
const LOT_UV: [number, number][] = [
  [11, 11],
  [27, 11],
  [11, 27],
  [27, 27],
  [43, 11],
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

/** How near the camera a lot is: it looks from +x, +z, so a lot with a smaller number is further back, and a taller one in front can hide it. */
export function lotDepth(sectorId: SectorId, plot: number): number {
  const [x, z] = lotBackCorner(sectorId, plot);
  return x + z;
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

/** Grass past the avenue where an outer block's side is the edge of the city. */
const VERGE = 2.5;

/** All the land there is: the middle nine blocks, then a piece for each outer block, reaching back to the land before it. */
export const LAND: Rect[] = [
  { minX: -CITY_HALF, maxX: CITY_HALF, minZ: -CITY_HALF, maxZ: CITY_HALF },
  ...OUTER.map((s) => {
    const [u, v] = s.cell.map((c) => (Math.abs(c) > 1 ? [DISTRICT_MAX + 2 - BLOCK_PITCH, DISTRICT_MAX + 2] : [-VERGE, c === 0 ? BLOCK_PITCH + VERGE : DISTRICT_MAX + 2]));
    return uvRect(s.id, u[0], v[0], u[1], v[1]);
  }),
];

const sameRect = (a: Rect, b: Rect) => a.minX === b.minX && a.maxX === b.maxX && a.minZ === b.minZ && a.maxZ === b.maxZ;

/** The avenues: two each way past the Exchange's block, then those along the sides of each outer block (one that two blocks share is listed once). */
export function avenues(): Rect[] {
  const a = AVENUE_HALF;
  const w = CITY_HALF - 1;
  const end = DISTRICT_MAX + 1;
  const all: Rect[] = [
    ...[-FIRST_AVENUE, FIRST_AVENUE].flatMap((at) => [
      { minX: at - a, maxX: at + a, minZ: -w, maxZ: w },
      { minX: -w, maxX: w, minZ: at - a, maxZ: at + a },
    ]),
    ...OUTER.flatMap((s) => {
      // past the middle an avenue carries on from where the last one stopped
      const [u, v] = s.cell.map((c) => (Math.abs(c) > 1 ? [end - BLOCK_PITCH, end] : [-a, c === 0 ? BLOCK_PITCH + a : end]));
      const lines = (c: number) => (c === 0 ? [0, BLOCK_PITCH] : [0]);
      return [...lines(s.cell[0]).map((at) => uvRect(s.id, at - a, v[0], at + a, v[1])), ...lines(s.cell[1]).map((at) => uvRect(s.id, u[0], at - a, u[1], at + a))];
    }),
  ];
  return all.filter((x, i) => all.findIndex((y) => sameRect(x, y)) === i);
}

/** Streets over the avenue between every two blocks in use that are side by side, the Exchange's included. */
function links(): Rect[] {
  const cells: [number, number][] = [[0, 0], ...SECTORS.map((s) => s.cell)];
  const used = (col: number, row: number) => cells.some((c) => c[0] === col && c[1] === row);
  const reach = DISTRICT_MIN - STREET_HALF;
  // the two inner streets of a district, measured from the middle of its block
  const lines = STREET_LINES.slice(1, -1).map((l) => l - FIRST_AVENUE);
  return cells.flatMap(([col, row]) => {
    const [x, z] = [col * BLOCK_PITCH, row * BLOCK_PITCH];
    const [ax, az] = [x + FIRST_AVENUE, z + FIRST_AVENUE];
    return lines.flatMap((l) => [
      ...(used(col + 1, row) ? [{ minX: ax - reach, maxX: ax + reach, minZ: z + l - STREET_HALF, maxZ: z + l + STREET_HALF }] : []),
      ...(used(col, row + 1) ? [{ minX: x + l - STREET_HALF, maxX: x + l + STREET_HALF, minZ: az - reach, maxZ: az + reach }] : []),
    ]);
  });
}

/** The street around the Exchange's square. */
function squareStreets(): Rect[] {
  const inner = SQUARE_HALF - STREET_HALF;
  const outer = SQUARE_HALF + STREET_HALF;
  return [
    { minX: -outer, maxX: outer, minZ: -outer, maxZ: -inner },
    { minX: -outer, maxX: outer, minZ: inner, maxZ: outer },
    { minX: -outer, maxX: -inner, minZ: -inner, maxZ: inner },
    { minX: inner, maxX: outer, minZ: -inner, maxZ: inner },
  ];
}

/** The street around the Exchange, the avenues, and the streets that join neighbouring blocks. */
export function mainRoads(): Rect[] {
  return [...squareStreets(), ...avenues(), ...links()];
}

export const center = (r: Rect): [number, number] => [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];

export function overlaps(a: Rect, b: Rect): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export function inflate(r: Rect, by: number): Rect {
  return { minX: r.minX - by, maxX: r.maxX + by, minZ: r.minZ - by, maxZ: r.maxZ + by };
}
