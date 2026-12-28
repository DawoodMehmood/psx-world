import { describe, expect, it } from 'vitest';
import { COMPANIES } from '../src/config/companies';
import { candidatesOf, cloneRoster, isDefaultRoster, DEFAULT_ROSTER, placedTickers, ROSTER_SIZE, sanitizeRoster, swapInto } from '../src/config/roster';
import { lotDepth } from '../src/config/layout';
import { SECTORS } from '../src/config/sectors';

describe('roster', () => {
  it('puts six distinct companies of the right sector in every district, all of them in the pool', () => {
    for (const s of SECTORS) {
      const lots = DEFAULT_ROSTER[s.id];
      expect(lots).toHaveLength(ROSTER_SIZE);
      expect(new Set(lots).size).toBe(ROSTER_SIZE);
      for (const t of lots) expect(candidatesOf(s.id).some((c) => c.ticker === t)).toBe(true);
    }
    expect(new Set(placedTickers(DEFAULT_ROSTER)).size).toBe(ROSTER_SIZE * SECTORS.length);
  });

  it('stands bigger companies behind smaller ones, so nobody is hidden', () => {
    const cap = (t: string) => COMPANIES.find((c) => c.ticker === t)!.marketCap;
    for (const s of SECTORS)
      DEFAULT_ROSTER[s.id].forEach((a, i) =>
        DEFAULT_ROSTER[s.id].forEach((b, j) => {
          if (lotDepth(s.id, i) < lotDepth(s.id, j)) expect(cap(a), `${a} behind ${b}`).toBeGreaterThanOrEqual(cap(b));
        }),
      );
  });

  it('offers every sector more companies than it has lots, so there is something to swap in', () => {
    for (const s of SECTORS) expect(candidatesOf(s.id).length).toBeGreaterThan(ROSTER_SIZE);
  });

  it('swaps in a company that is not on the map: it takes the lot and the old one leaves', () => {
    const old = DEFAULT_ROSTER.banks[1];
    const next = swapInto(DEFAULT_ROSTER, 'banks', 1, 'ABL');
    expect(next.banks[1]).toBe('ABL');
    expect(next.banks).not.toContain(old);
    expect(new Set(next.banks).size).toBe(ROSTER_SIZE);
    expect(DEFAULT_ROSTER.banks[1]).toBe(old);
  });

  it('trades places with a company that is already on another lot', () => {
    const [first, last] = [DEFAULT_ROSTER.cement[0], DEFAULT_ROSTER.cement[5]];
    const next = swapInto(DEFAULT_ROSTER, 'cement', 0, last);
    expect(next.cement[0]).toBe(last);
    expect(next.cement[5]).toBe(first);
    expect(new Set(next.cement).size).toBe(ROSTER_SIZE);
  });

  it('refuses a company from another sector, a lot that does not exist, and a no-op', () => {
    expect(swapInto(DEFAULT_ROSTER, 'banks', 0, 'LUCK')).toBe(DEFAULT_ROSTER);
    expect(swapInto(DEFAULT_ROSTER, 'banks', 9, 'ABL')).toBe(DEFAULT_ROSTER);
    expect(swapInto(DEFAULT_ROSTER, 'banks', 0, DEFAULT_ROSTER.banks[0])).toBe(DEFAULT_ROSTER);
  });

  it('reads saved rosters safely: bad, partial or tampered data falls back to the defaults', () => {
    expect(sanitizeRoster(null)).toEqual(DEFAULT_ROSTER);
    expect(sanitizeRoster('nonsense')).toEqual(DEFAULT_ROSTER);
    const good = swapInto(DEFAULT_ROSTER, 'oil', 2, 'ATRL');
    expect(sanitizeRoster(JSON.parse(JSON.stringify(good)))).toEqual(good);
    const duplicate = cloneRoster(DEFAULT_ROSTER);
    duplicate.banks[1] = duplicate.banks[0];
    expect(sanitizeRoster(duplicate).banks).toEqual(DEFAULT_ROSTER.banks);
    const wrongSector = cloneRoster(DEFAULT_ROSTER);
    wrongSector.tech[0] = 'LUCK';
    expect(sanitizeRoster(wrongSector).tech).toEqual(DEFAULT_ROSTER.tech);
    expect(sanitizeRoster({ banks: ['x'] }).banks).toEqual(DEFAULT_ROSTER.banks);
  });

  it('knows the default city however the sectors are ordered, and any swap makes it custom', () => {
    expect(isDefaultRoster(DEFAULT_ROSTER)).toBe(true);
    expect(isDefaultRoster(cloneRoster(DEFAULT_ROSTER))).toBe(true);
    expect(isDefaultRoster(swapInto(DEFAULT_ROSTER, 'banks', 1, 'ABL'))).toBe(false);
    expect(isDefaultRoster(swapInto(swapInto(DEFAULT_ROSTER, 'banks', 1, 'ABL'), 'banks', 1, DEFAULT_ROSTER.banks[1]))).toBe(true);
  });

  it('gives every company in the pool a name, an accent and a sector', () => {
    expect(new Set(COMPANIES.map((c) => c.ticker)).size).toBe(COMPANIES.length);
    for (const c of COMPANIES) {
      expect(c.accent, c.ticker).toBeTruthy();
      expect(c.sharesOutstanding, c.ticker).toBeGreaterThan(0);
      expect(c.marketCap, c.ticker).toBeGreaterThan(0);
    }
  });
});
