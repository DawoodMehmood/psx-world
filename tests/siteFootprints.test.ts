import { describe, expect, it } from 'vitest';
import { SITE_TIERS } from '../src/config/companies';
import { LOT_SIZE } from '../src/config/layout';
import { AUTO, autoFootprints, bankFootprints, FERT, fertilizerFootprints, oilFootprints, powerFootprints, techFootprints, type Rect } from '../src/world/buildings/siteFootprints';

const sites: [string, () => Rect[]][] = [
  ['banks', bankFootprints],
  ['oil', oilFootprints],
  ['tech', techFootprints],
  ['power', powerFootprints],
  ['fertilizer', fertilizerFootprints],
  ['autos', autoFootprints],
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

  it('leaves the assembly line in view over the hall in front of it', () => {
    const { line, halls } = AUTO;
    const back = halls[1].at[1] - halls[1].d / 2;
    // a point k tiles behind something shows above it when its height plus k is more (sitePlan.ts); the roof's teeth add 0.5
    expect(0.6 + (back - line.z)).toBeGreaterThan(halls[1].h + 0.5);
  });
});
