import { describe, expect, it } from 'vitest';
import { SITE_TIERS } from '../src/config/companies';
import { LOT_SIZE } from '../src/config/layout';
import { CAR_GAP, newCars, PUMP_AT, ROAD_LENGTH, roadAt, stepCars } from '../src/world/buildings/forecourt';
import { COIN_R, coinAt, COINS, doorAt, INSIDE_Z, TRACK_LENGTH, trackAt, wheelAt } from '../src/world/buildings/vault';
import { packPath } from '../src/world/buildings/FoodPlant';
import { AUTO, autoFootprints, BANK, bankFootprints, FERT, fertilizerFootprints, FOOD, foodFootprints, FUEL, fuelFootprints, oilFootprints, OIL, OIL_PIPES, PHARMA, pharmaFootprints, powerFootprints, REFINERY, refineryFootprints, STEEL, steelFootprints, sugarFootprints, techFootprints, TEX, textileFootprints, type Rect } from '../src/world/buildings/siteFootprints';

const sites: [string, () => Rect[]][] = [
  ['banks', bankFootprints],
  ['oil', oilFootprints],
  ['tech', techFootprints],
  ['power', powerFootprints],
  ['fertilizer', fertilizerFootprints],
  ['autos', autoFootprints],
  ['textiles', textileFootprints],
  ['food', foodFootprints],
  ['pharma', pharmaFootprints],
  ['steel', steelFootprints],
  ['fuel', fuelFootprints],
  ['sugar', sugarFootprints],
  ['refinery', refineryFootprints],
];

describe.each(sites)('%s site footprints', (_, footprints) => {
  it('no two parts overlap', () => {
    const rs = footprints();
    const overlaps: string[] = [];
    for (let i = 0; i < rs.length; i++) {
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i];
        const b = rs[j];
        if (a.name.startsWith('bay') && b.name.startsWith('bay')) continue;
        const eps = 1e-6;
        if (a.minX < b.maxX - eps && b.minX < a.maxX - eps && a.minZ < b.maxZ - eps && b.minZ < a.maxZ - eps) overlaps.push(`${a.name} overlaps ${b.name}`);
      }
    }
    expect(overlaps).toEqual([]);
  });

  it('keeps every part inside the pad, and off the back and left edges by a few tenths', () => {
    for (const r of footprints()) {
      expect(r.minX, r.name).toBeGreaterThanOrEqual(0.15);
      expect(r.minZ, r.name).toBeGreaterThanOrEqual(0.05);
      expect(r.maxX, r.name).toBeLessThanOrEqual(LOT_SIZE);
      expect(r.maxZ, r.name).toBeLessThanOrEqual(LOT_SIZE + 1e-6);
    }
  });
});

describe('refinery site', () => {
  it('never lets two of the five pipes touch between the column and their tanks', () => {
    const { drops, tanks } = REFINERY;
    // seen from above: forward from the column to the lane, along it, and forward again to the tank
    const legs = drops.x.map((x, i) => [
      { a: [x, drops.z], b: [x, drops.lanes[i]] },
      { a: [x, drops.lanes[i]], b: [tanks.x[i], drops.lanes[i]] },
      { a: [tanks.x[i], drops.lanes[i]], b: [tanks.x[i], tanks.z] },
    ]);
    const gap = (p: number[], q: number[], r: number[], s: number[], k: number) => Math.max(0, Math.max(Math.min(p[k], q[k]), Math.min(r[k], s[k])) - Math.min(Math.max(p[k], q[k]), Math.max(r[k], s[k])));
    for (let i = 0; i < 5; i++)
      for (let j = i + 1; j < 5; j++)
        for (const { a, b } of legs[i]) for (const { a: c, b: d } of legs[j]) expect(Math.hypot(gap(a, b, c, d, 0), gap(a, b, c, d, 1)), `pipes ${i} and ${j}`).toBeGreaterThan(0.13);
  });
});

