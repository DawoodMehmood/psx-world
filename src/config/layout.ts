import { SECTORS, type SectorId } from './sectors';

/**
 * City layout on a tile grid (1 tile = 1 world unit). Origin is the Exchange.
 * x grows to the screen's lower-right, z to the screen's lower-left.
 *
 * The city is a grid of blocks with an avenue between neighbours. The Exchange
 * has the middle one, [0, 0]; districts take the blocks around it, five by
 * five in all (`RING` blocks out from the Exchange each way), and the ones left
 * over are open ground. The avenues are the streets round a block, with only a
 * narrow green strip between them and its lots. To make room for more than 24
 * sectors, raise `RING`: land, avenues and the map editor follow.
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
/** An avenue is a double road: a carriageway each way, two lanes wide, with a double yellow line between them. */
const MEDIAN_HALF = 0.15;
const CARRIAGEWAY = 1.7;
export const AVENUE_HALF = MEDIAN_HALF + CARRIAGEWAY;
/** From the middle of an avenue to the middle of each carriageway. */
export const CARRIAGEWAY_AT = MEDIAN_HALF + CARRIAGEWAY / 2;
/** From an avenue's edge to the middle of the lane beside it, and of the lane beside the median. */
export const LANES_IN = [CARRIAGEWAY / 4, (CARRIAGEWAY * 3) / 4];
/** Land reserved per company: room for its biggest possible site (SPEC §3). */
export const LOT_SIZE = 14;
/** The streets between the lots inside a district, and the grass left between a street and the lots. */
const STREET_HALF = 1.2;
const KERB = 0.2;

/** Width of the green strip with trees between an avenue and the lots beside it: the breathing room between districts. */
const STRIP = 3.65;
/** From one lot to the next: the lot and the street between them. */
const CELL = LOT_SIZE + (STREET_HALF + KERB) * 2;
/** Where a district's lots start in (u, v), counted from the middle of the avenue. */
const FIRST_LOT = AVENUE_HALF + STRIP;
/** From one avenue to the next: three lots, the two streets between them, and a green strip on each side. */
export const BLOCK_PITCH = FIRST_LOT * 2 + CELL * 2 + LOT_SIZE;
/** A district's ground in (u, v): from the edge of one avenue to the edge of the next. */
const DISTRICT_MIN = AVENUE_HALF;
const DISTRICT_MAX = BLOCK_PITCH - AVENUE_HALF;
/** The two streets inside a district, between its 3 × 3 cells. The avenues are the streets round it. */
const STREET_LINES = [1, 2].map((i) => FIRST_LOT + CELL * i - STREET_HALF - KERB);

/** From the Exchange to the avenues on each side of its block. */
const FIRST_AVENUE = BLOCK_PITCH / 2;
/** How many blocks there are each way from the Exchange's. */
export const RING = 2;
/** From the Exchange to the avenue round the outside of the city. */
const OUTER_AVENUE = FIRST_AVENUE + BLOCK_PITCH * RING;
/** The Exchange's square, out to the edge of the avenues. */
export const SQUARE_HALF = FIRST_AVENUE - AVENUE_HALF;
/** Where the bronze bull and bear stand, on the paving in front of the Exchange's doors. */
export const STATUE_AT = { bull: [17, 0], bear: [0, 17] } as const;
/** Grass past the avenue at the edge of the city. */
const VERGE = 2.5;
/** Half-width of the city: all its blocks and the grass at their edge. */
export const CITY_HALF = OUTER_AVENUE + AVENUE_HALF + VERGE;

/** Which block each sector has. */
export type Cells = Record<SectorId, [number, number]>;
export const DEFAULT_CELLS = Object.fromEntries(SECTORS.map((s) => [s.id, s.cell])) as Cells;

/** The park's own place: the corner furthest from the Exchange. */
export const CORNER = 8;
/**
 * Where each sector's park is: in the corner, or on the ground of one of the
 * eight lots, which then has the corner instead.
 */
export type Parks = Record<SectorId, number>;
export const DEFAULT_PARKS = Object.fromEntries(SECTORS.map((s) => [s.id, CORNER])) as Parks;

let cells = DEFAULT_CELLS;
let parks = DEFAULT_PARKS;
/** Moves the sectors to other blocks and their parks to other lots (the map editor). Everything here follows; whatever is already drawn has to be drawn again. */
export function setLayout(nextCells: Cells, nextParks: Parks) {
  cells = nextCells;
  parks = nextParks;
}

