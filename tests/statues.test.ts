import { describe, expect, it } from 'vitest';
import { lotCenter, STATUE_AT } from '../src/config/layout';
import { SECTORS } from '../src/config/sectors';
import { createVisit, statueLine, statueNear, takesOf, visit } from '../src/sound/statues';

const seeded = () => {
  let s = 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const at = (statue: 'bull' | 'bear', zoom = 4) => ({ x: STATUE_AT[statue][0], z: STATUE_AT[statue][1], zoom });
/** The moments a statue speaks while the camera stays put, checked ten times a second. */
function stay(v: ReturnType<typeof createVisit>, l: { x: number; z: number; zoom: number }, lead: -1 | 0 | 1, from: number, to: number) {
  const spoke: number[] = [];
  for (let i = Math.round(from * 10); i < to * 10; i++) if (visit(v, l, lead, i / 10)) spoke.push(i / 10);
  return spoke;
}

describe('what the statues say', () => {
  it('has a clean line for each animal in each market', () => {
    const lines = (['bull', 'bear'] as const).flatMap((statue) => ([-1, 0, 1] as const).flatMap((lead) => Array.from({ length: takesOf(statue, lead) }, (_, take) => statueLine(statue, lead, 24000, take, seeded()))));
    expect(lines).toHaveLength(7);
    for (const line of lines) {
      expect(line.every(Number.isFinite)).toBe(true);
      const peak = line.reduce((most, s) => Math.max(most, Math.abs(s)), 0);
      expect(peak).toBeGreaterThan(0.25);
      expect(peak).toBeLessThan(0.95);
      // silent at both ends, so it neither clicks nor is cut off
      expect(Math.abs(line[0])).toBeLessThan(0.01);
      expect(Math.max(...line.slice(-240).map(Math.abs))).toBeLessThan(0.01);
    }
    expect(new Set(lines.map((l) => l.slice(0, 48000).join())).size).toBe(lines.length);
  });
});

describe('when they speak', () => {
  it('only up close to one of them', () => {
    expect(statueNear(at('bull'), null)).toBe('bull');
    expect(statueNear(at('bear'), null)).toBe('bear');
    expect(statueNear(at('bull', 2), null)).toBeNull();
    // the Exchange itself, the seesaw, and flying to any company
    expect(statueNear({ x: 0, z: 0, zoom: 4 }, null)).toBeNull();
    expect(statueNear({ x: 15, z: 15, zoom: 8 }, null)).toBeNull();
    for (const s of SECTORS)
      for (let plot = 0; plot < 6; plot++) {
        const [x, z] = lotCenter(s.id, plot);
        expect(statueNear({ x, z, zoom: 3.4 }, null)).toBeNull();
      }
  });

  it('once on arrival and then now and then, but not to a passer-by', () => {
    const v = createVisit();
    expect(stay(v, at('bull'), 1, 0, 0.4)).toEqual([]);
    expect(stay(v, { x: 0, z: 0, zoom: 1 }, 1, 0.4, 2)).toEqual([]);
    const spoke = stay(v, at('bull'), 1, 2, 45);
    expect(spoke).toHaveLength(3);
    expect(spoke[0]).toBeCloseTo(2.5, 5);
    expect(spoke[1] - spoke[0]).toBeCloseTo(20, 5);
  });

  it('answers the other animal at once, and a new leader soon', () => {
    const v = createVisit();
    expect(stay(v, at('bull'), 1, 0, 2)).toHaveLength(1);
    expect(stay(v, at('bear'), 1, 2, 4)).toHaveLength(1);
    expect(stay(v, at('bear'), -1, 4, 12)).toHaveLength(1);
  });

  it('does not repeat itself when the camera wobbles at the edge', () => {
    const v = createVisit();
    let count = 0;
    for (let i = 0; i < 100; i++) if (visit(v, at('bull', i % 2 ? 3.45 : 3.2), 1, i / 10)) count++;
    expect(count).toBe(1);
  });
});
