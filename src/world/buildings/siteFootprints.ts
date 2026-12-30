import { BAY_Z, PYLON_BASE } from './sitePlan';

/*
 * Ground footprints of everything that can stand on a bank, oil, tech, power, fertilizer, automobile, textile, food, pharmaceutical, steel, fuel, sugar or refinery site
 * (every tier, every upgrade), as plain rectangles in site coordinates, so
 * tests can check that nothing overlaps, nothing crowds the pad's edge and the
 * corners stay free for the event poles. Keep them in step with the site code:
 * when a part moves, move its rectangle too.
 */

export interface Rect {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const rect = (name: string, cx: number, cz: number, w: number, d: number): Rect => ({ name, minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });
const bays = (): Rect[] => BAY_Z.map((z, i) => ({ name: `bay ${i}`, minX: 11.4, maxX: 14, minZ: z - 0.55, maxZ: z + 0.55 }));

// ── banks ────────────────────────────────────────────────────────────────────

export const BANK = {
  /*
   * From left to right along the back edge: the head office, the strongroom
   * with its round door, the clock tower and the banking hall. In front, big
   * coins roll from the counting machine on the right to the strongroom.
   */
  hq: { at: [2.1, 1.63], w: 3.3, d: 2.75 },
  strongroom: { at: [5.3, 1.4], w: 2.7, d: 2.2, h: 2.35 },
  /** The clock tower, the level-6 upgrade. */
  clock: { at: [7.3, 1.3], w: 0.95, d: 0.95 },
  /** Banking hall, slot 0. */
  hall: { at: [9.6, 1.5], w: 3.1, d: 2.5 },
  sorter: { at: [10.1, 3.85], w: 1.1, d: 0.8 },
  track: { z: 3.85, w: 0.44 },
  atm: { at: [1.95, 4.6], w: 2.3, d: 0.9 },
  /** Branches: slots 1 and 3. */
  branches: [
    { at: [7.9, 8.3], w: 5.0, d: 1.9 },
    { at: [8.4, 11.2], w: 4.6, d: 1.5 },
  ],
  /** The garden, slot 2. */
  garden: { at: [2.7, 8.2], w: 4.2, d: 3.0 },
  /** The regional office, slot 4. */
  office: { at: [2.7, 12.0], w: 4.2, d: 3.0 },
  /** Pallets of gold, notes and coins beside the cash vans: the first from the start, then slot 5. */
  pallets: [
    { at: [8.3, 5.05], w: 4.8, d: 1.1 },
    { at: [8.4, 13.05], w: 4.6, d: 1.1 },
  ],
} as const;

export function bankFootprints(): Rect[] {
  const { hq, strongroom, clock, hall, sorter, track, atm, branches, garden, office, pallets } = BANK;
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  const front = strongroom.at[1] + strongroom.d / 2;
  return [
    of('head office', hq),
    of('strongroom', strongroom),
    of('clock tower', clock),
    of('banking hall', hall),
    of('counting machine', sorter),
    { name: 'coin track', minX: strongroom.at[0] - track.w / 2, maxX: sorter.at[0] - sorter.w / 2, minZ: track.z - track.w / 2, maxZ: track.z + track.w / 2 },
    { name: 'coin track into the vault', minX: strongroom.at[0] - track.w / 2, maxX: strongroom.at[0] + track.w / 2, minZ: front, maxZ: track.z - track.w / 2 },
    of('cash machines', atm),
    ...branches.map((p, i) => of(`branch ${i}`, p)),
    of('garden', garden),
    of('regional office', office),
    ...pallets.map((p, i) => of(`pallets ${i}`, p)),
    ...bays(),
  ];
}

// ── oil ──────────────────────────────────────────────────────────────────────

export const OIL = {
  derrick: { at: [2.2, 2.2] },
  hut: { at: [5.6, 1.2] },
  flare: { at: [8.4, 1.0] },
  /** Floodlight poles the last upgrade puts round the yard. */
  floodlights: [
    [0.7, 4.6],
    [10.4, 5.4],
    [10.4, 9.8],
  ],
  /** Where the gusher bursts out (a wellhead beside the rig). */
  wellhead: [1.7, 4.0],
  /** Pumpjacks in build order: the first is there from the start, then slots 0, 1 and 3. Each stands over its well, 0.95 along x. */
  pumpjacks: [
    [3.4, 5.0],
    [7.0, 5.0],
    [4.6, 9.2],
    [5.0, 12.8],
  ],
  tankR: 0.9,
  tanks: [
    [9.7, 3.6],
    [7.0, 8.4],
    [9.4, 8.4],
    [7.2, 12.4],
    [9.6, 12.4],
  ],
  separator: { at: [1.2, 7.6], len: 2.2, r: 0.55, y: 0.95 },
  /** The processing unit's front column, where gas comes in. */
  column: { at: [1.8, 11.0], r: 0.42 },
  /** The pipe that feeds the loading arms runs along the bays at this x. */
  headerX: 11.55,
} as const;

/** A pipe on an oil site, from where it starts to where it ends. It is there from `tier` on, and once `slot` is built if it has one. */
export interface OilPipe {
  name: string;
  tier: number;
  slot?: number;
  path: [x: number, y: number, z: number][];
}

/** Every pipe: wells to tanks, tanks to the loading arms, gas to the flare and the processing unit. Each end meets something; a test checks it. */
export const OIL_PIPES: OilPipe[] = [
  { name: 'first well to the first tank', tier: 1, path: [[4.35, 0.3, 5.0], [4.35, 0.3, 4.2], [9.05, 0.3, 4.2]] },
  { name: 'second well to that pipe', tier: 1, slot: 0, path: [[7.95, 0.3, 5.0], [7.95, 0.3, 4.2]] },
  { name: 'gas from the first tank to the flare', tier: 1, path: [[9.7, 0.12, 2.72], [9.7, 0.12, 1.0], [8.75, 0.12, 1.0]] },
  { name: 'first tank to the loading arms', tier: 1, path: [[10.58, 0.12, 3.6], [11.55, 0.12, 3.6]] },
  { name: 'separator to the first tank', tier: 2, path: [[1.2, 0.9, 6.52], [1.2, 0.9, 6.3], [9.7, 0.9, 6.3], [9.7, 0.9, 4.48]] },
  { name: 'third well up to the rack', tier: 2, slot: 1, path: [[5.55, 0.12, 9.2], [5.55, 0.12, 6.3], [5.55, 0.9, 6.3]] },
  { name: 'rack to the second tank', tier: 2, slot: 2, path: [[7.0, 0.9, 6.3], [7.0, 0.9, 7.52]] },
  { name: 'second tank to the third', tier: 2, slot: 2, path: [[7.88, 0.3, 8.4], [8.52, 0.3, 8.4]] },
  { name: 'fourth well to the third', tier: 3, slot: 3, path: [[5.95, 0.12, 12.8], [5.95, 0.12, 9.2], [5.55, 0.12, 9.2]] },
  { name: 'gas from the separator to the processing unit', tier: 3, slot: 4, path: [[1.2, 0.95, 8.68], [1.2, 0.95, 11.0], [1.4, 0.95, 11.0]] },
  { name: 'second tank to the fourth', tier: 3, slot: 5, path: [[7.1, 0.12, 9.28], [7.1, 0.12, 11.52]] },
  { name: 'fourth tank to the fifth', tier: 3, slot: 5, path: [[8.08, 0.3, 12.4], [8.72, 0.3, 12.4]] },
];

export function oilFootprints(): Rect[] {
  return [
    rect('drilling rig', OIL.derrick.at[0], OIL.derrick.at[1], 3.0, 3.0),
    rect('control hut and centre', OIL.hut.at[0], OIL.hut.at[1], 2.4, 1.6),
    rect('flare stack', OIL.flare.at[0], OIL.flare.at[1], 0.8, 0.8),
    rect('first tank', 9.7, 3.6, 1.8, 1.8),
    rect('pumpjack 0', 3.4, 5.0, 2.2, 1.0),
    rect('pumpjack 1', 7.0, 5.0, 2.2, 1.0),
    rect('pumpjack 2', 4.6, 9.2, 2.2, 1.0),
    rect('pumpjack 3', 5.0, 12.8, 2.2, 1.0),
    rect('separator', 1.2, 7.6, 1.4, 2.2),
    rect('tank pair 1', 8.2, 8.4, 4.4, 1.9),
    rect('tank pair 2', 8.4, 12.4, 4.4, 1.9),
    rect('processing unit', 2.2, 11.4, 2.6, 3.8),
    rect('barrels', 9.9, 10.6, 1.2, 1.2),
    ...OIL.floodlights.map((p, i) => rect(`floodlight ${i}`, p[0], p[1], 0.4, 0.4)),
    ...bays(),
  ];
}

// ── tech ─────────────────────────────────────────────────────────────────────

export const TECH = {
  hq: { at: [2.1, 2.1], w: 3.6, d: 3.6 },
  /** Data centers: slots 0 and 3. */
  dataCenters: [
    [6.8, 1.5],
    [7.3, 12.5],
  ],
  dataCenter: { w: 4.6, d: 2.0, h: 1.6 },
  mast: { at: [10.3, 1.1], w: 1.4, d: 1.4 },
  /** The coding studio, there from the start. */
  studio: { at: [6.7, 4.6], w: 5.1, d: 2.0 },
  /** The second office, slot 1. */
  office: { at: [1.8, 8.0], w: 2.8, d: 3.2 },
  /** The phone shop, or a software company's second studio: slot 2. */
  shop: { at: [7.0, 8.2], w: 5.0, d: 2.2 },
  cafe: { at: [10.45, 6.95] },
  /** Satellite dishes, slot 4. */
  dishes: { at: [10.6, 12.4], w: 1.5, d: 2.4 },
  /** The cricket pitch, slot 5. */
  cricket: { at: [2.6, 12.0], w: 4.3, d: 3.0 },
  /** Where the drone light show forms: above the head office. */
  show: [2.1, 2.1],
} as const;

export function techFootprints(): Rect[] {
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  return [
    of('head office', TECH.hq),
    of('phone tower', TECH.mast),
    ...TECH.dataCenters.map((at, i) => of(`data center ${i}`, { at, w: TECH.dataCenter.w + 0.1, d: TECH.dataCenter.d + 0.1 })),
    of('coding studio', TECH.studio),
    of('second office', TECH.office),
    of('shop', TECH.shop),
    rect('cafe and parasols', TECH.cafe.at[0], TECH.cafe.at[1] + 0.7, 1.7, 2.7),
    of('dishes', TECH.dishes),
    of('cricket pitch', TECH.cricket),
    rect('tree a', 0.85, 5.1, 0.8, 0.8),
    rect('tree b', 3.75, 8.6, 0.8, 0.8),
    ...bays(),
  ];
}

// ── power ────────────────────────────────────────────────────────────────────

export const POWER = {
  /** Cooling towers in build order: the first is there from the start, then slots 1 and 4. `r` is the base radius. */
  towers: [
    { at: [2.2, 2.2], r: 1.6 },
    { at: [2.1, 8.1], r: 1.45 },
    { at: [2.1, 12.1], r: 1.45 },
  ],
  /** Generator halls in build order: the first is there from the start, then slots 0, 2 and 3. */
  halls: [
    [3.4, 4.9],
    [7.6, 4.9],
    [8.0, 8.2],
    [8.0, 12.2],
  ],
  hall: { w: 3.6, d: 1.6, h: 1.3 },
  boiler: { at: [5.4, 1.5], w: 2.2, d: 2.0 },
  stack: { at: [7.4, 1.1] },
  /** The wind turbine the last upgrade adds. */
  turbine: { at: [8.8, 0.8] },
  switchyard: { at: [9.4, 2.7], w: 2.8, d: 1.5 },
  /** The first transformer, which the wires and the arcs of a big jump go to: the tops of its insulators. */
  transformer: { at: [10.0, 2.7], top: 1.23 },
  /** The first pylon, and the one further down the yard that the level-6 upgrade adds. In line with the site, so their arms show from the camera. */
  pylons: [
    [10.4, 0.95],
    [10.4, 6.75],
  ],
  coal: { at: [4.9, 8.1], r: 0.95 },
  /** The belt that lifts coal to the boiler house, through the gap between the first two halls: x, and [z, height] at each end. */
  coalBelt: { x: 5.5, w: 0.36, from: [7.15, 0.5], to: [2.5, 2.2] },
  solar: { at: [4.8, 12.1], w: 2.0, d: 3.2 },
} as const;

export function powerFootprints(): Rect[] {
  const { boiler, switchyard, coal, solar, hall } = POWER;
  return [
    ...POWER.towers.map((t, i) => rect(`cooling tower ${i}`, t.at[0], t.at[1], t.r * 2, t.r * 2)),
    ...POWER.halls.map((p, i) => rect(`generator hall ${i}`, p[0], p[1], hall.w, hall.d)),
    rect('boiler house', boiler.at[0], boiler.at[1], boiler.w, boiler.d),
    rect('stack', POWER.stack.at[0], POWER.stack.at[1], 0.9, 0.9),
    rect('wind turbine', POWER.turbine.at[0], POWER.turbine.at[1], 0.6, 0.6),
    rect('switchyard', switchyard.at[0], switchyard.at[1], switchyard.w, switchyard.d),
    ...POWER.pylons.map((p, i) => rect(`pylon ${i}`, p[0], p[1], PYLON_BASE * 2 + 0.1, PYLON_BASE * 2 + 0.1)),
    rect('coal heap', coal.at[0], coal.at[1], coal.r * 2, coal.r * 2),
    { name: 'coal belt', minX: POWER.coalBelt.x - POWER.coalBelt.w / 2, maxX: POWER.coalBelt.x + POWER.coalBelt.w / 2, minZ: POWER.coalBelt.to[0], maxZ: POWER.coalBelt.from[0] },
    rect('solar field', solar.at[0], solar.at[1], solar.w, solar.d),
    ...bays(),
  ];
}

// ── fertilizer ───────────────────────────────────────────────────────────────

export const FERT = {
  /** The prilling tower, and the smaller second one the last upgrade adds. `r` is the shaft's radius; the plinth is 0.15 wider. */
  prill: { at: [1.9, 2.1], r: 1.15 },
  secondPrill: { at: [9.6, 1.6], r: 0.85 },
  ammonia: { at: [6.0, 1.5], w: 3.6, d: 2.0 },
  /** Bagging halls in build order: the first is there from the start, then slots 0, 2 and 3. */
  halls: [
    [7.4, 5.9],
    [3.2, 5.9],
    // halfway between the rows behind and in front of it
    [8.1, 9.05],
    [8.1, 12.2],
  ],
  hall: { w: 3.6, d: 1.5, h: 1.15 },
  /** The pellet belt: out of the doorway in the first tower, which faces the camera, to a bend, then along x, then along z into the first hall's back wall. The gap in front of it is what keeps the halls from hiding it. */
  feed: { bend: [3.14, 3.34], turn: 6.4, to: 5.15, w: 0.4 },
  /** Where the belts from the halls beside the truck strip end. */
  beltEnd: 10.9,
  /** Ammonia spheres (slots 1 and 4). */
  spheres: [
    // as far forward as the middle site goes, its front in line with the second row's
    [2.0, 8.7],
    [2.0, 12.1],
  ],
  sphereR: 1.25,
  /** One line of pallets with room on both sides: anything nearer the shed is hidden behind it. */
  sacks: { at: [4.4, 8.7], w: 0.8, d: 2.0 },
  field: { at: [4.5, 12.1], w: 1.7, d: 3.2 },
} as const;

export function fertilizerFootprints(): Rect[] {
  const { prill, secondPrill, ammonia, hall, halls, sacks, field, beltEnd, feed } = FERT;
  return [
    ...[prill, secondPrill].map((p, i) => rect(`prilling tower ${i}`, p.at[0], p.at[1], (p.r + 0.15) * 2, (p.r + 0.15) * 2)),
    rect('ammonia plant', ammonia.at[0], ammonia.at[1], ammonia.w, ammonia.d),
    ...halls.map((p, i) => rect(`bagging hall ${i}`, p[0], p[1], hall.w, hall.d)),
    ...halls.filter((_, i) => i !== 1).map((p, i) => ({ name: `sack belt ${i}`, minX: p[0] + hall.w / 2, maxX: beltEnd, minZ: p[1] - 0.25, maxZ: p[1] + 0.25 })),
    // its first bit, up to the bend, is in the corner of the tower's own square
    { name: 'pellet belt', minX: prill.at[0] + prill.r + 0.15, maxX: feed.turn + feed.w / 2, minZ: feed.bend[1] - feed.w / 2, maxZ: feed.to },
    ...FERT.spheres.map((p, i) => rect(`ammonia sphere ${i}`, p[0], p[1], FERT.sphereR * 2, FERT.sphereR * 2)),
    rect('sack yard', sacks.at[0], sacks.at[1], sacks.w, sacks.d),
    rect('test field', field.at[0], field.at[1], field.w, field.d),
    ...bays(),
  ];
}

// ── automobiles ──────────────────────────────────────────────────────────────

export const AUTO = {
  /*
   * The back of the site follows the work from left to right: parts, body hall,
   * paint, final assembly, the tower, and then the yard beside the transporters.
   * Only low things stand in front of the line, so all of it shows.
   */
  /** The glass tower the finished vehicles are stored in, square, with its lift in the corner facing the camera. The line ends at its foot. */
  tower: { at: [9.6, 2.0], w: 2.6 },
  /** Halls in build order: the body hall is there from the start, then slots 0, 1 and 3. */
  halls: [
    { at: [2.45, 1.4], w: 3.1, d: 2.1, h: 1.35, teeth: 3 },
    { at: [6.9, 1.4], w: 2.1, d: 2.1, h: 1.35, teeth: 2 },
    { at: [7.9, 8.3], w: 5.0, d: 1.9, h: 1.1, teeth: 4 },
    { at: [8.4, 11.2], w: 4.6, d: 1.5, h: 1.0, teeth: 4 },
  ],
  paintShop: { at: [4.9, 1.4], w: 1.5, d: 2.1 },
  /** The assembly line, along the front of the halls: bare bodies come out of the first booth, are welded, go through the paint booth, and end in the booth at the tower's foot. */
  line: { z: 3.76, w: 0.62, booths: [1.45, 4.9, 8.95], boothW: 0.95 },
  robots: { x: [2.55, 3.65], z: 3.08 },
  /** Tyres, steel and crates for the start of the line. */
  parts: { at: [3.1, 5.15], w: 4.2, d: 1.2 },
  /** Rows of new vehicles waiting for a transporter: the first from the start, then slot 5. */
  yards: [
    { at: [8.3, 5.15], w: 4.8, d: 1.3 },
    { at: [8.4, 13.05], w: 4.6, d: 1.3 },
  ],
  showroom: { at: [2.7, 8.0], r: 1.55 },
  /** An oval: two half circles joined by straights. `lane` is the radius the drivers keep to at the ends. */
  track: { at: [3.3, 12.1], w: 4.8, d: 3.2, lane: 1.22 },
} as const;

/** Where the vehicles in a yard stand: five bays, with two motorbikes to a bay. */
export function yardSpots(yard: number, bikes: boolean): [number, number][] {
  const { at, w } = AUTO.yards[yard];
  const n = bikes ? 10 : 5;
  return Array.from({ length: n }, (_, i) => [at[0] - w / 2 + (w / n) * (i + 0.5), at[1]]);
}

export function autoFootprints(): Rect[] {
  const { tower, halls, line, robots, parts, paintShop, yards, showroom, track } = AUTO;
  return [
    rect('vehicle tower', tower.at[0], tower.at[1], tower.w, tower.w),
    ...halls.map((p, i) => rect(`hall ${i}`, p.at[0], p.at[1], p.w, p.d)),
    { name: 'assembly line', minX: line.booths[0] - line.boothW / 2, maxX: line.booths[2] + line.boothW / 2, minZ: line.z - 0.44, maxZ: line.z + 0.44 },
    ...robots.x.map((x, i) => rect(`robot ${i}`, x, robots.z, 0.4, 0.4)),
    rect('parts', parts.at[0], parts.at[1], parts.w, parts.d),
    rect('paint shop', paintShop.at[0], paintShop.at[1], paintShop.w, paintShop.d),
    ...yards.map((p, i) => rect(`yard ${i}`, p.at[0], p.at[1], p.w, p.d)),
    rect('showroom', showroom.at[0], showroom.at[1], showroom.r * 2, showroom.r * 2),
    rect('test track', track.at[0], track.at[1], track.w, track.d),
    ...bays(),
  ];
}

// ── textiles ─────────────────────────────────────────────────────────────────

export const TEX = {
  /*
   * Like the car plant, the back of the site follows the work from left to
   * right: cotton bales, the mill that spins them, cones of thread, the loom,
   * the printer, and up onto the tower where the cloth dries. Then the rolls
   * wait beside the trucks. Only low things stand in front of the line.
   */
  /** The brick mill, on more floors for a bigger company. */
  mill: { at: [2.45, 1.4], w: 3.1, d: 2.1 },
  boiler: { at: [4.9, 1.4], w: 1.5, d: 2.1 },
  /** Halls in build order after the mill: slots 0, 1 and 3. */
  halls: [
    { at: [6.9, 1.4], w: 2.1, d: 2.1, h: 1.2, gables: 2 },
    { at: [7.9, 8.3], w: 5.0, d: 1.9, h: 1.0, gables: 4 },
    { at: [8.4, 11.2], w: 4.6, d: 1.5, h: 0.95, gables: 4 },
  ],
  /** The drying tower, square, hung with cloth on the two sides that face the camera. */
  tower: { at: [9.6, 2.0], w: 2.6 },
  /** The line along the front of the halls: thread cones, the loom, the cloth on its rollers, the printer, and the last roller, at the foot of the tower. */
  line: { z: 3.76, cones: [1.1, 1.68, 2.26, 2.84], loom: 3.95, printer: 6.35, end: 8.75, w: 0.74 },
  bales: { at: [3.1, 5.15], w: 4.2, d: 1.2 },
  /** Racks of finished cloth: the first from the start, then slot 5. */
  racks: [
    { at: [8.3, 5.15], w: 4.8, d: 1.3 },
    { at: [8.4, 13.05], w: 4.6, d: 1.3 },
  ],
  /** Stone vats of dye, three by three. */
  vats: { at: [2.7, 8.0], w: 3.3, d: 3.1 },
  catwalk: { at: [3.3, 12.1], w: 4.8, d: 3.2 },
} as const;

export function textileFootprints(): Rect[] {
  const { mill, boiler, halls, tower, line, bales, racks, vats, catwalk } = TEX;
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  return [
    of('mill', mill),
    of('boiler house', boiler),
    ...halls.map((p, i) => of(`hall ${i}`, p)),
    rect('drying tower', tower.at[0], tower.at[1], tower.w, tower.w),
    { name: 'cloth line', minX: line.cones[0] - 0.3, maxX: line.end + 0.3, minZ: line.z - 0.44, maxZ: line.z + 0.44 },
    of('bales', bales),
    ...racks.map((p, i) => of(`rack ${i}`, p)),
    of('dye vats', vats),
    of('catwalk', catwalk),
    ...bays(),
  ];
}

// ── food ─────────────────────────────────────────────────────────────────────

export const FOOD = {
  /*
   * From left to right: silos of what comes in, the pots it is cooked in, the
   * kitchen that fills the packs, a lift up to the cooling spiral, and at its
   * foot a belt through the packer, so cartons end up beside the trucks. Only
   * low things stand in front of the pots and the belt.
   */
  silos: { x: [0.88, 1.86], z: 1.35, r: 0.45 },
  /** The kitchen, on more floors for a bigger company. */
  kitchen: { at: [3.38, 1.4], w: 1.84, d: 2.1 },
  lift: { at: [4.62, 1.5], w: 0.6 },
  /** The cooling spiral: the packs wind down it. `belt` is the radius of the middle of the belt. */
  spiral: { at: [6.05, 1.5], r: 1.0, belt: 0.72 },
  cold: { at: [8.05, 1.4], w: 1.4, d: 2.1 },
  /** Halls in build order after the kitchen: slots 0, 1 and 3. */
  halls: [
    { at: [9.92, 1.4], w: 1.95, d: 2.1, h: 1.1, vaults: 2 },
    { at: [7.9, 8.3], w: 5.0, d: 1.9, h: 0.9, vaults: 4 },
    { at: [8.4, 11.2], w: 4.6, d: 1.5, h: 0.85, vaults: 4 },
  ],
  pots: { x: [1.0, 2.05, 3.1], z: 3.72, r: 0.44 },
  /** The belt along the front, from the spiral's foot to the machine that stacks the cartons. */
  belt: { z: 3.76, packer: 8.35, end: 10.35, w: 0.36 },
  /** What the plant cooks with. */
  larder: { at: [3.1, 5.15], w: 4.2, d: 1.2 },
  /** Pallets of cartons: the first from the start, then slot 5. */
  pallets: [
    { at: [8.3, 5.15], w: 4.8, d: 1.3 },
    { at: [8.4, 13.05], w: 4.6, d: 1.3 },
  ],
  field: { at: [2.7, 8.0], w: 3.3, d: 3.1 },
  terrace: { at: [3.3, 12.1], w: 4.8, d: 3.2 },
} as const;

export function foodFootprints(): Rect[] {
  const { silos, kitchen, lift, spiral, cold, halls, pots, belt, larder, pallets, field, terrace } = FOOD;
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  const foot = spiral.at[0] + spiral.belt;
  return [
    ...silos.x.map((x, i) => rect(`silo ${i}`, x, silos.z, silos.r * 2, silos.r * 2)),
    of('kitchen', kitchen),
    rect('lift', lift.at[0], lift.at[1], lift.w, lift.w),
    rect('cooling spiral', spiral.at[0], spiral.at[1], spiral.r * 2, spiral.r * 2),
    of('cold store', cold),
    ...halls.map((p, i) => of(`hall ${i}`, p)),
    ...pots.x.map((x, i) => rect(`pot ${i}`, x, pots.z, pots.r * 2, pots.r * 2)),
    { name: 'belt', minX: foot - belt.w / 2, maxX: belt.end + 0.35, minZ: spiral.at[1] + spiral.r, maxZ: belt.z + 0.36 },
    of('larder', larder),
    ...pallets.map((p, i) => of(`pallets ${i}`, p)),
    of('field', field),
    of('terrace', terrace),
    ...bays(),
  ];
}

// ── pharmaceuticals ──────────────────────────────────────────────────────────

export const PHARMA = {
  /*
   * From left to right: the laboratory, with its flasks in front, the capsule
   * tower they feed, and from its foot a belt along the front: past the filler
   * and the boxer, so cartons end up beside the trucks.
   */
  lab: { at: [1.9, 1.4], w: 2.9, d: 2.1 },
  /** The capsule tower: `r` is its base, `body` the capsule. */
  tower: { at: [4.6, 1.5], r: 1.0, body: 0.8 },
  /** The sterile lab, the level-6 upgrade. */
  sterile: { at: [6.85, 1.4], w: 2.1, d: 2.1 },
  /** Halls in build order after the laboratory: slots 0, 1 and 3. */
  halls: [
    { at: [9.6, 1.4], w: 2.5, d: 2.1, h: 1.15 },
    { at: [7.9, 8.3], w: 5.0, d: 1.9, h: 0.95 },
    { at: [8.4, 11.2], w: 4.6, d: 1.5, h: 0.9 },
  ],
  flasks: { x: [1.15, 2.25, 3.35], z: 3.72, r: 0.46 },
  belt: { z: 3.76, filler: 6.6, boxer: 8.5, end: 10.35, w: 0.36 },
  /** Drums of what the medicine is made from. */
  drums: { at: [3.1, 5.15], w: 4.2, d: 1.2 },
  /** Pallets of cartons: the first from the start, then slot 5. */
  pallets: [
    { at: [8.3, 5.15], w: 4.8, d: 1.3 },
    { at: [8.4, 13.05], w: 4.6, d: 1.3 },
  ],
  garden: { at: [2.7, 8.0], w: 3.3, d: 3.1 },
  pharmacy: { at: [3.3, 12.1], w: 4.8, d: 3.2 },
} as const;

export function pharmaFootprints(): Rect[] {
  const { lab, tower, sterile, halls, flasks, belt, drums, pallets, garden, pharmacy } = PHARMA;
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  return [
    of('laboratory', lab),
    rect('capsule tower', tower.at[0], tower.at[1], tower.r * 2, tower.r * 2),
    of('sterile lab', sterile),
    ...halls.map((p, i) => of(`hall ${i}`, p)),
    ...flasks.x.map((x, i) => rect(`flask ${i}`, x, flasks.z, flasks.r * 2, flasks.r * 2)),
    { name: 'belt', minX: tower.at[0] - belt.w / 2, maxX: belt.end + 0.35, minZ: tower.at[1] + tower.r, maxZ: belt.z + 0.36 },
    of('drums', drums),
    ...pallets.map((p, i) => of(`pallets ${i}`, p)),
    of('garden', garden),
    of('pharmacy', pharmacy),
    ...bays(),
  ];
}

// ── steel ────────────────────────────────────────────────────────────────────

export const STEEL = {
  /*
   * From left to right: scrap rides the hoist up to the furnace, the ladle
   * carries the melt across the casting bay, and from the caster a line of hot
   * bars runs along the front through two rolling stands, so the finished steel
   * ends up beside the trucks.
   */
  furnace: { at: [1.65, 1.55], r: 1.15 },
  /** The casting bay under its gantry. The caster, which the ladle pours into, stands in the middle; wide and shallow, so no post stands in front of it from the camera. */
  bay: { at: [4.5, 1.55], w: 3.1, d: 1.44, h: 3.2 },
  /** The hoist's track, seen from above. */
  hoist: { at: [1.65, 3.45], w: 0.8, d: 1.45 },
  /** Ingots cooling in a row. */
  ingots: { at: [2.95, 3.4], w: 1.6, d: 0.8 },
  /** The fume cleaner, the level-6 upgrade. */
  cleaner: { at: [7.2, 1.4], w: 2.1, d: 2.1 },
  /** Rolling halls in build order: slots 0, 1 and 3. */
  halls: [
    { at: [9.6, 1.4], w: 2.5, d: 2.1, h: 1.15 },
    { at: [7.9, 8.3], w: 5.0, d: 1.9, h: 0.95 },
    { at: [8.4, 11.2], w: 4.6, d: 1.5, h: 0.9 },
  ],
  line: { z: 3.76, stands: [6.6, 8.5], end: 10.35, w: 0.36 },
  scrap: { at: [3.1, 5.15], w: 4.2, d: 1.2 },
  /** Yards of finished steel: the first from the start, then slot 5. */
  yards: [
    { at: [8.3, 5.15], w: 4.8, d: 1.3 },
    { at: [8.4, 13.05], w: 4.6, d: 1.3 },
  ],
  /** The scrapyard with its magnet crane, slot 2. */
  magnet: { at: [2.7, 8.0], w: 3.3, d: 3.1 },
  /** The steel frame going up, slot 4. */
  frame: { at: [3.3, 12.1], w: 4.8, d: 3.2 },
} as const;

export function steelFootprints(): Rect[] {
  const { furnace, bay, hoist, ingots, cleaner, halls, line, scrap, yards, magnet, frame } = STEEL;
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  return [
    rect('furnace', furnace.at[0], furnace.at[1], furnace.r * 2, furnace.r * 2),
    of('casting pit', bay),
    of('hoist', hoist),
    of('ingots', ingots),
    of('fume cleaner', cleaner),
    ...halls.map((p, i) => of(`hall ${i}`, p)),
    { name: 'line', minX: bay.at[0] - line.w / 2, maxX: line.end + 0.35, minZ: cleaner.at[1] + cleaner.d / 2 + 0.05, maxZ: line.z + 0.36 },
    of('scrap', scrap),
    ...yards.map((p, i) => of(`yard ${i}`, p)),
    of('scrapyard', magnet),
    of('steel frame', frame),
    ...bays(),
  ];
}

// ── fuel ─────────────────────────────────────────────────────────────────────

export const FUEL = {
  /*
   * Storage along the back, from left to right: the main tank, the second one,
   * then the pump house that sends the fuel on to the trucks. The petrol
   * station has the front row, where nothing stands before it; its cars come
   * in from the side street through the gap after the third truck bay.
   */
  tank: { at: [1.95, 1.95], r: 1.6 },
  /** Tanks in build order: slots 0, 2 and 3. */
  tanks: [
    { at: [5.2, 1.4], w: 2.5, d: 2.3 },
    { at: [2.55, 8.05], w: 4.2, d: 2.2 },
    { at: [8.7, 11.35], w: 4.2, d: 1.9 },
  ],
  pumpHouse: { at: [8.0, 1.2], w: 2.0, d: 1.5 },
  /** The white pipe runs along `z` from the main tank to the first pump; the yellow one starts at the second pump and goes under the ground at `to`, or at a gas network back along `front` to the homes. */
  pipes: { z: 2.75, front: 3.12, from: 3.6, to: 9.5, pumps: [7.5, 8.5] },
  sign: { at: [10.4, 3.55], w: 0.9, d: 0.4 },
  /** The station's roof and the pumps under it, right to left as cars reach them. */
  canopy: { at: [7.1, 4.86], w: 4.7, d: 1.0 },
  pumps: [8.55, 7.1, 5.65],
  /** The road past the pumps: in along the front, round the left end and out again along the back. */
  road: { front: 5.78, back: 4.15, turn: 4.2, out: 5.36 },
  /** A gas network has a street of homes in the station's place, and a main at `x` from the yellow pipe at the back to `z`, along their fronts. */
  gas: { x: 3.68, z: 5.7, homes: [5.3, 6.5, 7.7, 8.9], homeZ: 4.72 },
  /** Yards of goods: the first from the start, then slot 5. */
  yards: [
    { at: [1.7, 4.44], w: 2.3, d: 1.5 },
    { at: [8.7, 13.1], w: 4.2, d: 1.2 },
  ],
  /** The car wash, slot 1: cars go round and round through it. */
  wash: { at: [8.05, 8.35], w: 5.3, d: 2.5 },
  /** The shop with its tea garden, slot 4. */
  shop: { at: [3.3, 12.1], w: 4.9, d: 3.2 },
} as const;

export function fuelFootprints(): Rect[] {
  const { tank, tanks, pumpHouse, pipes, gas, sign, canopy, road, yards, wash, shop } = FUEL;
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  return [
    rect('main tank', tank.at[0], tank.at[1], tank.r * 2, tank.r * 2),
    ...tanks.map((p, i) => of(`tanks ${i}`, p)),
    of('pump house', pumpHouse),
    { name: 'pipes', minX: pipes.from, maxX: pipes.to, minZ: pipes.z - 0.15, maxZ: pipes.front + 0.1 },
    { name: 'gas main', minX: gas.x - 0.12, maxX: gas.x + 0.12, minZ: pipes.front + 0.11, maxZ: road.back - 0.26 },
    of('sign', sign),
    { name: 'station', minX: road.turn - 1.05, maxX: 11.35, minZ: Math.min(road.back - 0.25, canopy.at[1] - canopy.d / 2), maxZ: road.front + 0.22 },
    { name: 'bay road', minX: 11.4, maxX: 14, minZ: road.out - 0.2, maxZ: road.front + 0.22 },
    ...yards.map((p, i) => of(`yard ${i}`, p)),
    of('car wash', wash),
    of('shop', shop),
    ...bays(),
  ];
}

// ── sugar ────────────────────────────────────────────────────────────────────

export const SUGAR = {
  /*
   * From left to right: cane rides up from the yard into the crusher, its
   * juice boils down in the pan, the spinner under that throws it dry, and the
   * sugar rides the belt through the cube press and the bagger to the trucks.
   */
  crusher: { at: [1.7, 1.45], w: 2.5, d: 2.1 },
  /** The belt that carries the cane up, seen from above. */
  carrier: { at: [1.0, 3.5], w: 0.72, d: 2.0 },
  /** What is left of the cane once it is crushed. */
  fibre: { at: [2.6, 3.35], w: 1.5, d: 1.3 },
  pan: { at: [4.6, 1.45], r: 1.15, body: 0.92 },
  /** The boiler house that burns the fibre, the level-6 upgrade. */
  boiler: { at: [7.2, 1.4], w: 2.1, d: 2.1 },
  spinner: { at: [4.6, 3.48], r: 0.72 },
  belt: { z: 3.76, from: 5.2, press: 6.7, bagger: 8.5, end: 10.35, w: 0.36 },
  /** Halls in build order: slots 0, 1 and 4. */
  halls: [
    { at: [9.6, 1.4], w: 2.5, d: 2.1, h: 1.15 },
    { at: [7.9, 8.3], w: 5.0, d: 1.9, h: 0.95 },
    { at: [8.4, 11.2], w: 4.6, d: 1.5, h: 0.9 },
  ],
  cane: { at: [2.55, 5.17], w: 3.1, d: 1.2 },
  /** What the mill makes besides sugar. */
  extra: { at: [5.2, 5.17], w: 1.6, d: 1.2 },
  /** Pallets of sacks: the first from the start, then slot 5. */
  pallets: [
    { at: [8.5, 5.17], w: 4.5, d: 1.2 },
    { at: [8.4, 13.05], w: 4.6, d: 1.3 },
  ],
  /** The cane juice stall, slot 2. */
  stall: { at: [2.7, 8.0], w: 3.3, d: 3.1 },
  /** The cane field, slot 3. */
  field: { at: [2.7, 12.1], w: 3.3, d: 3.1 },
} as const;

export function sugarFootprints(): Rect[] {
  const { crusher, carrier, fibre, pan, boiler, spinner, belt, halls, cane, extra, pallets, field, stall } = SUGAR;
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  return [
    of('crusher', crusher),
    of('carrier', carrier),
    of('fibre', fibre),
    rect('pan', pan.at[0], pan.at[1], pan.r * 2, pan.r * 2),
    of('boiler house', boiler),
    rect('spinner', spinner.at[0], spinner.at[1], spinner.r * 2, spinner.r * 2),
    { name: 'belt', minX: spinner.at[0] + spinner.r, maxX: belt.end + 0.35, minZ: belt.z - 0.36, maxZ: belt.z + 0.36 },
    ...halls.map((p, i) => of(`hall ${i}`, p)),
    of('cane yard', cane),
    of('by-product', extra),
    ...pallets.map((p, i) => of(`pallets ${i}`, p)),
    of('cane field', field),
    of('juice stall', stall),
    ...bays(),
  ];
}

// ── refinery ─────────────────────────────────────────────────────────────────

export const REFINERY = {
  /*
   * From left to right: crude oil is heated in the furnace and parts into five
   * fuels in the glass column. Each runs down its own pipe
   * into its own tank, next to the tankers that take it away.
   */
  crude: { at: [1.45, 1.5], r: 1.1 },
  /** The furnace's two chambers: the first from the start, the second with the level-6 upgrade. */
  furnace: [
    { at: [4.95, 1.35], w: 1.35, d: 1.5 },
    { at: [3.5, 1.35], w: 1.35, d: 1.5 },
  ],
  column: { at: [6.75, 1.45], r: 1.0, body: 0.78 },
  /** Where the five pipes come down beside the column, in the layers' order, and the lane each takes to its tank. */
  drops: { x: [7.86, 8.03, 8.2, 8.37, 8.54], z: 1.15, lanes: [2.95, 3.12, 2.95, 2.8, 2.65] },
  tanks: { x: [6.05, 7.2, 8.35, 9.5, 10.65], z: 4.05, r: 0.47 },
  flare: { at: [8.95, 0.5], w: 0.4, d: 0.4 },
  /** The control room, slot 0. */
  control: { at: [10.3, 1.35], w: 1.9, d: 2.0 },
  /** What the refinery is known for. */
  extra: { at: [2.7, 4.5], w: 4.6, d: 2.5 },
  /** The sea needs more room than the others: it reaches further back and to the right. */
  sea: { at: [2.8, 4.275], w: 4.8, d: 2.95 },
  /** Bigger tanks in build order: slots 1 and 4. These two rows and the drums start and end in line, clear of the fire station and the pond. */
  stores: [
    { at: [8.12, 8.3], w: 5.66, d: 2.1 },
    { at: [8.12, 11.1], w: 5.66, d: 1.7 },
  ],
  /** The fire station, slot 2. */
  fire: { at: [2.7, 8.0], w: 3.4, d: 3.1 },
  /** The pond where the plant's water is cleaned, slot 3. */
  pond: { at: [2.7, 12.05], w: 3.5, d: 3.2 },
  /** Drums and gas cylinders, slot 5. */
  drums: { at: [8.12, 13.1], w: 5.66, d: 1.2 },
} as const;

export function refineryFootprints(): Rect[] {
  const { crude, furnace, column, drops, tanks, flare, control, sea, stores, fire, pond, drums } = REFINERY;
  const of = (name: string, p: { at: readonly [number, number]; w: number; d: number }) => rect(name, p.at[0], p.at[1], p.w, p.d);
  return [
    rect('crude tank', crude.at[0], crude.at[1], crude.r * 2, crude.r * 2),
    ...furnace.map((p, i) => of(`furnace ${i}`, p)),
    rect('column', column.at[0], column.at[1], column.r * 2, column.r * 2),
    { name: 'drops', minX: drops.x[0] - 0.08, maxX: drops.x[4] + 0.08, minZ: drops.z - 0.1, maxZ: drops.lanes[4] - 0.1 },
    { name: 'rack', minX: tanks.x[0] - 0.08, maxX: tanks.x[4] + 0.08, minZ: drops.lanes[4] - 0.1, maxZ: tanks.z - tanks.r - 0.05 },
    ...tanks.x.map((x, i) => rect(`tank ${i}`, x, tanks.z, tanks.r * 2, tanks.r * 2)),
    of('flare', flare),
    of('control room', control),
    // the largest of the things a refinery can be known for
    of('known for', sea),
    ...stores.map((p, i) => of(`stores ${i}`, p)),
    of('fire station', fire),
    of('pond', pond),
    of('drums', drums),
    ...bays(),
  ];
}