describe('bank site', () => {
  it('builds each slot on the land its level opens', () => {
    const end = (p: { at: readonly [number, number]; d: number }) => p.at[1] + p.d / 2;
    const [small, middle, whole] = SITE_TIERS.bank.map((t) => t.depth);
    for (const p of [BANK.hq, BANK.strongroom, BANK.clock, BANK.hall, BANK.sorter, BANK.atm, BANK.pallets[0]]) expect(end(p)).toBeLessThan(small);
    for (const p of [BANK.branches[0], BANK.garden]) expect(end(p)).toBeLessThan(middle);
    for (const p of [BANK.branches[1], BANK.office, BANK.pallets[1]]) expect(end(p)).toBeLessThan(whole);
  });

  it('rolls the coins to the vault without a jump, never into each other, and only through an open door', () => {
    let last = trackAt(0);
    for (let s = 0.02; s <= TRACK_LENGTH; s += 0.02) {
      const at = trackAt(s);
      expect(Math.hypot(at.x - last.x, at.z - last.z), `${s}`).toBeLessThan(0.03);
      last = at;
    }
    expect(last.z).toBeCloseTo(INSIDE_Z, 1);
    const door = BANK.strongroom.at[1] + BANK.strongroom.d / 2 + 0.6;
    for (let p = 0; p < 1; p += 0.002) {
      for (let i = 0; i < COINS; i++) {
        const s = coinAt(i, p);
        if (i) expect(coinAt(i - 1, p) - s).toBeGreaterThan(COIN_R * 2);
        if (s > 0 && s < TRACK_LENGTH && trackAt(s).z - COIN_R < door) expect(doorAt(p), `coin ${i} at ${p}`).toBeGreaterThan(0.95);
      }
    }
  });

  it('starts and ends a round shut and locked, with every coin out of sight', () => {
    for (const p of [0, 1]) {
      expect(doorAt(p)).toBe(0);
      expect(wheelAt(p)).toBe(0);
    }
    for (let i = 0; i < COINS; i++) {
      expect(coinAt(i, 0)).toBeLessThanOrEqual(0);
      expect(coinAt(i, 1)).toBeGreaterThan(TRACK_LENGTH);
    }
  });
});

describe('fertilizer site', () => {
  it('leaves room between the sphere, the sacks and the second row\'s hall', () => {
    const { sacks, spheres, sphereR, halls, hall } = FERT;
    expect(sacks.at[0] - sacks.w / 2 - (spheres[0][0] + sphereR)).toBeGreaterThan(0.7);
    expect(halls[2][0] - hall.w / 2 - (sacks.at[0] + sacks.w / 2)).toBeGreaterThan(1.4);
  });

  it('spaces the three rows of halls evenly, the second still on the middle site', () => {
    const [first, , second, third] = FERT.halls.map(([, z]) => z);
    expect(second - first).toBeCloseTo(third - second);
    const front = second + FERT.hall.d / 2;
    expect(front).toBeLessThan(SITE_TIERS.fertilizer[1].depth);
    // the sphere and the sacks of that row stand level with it
    const sphere = FERT.spheres[0][1] + FERT.sphereR;
    expect(sphere).toBeLessThan(SITE_TIERS.fertilizer[1].depth);
    for (const z of [sphere, FERT.sacks.at[1] + FERT.sacks.d / 2]) expect(Math.abs(z - front)).toBeLessThan(0.2);
  });

  it('keeps the fertilizer plant\'s first two halls on its smallest site', () => {
    for (const [, z] of FERT.halls.slice(0, 2)) expect(z + FERT.hall.d / 2).toBeLessThan(SITE_TIERS.fertilizer[0].depth);
  });
});

