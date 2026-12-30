import { describe, expect, it } from 'vitest';
import { ENGINE_COMPANIES } from '../src/config/companies';
import { MARKET_CAP_RANGE } from '../src/config/sectors';
import { runMarket } from '../src/engine/market';
import { createSeesaw, lean, PUSH_EVERY, rock, TIP } from '../src/engine/seesaw';
import { indexLight } from '../src/engine/visual';
import type { IndexPoint, Lead } from '../src/engine/types';
import { generateMarket } from '../src/sim/generator';
import { simulate } from '../src/sim/run';
import { twoMonths } from '../src/sim/scenarios/twoMonths';

const play = (s: ReturnType<typeof createSeesaw>, lead: Lead, seconds: number, dt = 1 / 60) => {
  const tilts: number[] = [];
  for (let t = 0; t < seconds; t += dt) {
    rock(s, lead, dt);
    tilts.push(s.tilt);
  }
  return tilts;
};

describe('the bull and bear seesaw', () => {
  for (const dt of [1 / 60, 0.1]) {
    it(`goes to the winner and never lets the other one up, at ${Math.round(1 / dt)} frames a second`, () => {
      for (const lead of [1, -1] as const) {
        const s = createSeesaw();
        play(s, (-lead) as Lead, 10, dt);
        play(s, lead, 5, dt);
        const tilts = play(s, lead, 60, dt).map((t) => t * lead);
        expect(Math.min(...tilts)).toBeGreaterThan(TIP * 0.4);
        expect(Math.max(...tilts)).toBeLessThanOrEqual(TIP);
      }
    });
  }

  it('rests between pushes, and does push', () => {
    const s = createSeesaw();
    play(s, 1, 5);
    const tilts = play(s, 1, PUSH_EVERY * 3);
    expect(tilts.filter((t) => t === TIP).length / tilts.length).toBeGreaterThan(0.5);
    expect(Math.min(...tilts)).toBeLessThan(TIP * 0.9);
  });

  it('rocks a little to both sides when it is too close to call', () => {
    const s = createSeesaw();
    play(s, 1, 5);
    play(s, 0, 6);
    const tilts = play(s, 0, 30);
    expect(Math.max(...tilts)).toBeGreaterThan(0.02);
    expect(Math.min(...tilts)).toBeLessThan(-0.02);
    expect(Math.max(...tilts.map(Math.abs))).toBeLessThan(TIP * 0.5);
  });

  it('with reduced motion settles leaning toward the winner', () => {
    for (const lead of [1, 0, -1] as const) {
      const s = createSeesaw();
      for (let i = 0; i < 600; i++) lean(s, lead, 1 / 60);
      expect(s.tilt).toBeCloseTo(lead * TIP, 3);
    }
  });
});

describe('the light at the Exchange', () => {
  it('grows with the index move, and is plain daylight when flat', () => {
    expect([-5, -1, 0, 1, 5].map(indexLight)).toEqual([-1, -0.5, 0, 0.5, 1]);
  });
});

describe('who leads', () => {
  const tickers = ENGINE_COMPANIES.map((c) => c.ticker);
  const data = generateMarket(twoMonths, tickers, { prices: {}, capHistory: Object.fromEntries(tickers.map((t) => [t, [100]])) });
  const leads = (index?: IndexPoint[]) => runMarket({ ...data, index }, ENGINE_COMPANIES, { market: MARKET_CAP_RANGE }).map((s) => s.market.lead);

  it('needs only the index level and its last close', () => {
    const at = (pct: number): IndexPoint => ({ level: 170000 * (1 + pct / 100), prevClose: 170000 });
    // a lead must clear 0.15%, and is lost below 0.05%
    const pcts = [0, 0.12, 0.2, 0.07, 0.02, -0.12, -0.6, -0.08, 0.4];
    expect(leads(data.observations.map((_, i) => at(pcts[Math.min(i, pcts.length - 1)]))).slice(0, pcts.length)).toEqual([0, 0, 1, 1, 0, 0, -1, -1, 1]);
  });

  it('has nobody leading without an index', () => {
    expect(new Set(leads())).toEqual(new Set([0]));
  });

  it('follows the story: the bear on the worst day, the bull in the big rally', () => {
    const run = simulate(twoMonths);
    const lead = (day: number, tick: number) => run[(day - 1) * 8 + tick].market.lead;
    expect(lead(14, 6)).toBe(-1);
    expect(lead(17, 6)).toBe(1);
    // both get their days, and neither the whole story
    for (const l of [1, 0, -1]) expect(run.filter((s) => s.market.lead === l).length).toBeGreaterThan(run.length * 0.05);
  });
});