/** Along one axis: the avenue a block is laid out from, and which way it runs from there. */
const axis = (cell: number) => (cell < 0 ? { o: -FIRST_AVENUE + (cell + 1) * BLOCK_PITCH, s: -1 } : { o: -FIRST_AVENUE + cell * BLOCK_PITCH, s: 1 });

function frame(sectorId: SectorId) {
  const [col, row] = cells[sectorId];
  return { x: axis(col), z: axis(row) };
}

/** The corner of a district farthest from its (u, v) origin, as signs of x and z. Its park and sign are there. */
export function outward(sectorId: SectorId): [number, number] {
  const { x, z } = frame(sectorId);
  return [x.s, z.s];
}

/**
 * Lot origins in (u, v), nearest the Exchange first. A district is a 3 × 3
 * grid of cells: eight lots and the park in the far corner. Lots 0–2 sit
 * where the original three always did, and the first four make a square.
 */
/** The nine places in a district's 3 × 3 grid, [column, row] counted from the corner nearest the Exchange: one for each lot, then the park's corner. */
const PLACES: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1],
  [2, 0],
  [0, 2],
  [2, 1],
  [1, 2],
  [2, 2],
];
/** Number of lots a district has room for. */
export const LOT_COUNT = PLACES.length - 1;

/** The place a lot has, given where the park is. */
const placeOf = (plot: number, park: number) => (plot === park ? CORNER : plot);
const placeUv = (place: number) => PLACES[place].map((n) => FIRST_LOT + CELL * n) as [number, number];