describe('automobile site', () => {
  it('builds each slot on the land its level opens', () => {
    const end = (p: { at: readonly [number, number]; d: number }) => p.at[1] + p.d / 2;
    const [small, middle, whole] = SITE_TIERS.auto.map((t) => t.depth);
    for (const p of [AUTO.halls[0], AUTO.halls[1], AUTO.yards[0]]) expect(end(p)).toBeLessThan(small);
    expect(end(AUTO.halls[2])).toBeLessThan(middle);
    expect(AUTO.showroom.at[1] + AUTO.showroom.r).toBeLessThan(middle);
    for (const p of [AUTO.halls[3], AUTO.yards[1], AUTO.track]) expect(end(p)).toBeLessThan(whole);
  });

  it('keeps the whole assembly line in view: nothing tall stands on the ground in front of it', () => {
    const { line, halls, parts, yards, showroom } = AUTO;
    // a point k tiles behind something shows above it when its height plus k is more (sitePlan.ts); a roof's teeth add 0.5
    const belt = 0.24;
    const tops = [...halls.slice(1).map((p) => ({ ...p, top: p.h + 0.5 })), ...[parts, yards[0]].map((p) => ({ ...p, top: 0.6 })), { at: showroom.at, d: showroom.r * 2, top: 2.2 }];
    for (const p of tops.filter((t) => t.at[1] > line.z)) expect(belt + (p.at[1] - p.d / 2 - line.z)).toBeGreaterThan(p.top);
  });

  it('runs the work in order: body hall, paint, final assembly, tower, then the yard by the transporters', () => {
    const { halls, paintShop, tower, line, yards, robots } = AUTO;
    const order = [halls[0], paintShop, halls[1], tower].map((p) => p.at[0]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(line.booths[1]).toBe(paintShop.at[0]);
    for (const x of robots.x) expect(x).toBeLessThan(line.booths[1] - line.boothW / 2);
    // the line ends against the tower
    expect(Math.abs(line.booths[2] - tower.at[0])).toBeLessThan(tower.w / 2);
    expect(line.z - 0.44 - (tower.at[1] + tower.w / 2)).toBeLessThan(0.05);
    expect(yards[0].at[0] + yards[0].w / 2).toBeGreaterThan(10.4);
  });
});

describe('textile site', () => {
  it('builds each slot on the land its level opens', () => {
    const end = (p: { at: readonly [number, number]; d: number }) => p.at[1] + p.d / 2;
    const [small, middle, whole] = SITE_TIERS.textile.map((t) => t.depth);
    for (const p of [TEX.mill, TEX.halls[0], TEX.bales, TEX.racks[0]]) expect(end(p)).toBeLessThan(small);
    for (const p of [TEX.halls[1], TEX.vats]) expect(end(p)).toBeLessThan(middle);
    for (const p of [TEX.halls[2], TEX.catwalk, TEX.racks[1]]) expect(end(p)).toBeLessThan(whole);
  });

  it('runs the work in order from the thread to the tower, with nothing tall in front of it', () => {
    const { line, tower, halls, bales, racks, vats } = TEX;
    const order = [...line.cones, line.loom, line.printer, line.end];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // the last roller stands at the foot of the tower's first strip of cloth
    expect(Math.abs(line.end - tower.at[0])).toBeLessThan(tower.w / 2);
    const tops = [...halls.slice(1).map((p) => ({ ...p, top: p.h + 0.5 })), ...[bales, racks[0], vats].map((p) => ({ ...p, top: 0.65 }))];
    for (const p of tops) expect(0.42 + (p.at[1] - p.d / 2 - line.z)).toBeGreaterThan(p.top);
  });
});

describe('food site', () => {
  it('builds each slot on the land its level opens', () => {
    const end = (p: { at: readonly [number, number]; d: number }) => p.at[1] + p.d / 2;
    const [small, middle, whole] = SITE_TIERS.food.map((t) => t.depth);
    for (const p of [FOOD.kitchen, FOOD.cold, FOOD.halls[0], FOOD.larder, FOOD.pallets[0]]) expect(end(p)).toBeLessThan(small);
    for (const p of [FOOD.halls[1], FOOD.field]) expect(end(p)).toBeLessThan(middle);
    for (const p of [FOOD.halls[2], FOOD.terrace, FOOD.pallets[1]]) expect(end(p)).toBeLessThan(whole);
  });

  it('runs the work from the silos to the cartons, left to right', () => {
    const { silos, kitchen, lift, spiral, belt } = FOOD;
    const order = [...silos.x, kitchen.at[0], lift.at[0], spiral.at[0], belt.packer, belt.end];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // the lift stands against the kitchen
    expect(lift.at[0] - lift.w / 2 - (kitchen.at[0] + kitchen.w / 2)).toBeLessThan(0.05);
  });

  it('carries every pack without a jump, on the belt all the way down', () => {
    for (const turns of [3, 5, 8]) {
      const { total, spot } = packPath(turns);
      for (let along = 0; along < total - 0.05; along += 0.05) {
        const [a, b] = [spot(along), spot(along + 0.05)];
        expect(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), `${turns} turns, ${along}`).toBeLessThan(0.075);
      }
    }
  });
});

