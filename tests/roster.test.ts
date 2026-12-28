import { describe, expect, it } from 'vitest';
import { COMPANIES } from '../src/config/companies';
import { candidatesOf, cloneRoster, isDefaultRoster, DEFAULT_ROSTER, MAX_ROSTER, placedTickers, sanitizeRoster, swapInto, countIn, isDefaultCells, moveSector, moveTo, sanitizeCells, takeOff } from '../src/config/roster';
import { BLOCKS, DEFAULT_CELLS, lotOnMap, lotRect, overlaps, parkRect, setCells, type Cells } from '../src/config/layout';
import { lotDepth } from '../src/config/layout';
import { SECTORS } from '../src/config/sectors';
import { historySeed } from '../src/sim/capSeeds';

describe('roster', () => {
  it('puts up to six distinct companies of the right sector in every district, and all of them where a sector has no more', () => {
    for (const s of SECTORS) {
      const lots = DEFAULT_ROSTER[s.id];
      expect(lots).toHaveLength(Math.min(MAX_ROSTER, candidatesOf(s.id).length));
      expect(new Set(lots).size).toBe(lots.length);
      for (const t of placedTickers(DEFAULT_ROSTER).filter((x) => lots.includes(x))) expect(candidatesOf(s.id).some((c) => c.ticker === t)).toBe(true);
    }
    expect(new Set(placedTickers(DEFAULT_ROSTER)).size).toBe(SECTORS.reduce((n, s) => n + DEFAULT_ROSTER[s.id].length, 0));
  });

  it('stands bigger companies behind smaller ones, so nobody is hidden', () => {
    const cap = (t: string | null) => COMPANIES.find((c) => c.ticker === t)!.marketCap;
    for (const s of SECTORS)
      DEFAULT_ROSTER[s.id].forEach((a, i) =>
        DEFAULT_ROSTER[s.id].forEach((b, j) => {
          if (lotDepth(s.id, i) < lotDepth(s.id, j)) expect(cap(a), `${a} behind ${b}`).toBeGreaterThanOrEqual(cap(b));
        }),
      );
  });

  it('keeps a small sector small instead of filling it from its neighbours', () => {
    expect(candidatesOf('oil').map((c) => c.ticker).sort()).toEqual(['MARI', 'OGDC', 'POL', 'PPL']);
    expect(candidatesOf('fertilizer').map((c) => c.ticker).sort()).toEqual(['AGL', 'AHCL', 'EFERT', 'FATIMA', 'FFC']);
    // no lot past the last company
    expect(swapInto(DEFAULT_ROSTER, 'oil', 4, 'POL')).toBe(DEFAULT_ROSTER);
  });

  it('gives every company its own random history', () => {
    expect(new Set(COMPANIES.map((c) => historySeed(c.ticker))).size).toBe(COMPANIES.length);
  });

  it('swaps in a company that is not on the map: it takes the lot and the old one leaves', () => {
    const old = DEFAULT_ROSTER.banks[1];
    const next = swapInto(DEFAULT_ROSTER, 'banks', 1, 'ABL');
    expect(next.banks[1]).toBe('ABL');
    expect(next.banks).not.toContain(old);
    expect(new Set(next.banks).size).toBe(DEFAULT_ROSTER.banks.length);
    expect(DEFAULT_ROSTER.banks[1]).toBe(old);
  });

  it('trades places with a company that is already on another lot', () => {
    const [first, last] = [DEFAULT_ROSTER.cement[0]!, DEFAULT_ROSTER.cement[5]!];
    const next = swapInto(DEFAULT_ROSTER, 'cement', 0, last);
    expect(next.cement[0]).toBe(last);
    expect(next.cement[5]).toBe(first);
    expect(new Set(next.cement).size).toBe(DEFAULT_ROSTER.cement.length);
  });

  it('refuses a company from another sector, a lot that does not exist, and a no-op', () => {
    expect(swapInto(DEFAULT_ROSTER, 'banks', 0, 'LUCK')).toBe(DEFAULT_ROSTER);
    expect(swapInto(DEFAULT_ROSTER, 'banks', 9, 'ABL')).toBe(DEFAULT_ROSTER);
    expect(swapInto(DEFAULT_ROSTER, 'banks', 0, DEFAULT_ROSTER.banks[0]!)).toBe(DEFAULT_ROSTER);
  });

  it('reads saved rosters safely: bad, partial or tampered data falls back to the defaults', () => {
    expect(sanitizeRoster(null)).toEqual(DEFAULT_ROSTER);
    expect(sanitizeRoster('nonsense')).toEqual(DEFAULT_ROSTER);
    const good = swapInto(DEFAULT_ROSTER, 'cement', 2, 'KOHC');
    expect(sanitizeRoster(JSON.parse(JSON.stringify(good)))).toEqual(good);
    const duplicate = cloneRoster(DEFAULT_ROSTER);
    duplicate.banks[1] = duplicate.banks[0];
    expect(sanitizeRoster(duplicate).banks).toEqual(DEFAULT_ROSTER.banks);
    const wrongSector = cloneRoster(DEFAULT_ROSTER);
    wrongSector.tech[0] = 'LUCK';
    expect(sanitizeRoster(wrongSector).tech).toEqual(DEFAULT_ROSTER.tech);
    // saved when the district still had six
    expect(sanitizeRoster({ oil: ['OGDC', 'PPL', 'MARI', 'POL', 'PSO', 'SNGP'] }).oil).toEqual(DEFAULT_ROSTER.oil);
    expect(sanitizeRoster({ banks: ['x'] }).banks).toEqual(DEFAULT_ROSTER.banks);
  });

  it('knows the default city however the sectors are ordered, and any swap makes it custom', () => {
    expect(isDefaultRoster(DEFAULT_ROSTER)).toBe(true);
    expect(isDefaultRoster(cloneRoster(DEFAULT_ROSTER))).toBe(true);
    expect(isDefaultRoster(swapInto(DEFAULT_ROSTER, 'banks', 1, 'ABL'))).toBe(false);
    expect(isDefaultRoster(swapInto(swapInto(DEFAULT_ROSTER, 'banks', 1, 'ABL'), 'banks', 1, DEFAULT_ROSTER.banks[1]!))).toBe(true);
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

describe('map editor moves', () => {
  /** Every company on the map with the spot it stands on, as seen from above. */
  const spots = (cells: Cells, roster: typeof DEFAULT_ROSTER) =>
    SECTORS.flatMap((s) => roster[s.id].flatMap((t, plot) => (t ? [{ t, sector: s.id, at: lotOnMap(cells[s.id], plot).join() }] : [])));

  it('moves a company to an empty lot and leaves its old one empty', () => {
    const t = DEFAULT_ROSTER.banks[0]!;
    const next = moveTo(DEFAULT_ROSTER, 7, t);
    expect(next.banks[7]).toBe(t);
    expect(next.banks[0]).toBeNull();
    expect(countIn(next, 'banks')).toBe(6);
    expect(moveTo(next, 0, t)).toEqual(DEFAULT_ROSTER);
  });

  it('trades places on an occupied lot, and lets a new company take one over', () => {
    const [a, b] = [DEFAULT_ROSTER.tech[0]!, DEFAULT_ROSTER.tech[3]!];
    const traded = moveTo(DEFAULT_ROSTER, 3, a);
    expect([traded.tech[0], traded.tech[3]]).toEqual([b, a]);
    const replaced = moveTo(DEFAULT_ROSTER, 2, 'ABL');
    expect(replaced.banks[2]).toBe('ABL');
    expect(replaced.banks).not.toContain(DEFAULT_ROSTER.banks[2]);
  });

  it('keeps a sector between one company and six', () => {
    expect(moveTo(DEFAULT_ROSTER, 7, 'ABL')).toBe(DEFAULT_ROSTER);
    const five = takeOff(DEFAULT_ROSTER, DEFAULT_ROSTER.banks[2]!);
    expect(countIn(five, 'banks')).toBe(5);
    expect(countIn(moveTo(five, 7, 'ABL'), 'banks')).toBe(6);
    let r = DEFAULT_ROSTER;
    for (const t of placedTickers(DEFAULT_ROSTER)) r = takeOff(r, t);
    for (const s of SECTORS) expect(countIn(r, s.id)).toBe(1);
  });

  it('moves a sector to any block with its companies where they were, never on the park', () => {
    for (const s of SECTORS)
      for (const to of BLOCKS) {
        const full = moveTo(moveTo(DEFAULT_ROSTER, 7, DEFAULT_ROSTER[s.id][0]!), 6, DEFAULT_ROSTER[s.id][1]!);
        const next = moveSector(DEFAULT_CELLS, full, s.id, to);
        expect(new Set(SECTORS.map((o) => next.cells[o.id].join())).size).toBe(SECTORS.length);
        const before = spots(DEFAULT_CELLS, full);
        const after = new Map(spots(next.cells, next.roster).map((x) => [x.t, x.at]));
        expect(after.size).toBe(before.length);
        // at most one per moved sector has to step aside for the park
        for (const o of SECTORS) expect(before.filter((x) => x.sector === o.id && after.get(x.t) !== x.at).length).toBeLessThanOrEqual(1);
        // the real lots agree: nobody shares ground with anyone or with a park
        setCells(next.cells);
        const lots = SECTORS.flatMap((o) => [parkRect(o.id), ...next.roster[o.id].flatMap((t, plot) => (t ? [lotRect(o.id, plot)] : []))]);
        setCells(DEFAULT_CELLS);
        lots.forEach((a, i) => lots.forEach((b, j) => i < j && expect(overlaps(a, b)).toBe(false)));
        // and moving back undoes it
        expect(moveSector(next.cells, next.roster, s.id, DEFAULT_CELLS[s.id])).toEqual({ cells: DEFAULT_CELLS, roster: full });
      }
  });

  it('refuses the Exchange\'s block and blocks off the map', () => {
    expect(moveSector(DEFAULT_CELLS, DEFAULT_ROSTER, 'oil', [0, 0]).cells).toBe(DEFAULT_CELLS);
    expect(moveSector(DEFAULT_CELLS, DEFAULT_ROSTER, 'oil', [2, 0]).cells).toBe(DEFAULT_CELLS);
  });

  it('reads saved blocks and gaps safely', () => {
    const moved = moveSector(DEFAULT_CELLS, moveTo(DEFAULT_ROSTER, 7, DEFAULT_ROSTER.oil[0]!), 'oil', [1, 1]);
    expect(sanitizeCells(JSON.parse(JSON.stringify(moved.cells)))).toEqual(moved.cells);
    expect(sanitizeRoster(JSON.parse(JSON.stringify(moved.roster)))).toEqual(moved.roster);
    expect(isDefaultCells(moved.cells)).toBe(false);
    for (const bad of [null, 'x', {}, { ...DEFAULT_CELLS, oil: [0, 0] }, { ...DEFAULT_CELLS, oil: DEFAULT_CELLS.banks }, { ...DEFAULT_CELLS, oil: [5, 5] }]) expect(sanitizeCells(bad)).toEqual(DEFAULT_CELLS);
    expect(sanitizeRoster({ oil: [null, null] }).oil).toEqual(DEFAULT_ROSTER.oil);
  });
});