function uvRect(sectorId: SectorId, u0: number, v0: number, u1: number, v1: number): Rect {
  const { x, z } = frame(sectorId);
  const xs = [x.o + x.s * u0, x.o + x.s * u1];
  const zs = [z.o + z.s * v0, z.o + z.s * v1];
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export function lotRect(sectorId: SectorId, plot: number): Rect {
  const [u, v] = placeUv(placeOf(plot, parks[sectorId]));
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
  // positions are sums of tenths: without rounding, lots side by side differ in the last digit
  return Math.round((x + z) * 1000) / 1000;
}

/** Centre of a lot on the ground: where the camera looks when it flies to a company. */
export function lotCenter(sectorId: SectorId, plot: number): [number, number] {
  return center(lotRect(sectorId, plot));
}

export function parkRect(sectorId: SectorId): Rect {
  const [u, v] = placeUv(parks[sectorId]);
  return uvRect(sectorId, u, v, u + LOT_SIZE, v + LOT_SIZE);
}

/**
 * Where the district's name sign stands: near the park corner farthest from
 * the Exchange. The camera never rotates, and from there no tower stands
 * between the sign and the camera.
 */
export function signSpot(sectorId: SectorId): [number, number] {
  const { x, z } = frame(sectorId);
  const [u, v] = placeUv(parks[sectorId]).map((n) => n + LOT_SIZE - 2.5);
  return [x.o + x.s * u, z.o + z.s * v];
}

export function districtRect(sectorId: SectorId): Rect {
  return uvRect(sectorId, DISTRICT_MIN, DISTRICT_MIN, DISTRICT_MAX, DISTRICT_MAX);
}

/** The streets inside a district, two each way, running from avenue to avenue. */
export function districtStreets(sectorId: SectorId): Rect[] {
  return STREET_LINES.flatMap((line) => [
    uvRect(sectorId, DISTRICT_MIN, line - STREET_HALF, DISTRICT_MAX, line + STREET_HALF),
    uvRect(sectorId, line - STREET_HALF, DISTRICT_MIN, line + STREET_HALF, DISTRICT_MAX),
  ]);
}

/** The city's land. */
export const LAND: Rect = { minX: -CITY_HALF, maxX: CITY_HALF, minZ: -CITY_HALF, maxZ: CITY_HALF };

/** The avenues: one along every side of every block, each running right across the city. */
export function avenues(): Rect[] {
  const a = AVENUE_HALF;
  const w = OUTER_AVENUE + a;
  // measured out from the middle both ways, so the two sides match to the last digit
  const lines = Array.from({ length: RING + 1 }, (_, i) => FIRST_AVENUE + i * BLOCK_PITCH);
  return [...lines.map((at) => -at), ...lines].flatMap((at) => [
    { minX: at - a, maxX: at + a, minZ: -w, maxZ: w },
    { minX: -w, maxX: w, minZ: at - a, maxZ: at + a },
  ]);
}

export const alongX = (r: Rect) => r.maxX - r.minX > r.maxZ - r.minZ;

/** Where the double yellow line runs down the middle of the avenues (both lines fit inside), open where another avenue crosses or a street comes in. */
export function centerLines(): Rect[] {
  const roads = avenues();
  // a street stops at the avenue's edge, so stretch it to the middle
  const streets = SECTORS.flatMap((s) => districtStreets(s.id)).map((s) => inflate(s, AVENUE_HALF + 0.01));
  return roads.flatMap((avenue) => {
    const flat = alongX(avenue);
    const [from, to] = flat ? [avenue.minX, avenue.maxX] : [avenue.minZ, avenue.maxZ];
    const [cx, cz] = center(avenue);
    const m = MEDIAN_HALF;
    const piece = (a: number, b: number): Rect => (flat ? { minX: a, maxX: b, minZ: cz - m, maxZ: cz + m } : { minX: cx - m, maxX: cx + m, minZ: a, maxZ: b });
    const gaps = [...roads, ...streets]
      .filter((r) => overlaps(r, piece(from, to)) && alongX(r) !== flat)
      .map((r) => (flat ? [r.minX, r.maxX] : [r.minZ, r.maxZ]))
      .sort((a, b) => a[0] - b[0]);
    const out: Rect[] = [];
    let start = from;
    for (const [open, close] of [...gaps, [to, to]]) {
      if (open - start > 1) out.push(piece(start, open));
      start = Math.max(start, close);
    }
    return out;
  });
}

/** Columns and rows of blocks, back to front. */
export const STEPS = Array.from({ length: RING * 2 + 1 }, (_, i) => i - RING);
/** How far out from the Exchange a block is. */
const ringOf = ([col, row]: readonly [number, number]) => Math.max(Math.abs(col), Math.abs(row));
/** The blocks a sector can stand on: all but the Exchange's, nearest first. */
export const BLOCKS: [number, number][] = STEPS.flatMap((row) => STEPS.filter((col) => col !== 0 || row !== 0).map((col): [number, number] => [col, row])).sort((a, b) => ringOf(a) - ringOf(b));

/** The ground of any block, from the edge of one avenue to the edge of the next. */
export function blockRect([col, row]: readonly [number, number]): Rect {
  return inflate({ minX: col * BLOCK_PITCH, maxX: col * BLOCK_PITCH, minZ: row * BLOCK_PITCH, maxZ: row * BLOCK_PITCH }, SQUARE_HALF);
}

/** The blocks no sector stands on now. */
export const openBlocks = () => BLOCKS.filter((b) => !SECTORS.some((s) => cells[s.id].join() === b.join()));

/** Where something in a district's own grid stands on the map, [column, row] from the block's back corner. A block left of or behind the Exchange is mirrored. */
const flip = ([col, row]: readonly [number, number], [c, r]: readonly [number, number]): [number, number] => [c < 0 ? 2 - col : col, r < 0 ? 2 - row : row];

/** A lot's place in its block as seen on a map, [column, row] from the back corner, for a sector on the given block. */
export const lotOnMap = (cell: readonly [number, number], plot: number, park: number) => flip(PLACES[placeOf(plot, park)], cell);
/** The same for the park. */
export const parkOnMap = (cell: readonly [number, number], park: number) => flip(PLACES[park], cell);

/** For a sector that moves from one block to another: its park, and the new number of each lot, that keep everything in the same place on the map. */
export function layoutAfterMove(park: number, from: readonly [number, number], to: readonly [number, number]): { park: number; lot: (plot: number) => number } {
  const move = (place: number) => {
    const [col, row] = flip(flip(PLACES[place], from), to);
    return PLACES.findIndex(([c, r]) => c === col && r === row);
  };
  const next = move(park);
  return {
    park: next,
    lot: (plot) => {
      const place = move(placeOf(plot, park));
      return place === CORNER ? next : place;
    },
  };
}

export const center = (r: Rect): [number, number] => [(r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2];

export function overlaps(a: Rect, b: Rect): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

export function inflate(r: Rect, by: number): Rect {
  return { minX: r.minX - by, maxX: r.maxX + by, minZ: r.minZ - by, maxZ: r.maxZ + by };
}
