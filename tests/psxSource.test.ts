import { describe, expect, it } from 'vitest';
import { ENGINE_COMPANIES } from '../src/config/companies';
import { MARKET_CAP_RANGE } from '../src/config/sectors';
import { pathOf, psxMarket, type PsxBar, type PsxSnapshot } from '../src/data/psxSource';
import { runMarket } from '../src/engine/market';
import { TICKS_PER_DAY } from '../src/engine/types';
import { generateMarket } from '../src/sim/generator';
import { twoMonths } from '../src/sim/scenarios/twoMonths';

const date = (i: number) => new Date(Date.UTC(2020, 0, 1 + i)).toISOString().slice(0, 10);
const flat = (i: number, price: number, volume = 800): PsxBar => ({ date: date(i), open: price, high: price, low: price, close: price, volume });
const lucky = ENGINE_COMPANIES.filter((c) => c.ticker === 'LUCK');
const cap = { market: MARKET_CAP_RANGE };

/** One company with 300 quiet days at Rs 100, then whatever the test adds. */
const snapshot = (last: PsxBar[], more: Partial<PsxSnapshot['companies'][string]> = {}): PsxSnapshot => ({
  format: 1,
  source: 'test',
  companies: { LUCK: { shares: 1e9, bars: [...Array.from({ length: 300 }, (_, i) => flat(i, 100)), ...last], ...more } },
});

describe('PSX data adapter', () => {
  it('gives the engine the same closes and health as the intraday data the daily bars were made from', () => {
    const tickers = ENGINE_COMPANIES.map((c) => c.ticker);
    const capHistory = Object.fromEntries(tickers.map((t) => [t, [100]]));
    const original = generateMarket(twoMonths, tickers, { prices: {}, capHistory });
    const bars = (t: string): PsxBar[] => {
      const { closes, volumes } = original.history[t];
      const ticks = original.observations.flatMap((row) => row.filter((o) => o.ticker === t));
      const played = Array.from({ length: twoMonths.days }, (_, d) => {
        const day = ticks.slice(d * TICKS_PER_DAY, (d + 1) * TICKS_PER_DAY);
        const prices = day.map((o) => o.price);
        return { date: date(closes.length + d), open: prices[0], high: Math.max(...prices), low: Math.min(...prices), close: prices[7], volume: day.reduce((a, o) => a + o.volume, 0) };
      });
      return [...closes.map((c, i) => flat(i, c, volumes[i])), ...played];
    };
    const made = psxMarket({ format: 1, source: 'test', companies: Object.fromEntries(ENGINE_COMPANIES.map((c) => [c.ticker, { shares: c.sharesOutstanding, bars: bars(c.ticker) }])) }, ENGINE_COMPANIES, twoMonths.days);

    const want = runMarket(original, ENGINE_COMPANIES, cap);
    const got = runMarket(made.data, made.companies, cap);
    expect(got).toHaveLength(want.length);
    for (let i = TICKS_PER_DAY - 1; i < want.length; i += TICKS_PER_DAY) {
      for (const t of tickers) {
        expect(got[i].companies[t].price).toBeCloseTo(want[i].companies[t].price, 6);
        expect(got[i].companies[t].health).toBe(want[i].companies[t].health);
        expect(got[i].companies[t].volumeRatio).toBeCloseTo(want[i].companies[t].volumeRatio, 6);
      }
    }
  });

  it('walks a day from open to close through its low and high', () => {
    const up = pathOf({ open: 100, high: 110, low: 95, close: 108 });
    expect(up).toHaveLength(TICKS_PER_DAY);
    expect([up[0], up[2], up[5], up[7]]).toEqual([100, 95, 110, 108]);
    const down = pathOf({ open: 100, high: 110, low: 90, close: 92 });
    expect([down[0], down[2], down[5], down[7]]).toEqual([100, 110, 90, 92]);
  });

  it('does not read a split as a crash', () => {
    const last = [flat(300, 50, 1600), flat(301, 50, 1600)];
    const split = psxMarket(snapshot(last, { splits: [{ date: date(300), factor: 2 }] }), lucky, 2);
    const end = runMarket(split.data, split.companies, cap)[15].companies.LUCK;
    expect(end).toMatchObject({ direction: 'FLAT', health: 'STEADY', activity: 'NORMAL' });
    expect(new Set(split.data.capHistory.LUCK)).toEqual(new Set([50]));

    const unadjusted = psxMarket(snapshot(last), lucky, 2);
    expect(runMarket(unadjusted.data, unadjusted.companies, cap)[15].companies.LUCK.health).toBe('STRUGGLING');
  });

  it('keeps the last close on a day a company did not trade', () => {
    const two = ENGINE_COMPANIES.filter((c) => c.ticker === 'LUCK' || c.ticker === 'DGKC');
    const s = snapshot([flat(300, 120)]);
    s.companies.DGKC = { shares: 1e9, bars: snapshot([]).companies.LUCK.bars };
    const { data, companies } = psxMarket(s, two, 1);
    const end = runMarket(data, companies, cap)[7].companies;
    expect(end.LUCK.price).toBe(120);
    expect(end.DGKC).toMatchObject({ price: 100, activity: 'QUIET', direction: 'FLAT', halted: false });
  });

  it('freezes the price during a halt and still trades the full day volume', () => {
    const { data, companies } = psxMarket(snapshot([{ date: date(300), open: 100, high: 107, low: 100, close: 107, volume: 600, halt: [2, 3], dividend: true }]), lucky, 1);
    const day = data.observations.map((row) => row[0]);
    expect(day.map((o) => o.halted)).toEqual([false, false, true, true, false, false, false, false]);
    expect(day[3].price).toBe(day[1].price);
    expect(day.reduce((a, o) => a + o.volume, 0)).toBeCloseTo(600);
    const run = runMarket(data, companies, cap);
    expect(run[0].companies.LUCK.events.map((e) => e.type)).toContain('DIVIDEND');
    expect(run[2].companies.LUCK.events.map((e) => e.type)).toContain('HALT');
  });

  it('refuses unusable data and says what is wrong', () => {
    const bad = (last: PsxBar[]) => () => psxMarket(snapshot(last), lucky, 1);
    expect(() => psxMarket(snapshot([]), ENGINE_COMPANIES, 1)).toThrow('MEBL: missing');
    expect(bad([flat(300, 0)])).toThrow('prices must be above 0');
    expect(bad([{ ...flat(300, 100), high: 90 }])).toThrow('between low and high');
    expect(bad([flat(299, 100)])).toThrow('oldest first');
    expect(() => psxMarket(snapshot([]), lucky, 300)).toThrow('cannot replay');
    expect(() => psxMarket({ ...snapshot([]), format: 2 as 1 }, lucky, 1)).toThrow('unknown format');
    const listedLate = snapshot([]);
    listedLate.companies.DGKC = { shares: 1e9, bars: [flat(299, 100)] };
    expect(() => psxMarket(listedLate, ENGINE_COMPANIES.filter((c) => c.ticker === 'LUCK' || c.ticker === 'DGKC'), 1)).toThrow('DGKC: no price before');
  });
});
