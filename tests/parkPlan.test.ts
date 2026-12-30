import { describe, expect, it } from 'vitest';
import { SECTORS } from '../src/config/sectors';
import { badForTree, BUSHES, behindLamp, behindLandmark, LAMPS, PLINTH } from '../src/world/scene/parkPlan';

const scene = import.meta.glob('../src/world/scene/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('park plan', () => {
  it('stands every landmark on the same paving', () => {
    // each landmark uses the shared base once, and nobody draws a wide round base of their own
    const all = Object.entries(scene).filter(([file]) => !/Plinth|Scenery/.test(file)).map(([, code]) => code).join('\n');
    expect(all.match(/<Plinth /g)).toHaveLength(SECTORS.length);
    const own = [...all.matchAll(/<Cyl r=\{(\d[\d.]*)\} h=\{0\.\d+\} color/g)].map((m) => Number(m[1]));
    expect(Math.max(...own)).toBeLessThan(PLINTH.floor);
  });

  it('keeps the lamps out of the view of the landmark, in front and behind', () => {
    // across the screen a place is as far aside as x - z says
    for (const [x, z] of LAMPS) expect(Math.abs(x - z) / Math.SQRT2, `${x}, ${z}`).toBeGreaterThan(PLINTH.r + 0.18);
  });

  it('puts every lamp on the same side of its path', () => {
    // each lamp is the one before it turned a quarter round the middle
    LAMPS.forEach(([x, z], i) => {
      const [nx, nz] = LAMPS[(i + 1) % LAMPS.length];
      expect(nx + z).toBeCloseTo(0);
      expect(nz - x).toBeCloseTo(0);
    });
  });

  it('knows what a lamp post covers, and what covers it', () => {
    const [x, z] = LAMPS[0];
    expect(behindLamp(x - 1, z - 1)).toBe(true);
    expect(behindLamp(x + 1, z + 1)).toBe(false);
    expect(badForTree(x + 1, z + 1)).toBe(true);
    expect(badForTree(6, 0.5)).toBe(true);
    expect(badForTree(6, -5)).toBe(false);
  });

  it('keeps every bush out from behind the lamp posts', () => {
    for (const [x, z] of BUSHES) {
      expect(behindLamp(x, z), `${x}, ${z}`).toBe(false);
      expect(behindLandmark(x, z), `${x}, ${z}`).toBe(false);
    }
    expect(badForTree(-4.5, -4.5)).toBe(true);
  });
});
