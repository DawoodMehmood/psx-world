import { describe, expect, it } from 'vitest';
import { COMPANIES, SITE_TIERS } from '../src/config/companies';
import { DEFAULT_ROSTER, LOTS_PER_DISTRICT, MAX_ROSTER } from '../src/config/roster';
import { SECTORS } from '../src/config/sectors';
import { AVENUE_HALF, LOT_COUNT, lotCenter, districtRect, districtStreets, avenues, inflate, LAND, LOT_SIZE, lotRect, centerLines, edgeLines, overlaps, parkRect, signSpot, siteRect, SQUARE_HALF, type Rect } from '../src/config/layout';
import { footprintTier, MAX_LEVEL } from '../src/engine/ladder';
import { shadowRadius } from '../src/world/scene/shadowFit';

const inside = (r: Rect, outer: Rect) => r.minX >= outer.minX && r.maxX <= outer.maxX && r.minZ >= outer.minZ && r.maxZ <= outer.maxZ;
/** Whether a rectangle lies on land, on one piece or across the join of two. */
const onLand = (r: Rect) => [r.minX, r.maxX, (r.minX + r.maxX) / 2].every((x) => [r.minZ, r.maxZ, (r.minZ + r.maxZ) / 2].every((z) => LAND.some((land) => inside({ minX: x, maxX: x, minZ: z, maxZ: z }, land))));
const roads = () => [...avenues(), ...SECTORS.flatMap((s) => districtStreets(s.id))];