describe('pharmaceutical site', () => {
  it('builds each slot on the land its level opens', () => {
    const end = (p: { at: readonly [number, number]; d: number }) => p.at[1] + p.d / 2;
    const [small, middle, whole] = SITE_TIERS.pharma.map((t) => t.depth);
    for (const p of [PHARMA.lab, PHARMA.sterile, PHARMA.halls[0], PHARMA.drums, PHARMA.pallets[0]]) expect(end(p)).toBeLessThan(small);
    for (const p of [PHARMA.halls[1], PHARMA.garden]) expect(end(p)).toBeLessThan(middle);
    for (const p of [PHARMA.halls[2], PHARMA.pharmacy, PHARMA.pallets[1]]) expect(end(p)).toBeLessThan(whole);
  });

  it('runs the work from the flasks to the cartons, left to right', () => {
    const { flasks, tower, belt } = PHARMA;
    const order = [...flasks.x, tower.at[0], belt.filler, belt.boxer, belt.end];
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe('steel site', () => {
  it('builds each slot on the land its level opens', () => {
    const end = (p: { at: readonly [number, number]; d: number }) => p.at[1] + p.d / 2;
    const [small, middle, whole] = SITE_TIERS.steel.map((t) => t.depth);
    for (const p of [STEEL.bay, STEEL.hoist, STEEL.cleaner, STEEL.halls[0], STEEL.scrap, STEEL.yards[0]]) expect(end(p)).toBeLessThan(small);
    for (const p of [STEEL.halls[1], STEEL.magnet]) expect(end(p)).toBeLessThan(middle);
    for (const p of [STEEL.halls[2], STEEL.frame, STEEL.yards[1]]) expect(end(p)).toBeLessThan(whole);
  });

  it('runs the work from the furnace to the finished steel, left to right', () => {
    const { furnace, bay, line } = STEEL;
    const order = [furnace.at[0], bay.at[0], ...line.stands, line.end];
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe('fuel site', () => {
  it('builds each slot on the land its level opens', () => {
    const end = (p: { at: readonly [number, number]; d: number }) => p.at[1] + p.d / 2;
    const [small, middle, whole] = SITE_TIERS.fuel.map((t) => t.depth);
    for (const p of [FUEL.tanks[0], FUEL.pumpHouse, FUEL.canopy, FUEL.yards[0]]) expect(end(p)).toBeLessThan(small);
    expect(FUEL.road.front + 0.2).toBeLessThan(small);
    for (const p of [FUEL.tanks[1], FUEL.wash]) expect(end(p)).toBeLessThan(middle);
    for (const p of [FUEL.tanks[2], FUEL.shop, FUEL.yards[1]]) expect(end(p)).toBeLessThan(whole);
  });

  it('has a road without a jump, from the street past the pumps and back', () => {
    let last = roadAt(0);
    for (let s = 0.05; s <= ROAD_LENGTH; s += 0.05) {
      const at = roadAt(s);
      expect(Math.hypot(at.x - last.x, at.z - last.z), `${s}`).toBeLessThan(0.08);
      last = at;
    }
    PUMP_AT.forEach((s, i) => expect(roadAt(s).x).toBeCloseTo(FUEL.pumps[i], 1));
  });

  it('never drives one car into another, fills every one of them, and empties when no one wants fuel', () => {
    const cars = newCars(7);
    const filled = new Set<number>();
    const run = (want: number, seconds: number) => {
      for (let t = 0; t < seconds; t += 0.03) {
        stepCars(cars, 0.03, want);
        const on = cars.filter((c) => c.state !== 'away').map((c) => c.s).sort((a, b) => a - b);
        for (let i = 1; i < on.length; i++) expect(on[i] - on[i - 1]).toBeGreaterThan(CAR_GAP - 0.02);
        cars.forEach((c, i) => c.state === 'fill' && filled.add(i));
      }
    };
    run(7, 200);
    expect(filled.size).toBe(7);
    run(0, 120);
    expect(cars.every((c) => c.state === 'away')).toBe(true);
  });
});

describe('oil pipes', () => {
  type P = readonly [number, number, number];
  /** How far a point is from a pipe, in all three directions. */
  const away = ([x, y, z]: P, path: readonly P[]) =>
    Math.min(
      ...path.slice(1).map((b, i) => {
        const a = path[i];
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const t = Math.min(1, Math.max(0, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
        return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t);
      }),
    );
  const { separator, column, flare } = OIL;
  const meets = (p: P): boolean => {
    const [x, , z] = p;
    const wall = (at: readonly [number, number], r: number) => Math.hypot(x - at[0], z - at[1]) <= r;
    return (
      OIL.pumpjacks.some(([px, pz]) => Math.hypot(x - px - 0.95, z - pz) < 0.05) ||
      OIL.tanks.some((at) => wall(at, OIL.tankR)) ||
      wall(column.at, column.r) ||
      (Math.abs(x - separator.at[0]) < separator.r && Math.abs(z - separator.at[1]) < separator.len / 2) ||
      (Math.abs(x - flare.at[0]) < 0.4 && Math.abs(z - flare.at[1]) < 0.4) ||
      Math.abs(x - OIL.headerX) < 0.01
    );
  };

  it.each(OIL_PIPES.map((p) => [p.name, p] as const))('%s: both ends meet something that is there', (_, pipe) => {
    // only pipes that stand whenever this one does count
    const others = OIL_PIPES.filter((o) => o !== pipe && o.tier <= pipe.tier && (o.slot === undefined || pipe.slot === undefined || o.slot <= pipe.slot));
    for (const end of [pipe.path[0], pipe.path[pipe.path.length - 1]]) expect(meets(end) || others.some((o) => away(end, o.path) < 0.02)).toBe(true);
  });

  it('every well has a pipe', () => {
    for (const [x, z] of OIL.pumpjacks) expect(OIL_PIPES.some((p) => p.path.some((q) => Math.hypot(q[0] - x - 0.95, q[2] - z) < 0.05))).toBe(true);
  });
});