describe('city layout', () => {
  it('gives every district room for eight lots and a roster of up to six distinct companies of its own sector', () => {
    expect(LOT_COUNT).toBe(LOTS_PER_DISTRICT);
    for (const s of SECTORS) {
      const lots = DEFAULT_ROSTER[s.id];
      expect(lots.length).toBeGreaterThan(0);
      expect(lots.length).toBeLessThanOrEqual(MAX_ROSTER);
      expect(new Set(lots).size).toBe(lots.length);
      for (const t of lots) expect(COMPANIES.find((c) => c.ticker === t)?.sectorId).toBe(s.id);
    }
  });

  it('keeps lots and parks inside their district and on land, off every road and each other', () => {
    const per = LOT_COUNT + 1;
    const lots = SECTORS.flatMap((s) => [...Array.from({ length: LOT_COUNT }, (_, i) => lotRect(s.id, i)), parkRect(s.id)]);
    SECTORS.forEach((s, si) => lots.slice(si * per, si * per + per).forEach((l) => expect(inside(l, districtRect(s.id))).toBe(true)));
    lots.forEach((a, i) => {
      expect(onLand(a)).toBe(true);
      roads().forEach((r) => expect(overlaps(a, r)).toBe(false));
      lots.forEach((b, j) => i !== j && expect(overlaps(a, b)).toBe(false));
    });
  });

  it('gives every district its own block round the Exchange, on land, with only an avenue between it and every neighbour', () => {
    const exchange: Rect = { minX: -SQUARE_HALF, maxX: SQUARE_HALF, minZ: -SQUARE_HALF, maxZ: SQUARE_HALF };
    const blocks = [{ id: 'exchange', cell: [0, 0], rect: exchange }, ...SECTORS.map((s) => ({ id: s.id, cell: s.cell, rect: districtRect(s.id) }))];
    expect(new Set(blocks.map((b) => b.cell.join())).size).toBe(blocks.length);
    for (const b of blocks) {
      expect(onLand(b.rect), b.id).toBe(true);
      const next = blocks.filter((o) => Math.abs(o.cell[0] - b.cell[0]) + Math.abs(o.cell[1] - b.cell[1]) === 1);
      expect(next.length, `${b.id} touches another block`).toBeGreaterThan(0);
      for (const o of blocks) if (o !== b) expect(overlaps(b.rect, o.rect)).toBe(false);
      for (const o of next) {
        const [dx, dz] = [Math.max(b.rect.minX, o.rect.minX) - Math.min(b.rect.maxX, o.rect.maxX), Math.max(b.rect.minZ, o.rect.minZ) - Math.min(b.rect.maxZ, o.rect.maxZ)];
        expect(Math.max(dx, dz), `${b.id} to ${o.id}`).toBeCloseTo(AVENUE_HALF * 2, 9);
      }
      // an avenue runs along all four sides (past the middle nine it can be in two pieces)
      expect(avenues().filter((r) => overlaps(r, inflate(b.rect, 0.1)) && !overlaps(r, b.rect)).length, b.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('keeps the Exchange in the exact middle of the city', () => {
    expect([LAND[0].minX + LAND[0].maxX, LAND[0].minZ + LAND[0].maxZ]).toEqual([0, 0]);
  });

  it('paints lines on the avenues, but never across a street or another avenue', () => {
    const centers = centerLines();
    expect(centers.length).toBeGreaterThan(0);
    const streets = SECTORS.flatMap((s) => districtStreets(s.id));
    for (const m of centers) {
      const on = avenues().filter((a) => overlaps(a, m));
      expect(on, JSON.stringify(m)).toHaveLength(1);
      expect(inside(m, on[0])).toBe(true);
      // the way straight over the avenue from a street stays open
      for (const s of streets) expect(overlaps(m, inflate(s, AVENUE_HALF)) && (m.maxX - m.minX > m.maxZ - m.minZ ? s.minX < m.maxX && s.maxX > m.minX : s.minZ < m.maxZ && s.maxZ > m.minZ)).toBe(false);
    }
  });

  it('breaks the line at an avenue\'s side only where a street or avenue comes in on that side', () => {
    const joins = [...avenues(), ...SECTORS.flatMap((s) => districtStreets(s.id))];
    for (const line of edgeLines()) {
      const flat = line.maxX - line.minX > line.maxZ - line.minZ;
      // step sideways off the avenue: no street may start there
      const side = inflate(line, 0.12);
      for (const r of joins) if (r.maxX - r.minX > r.maxZ - r.minZ !== flat) expect(overlaps(flat ? { ...side, minX: line.minX, maxX: line.maxX } : { ...side, minZ: line.minZ, maxZ: line.maxZ }, r)).toBe(false);
    }
    // the Exchange has no streets, so each side of its block is one unbroken line
    expect(edgeLines().filter((l) => overlaps(l, { minX: -SQUARE_HALF - 0.3, maxX: SQUARE_HALF + 0.3, minZ: -SQUARE_HALF - 0.3, maxZ: SQUARE_HALF + 0.3 }))).toHaveLength(4);
  });

  it('keeps every road on land', () => {
    for (const r of roads()) {
      const corners = [[r.minX, r.minZ], [r.minX, r.maxZ], [r.maxX, r.minZ], [r.maxX, r.maxZ]];
      for (const [x, z] of corners) expect(LAND.some((land) => inside({ minX: x, maxX: x, minZ: z, maxZ: z }, land)), JSON.stringify(r)).toBe(true);
    }
  });

  it('fits every site tier inside its lot, each tier deeper than the last, the last filling the lot', () => {
    for (const tiers of Object.values(SITE_TIERS)) {
      tiers.forEach((t, i) => {
        expect(t.depth).toBeLessThanOrEqual(LOT_SIZE);
        if (i > 0) expect(t.depth).toBeGreaterThan(tiers[i - 1].depth);
      });
      expect(tiers[tiers.length - 1].depth).toBe(LOT_SIZE);
    }
    for (const s of SECTORS) {
      for (let plot = 0; plot < LOT_COUNT; plot++) {
        const archetype = COMPANIES.find((c) => c.sectorId === s.id)!.archetype;
        for (const t of SITE_TIERS[archetype]) expect(inside(siteRect(s.id, plot, t.depth), lotRect(s.id, plot))).toBe(true);
      }
    }
  });

  it('grows every site toward the camera: deeper tiers only add land at the front (+z)', () => {
    for (const s of SECTORS) {
      const tiers = SITE_TIERS[COMPANIES.find((c) => c.sectorId === s.id)!.archetype];
      for (let plot = 0; plot < LOT_COUNT; plot++) for (let i = 1; i < tiers.length; i++) {
        const before = siteRect(s.id, plot, tiers[i - 1].depth);
        const after = siteRect(s.id, plot, tiers[i].depth);
        expect([after.minX, after.maxX, after.minZ]).toEqual([before.minX, before.maxX, before.minZ]);
        expect(after.maxZ).toBeGreaterThan(before.maxZ);
      }
    }
  });

  it('gives every archetype three tiers, one for each footprint step of the level ladder', () => {
    for (const tiers of Object.values(SITE_TIERS)) expect(tiers).toHaveLength(footprintTier(MAX_LEVEL));
  });

  it('stands each district sign inside its park', () => {
    for (const s of SECTORS) {
      const [x, z] = signSpot(s.id);
      // Board is ~3.8 wide with its frame, turned 45°, so it reaches ~1.4 along each axis.
      const sign: Rect = { minX: x - 1.4, maxX: x + 1.4, minZ: z - 1.4, maxZ: z + 1.4 };
      expect(inside(sign, parkRect(s.id))).toBe(true);
    }
  });

  it('uses unique tickers', () => {
    expect(new Set(COMPANIES.map((c) => c.ticker)).size).toBe(COMPANIES.length);
  });

  it('puts the camera target for every lot at the middle of that lot', () => {
    for (const s of SECTORS) for (let plot = 0; plot < LOT_COUNT; plot++) {
      const [x, z] = lotCenter(s.id, plot);
      expect(inside({ minX: x, maxX: x, minZ: z, maxZ: z }, lotRect(s.id, plot))).toBe(true);
    }
  });
});

describe('shadow fit', () => {
  it('shrinks with zoom, grows with the screen, and never exceeds its cap', () => {
    expect(shadowRadius(1280, 800, 40, 92)).toBeLessThan(shadowRadius(1280, 800, 20, 92));
    expect(shadowRadius(1280, 800, 20, 92)).toBeLessThan(shadowRadius(2560, 1600, 20, 92));
    expect(shadowRadius(1280, 800, 0.5, 92)).toBe(92);
  });

  it('covers the visible ground with room to spare', () => {
    // at the opening zoom the visible half-width is width / zoom / 2 in world units
    const zoom = 20;
    const half = 1280 / zoom / 2;
    expect(shadowRadius(1280, 800, zoom, 92)).toBeGreaterThan(half);
  });
});
