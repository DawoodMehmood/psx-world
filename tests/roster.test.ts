import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { COMPANIES } from '../src/config/companies';
import { candidatesOf, cloneRoster, isDefaultRoster, DEFAULT_ROSTER, DEFAULT_CITY, LOTS_PER_DISTRICT, isDefaultCity, movePark, sanitizeParks, type City, placedTickers, sanitizeRoster, swapInto, countIn, isDefaultCells, moveSector, moveTo, sanitizeCells, takeOff } from '../src/config/roster';
import { BLOCKS, CORNER, DEFAULT_CELLS, DEFAULT_PARKS, lotOnMap, lotRect, overlaps, parkOnMap, parkRect, setLayout } from '../src/config/layout';
import { lotDepth } from '../src/config/layout';
import { SECTORS } from '../src/config/sectors';
import { historySeed } from '../src/sim/capSeeds';

describe('roster', () => {
  it('puts up to six distinct companies of the right sector in every district, and all of them where a sector has no more', () => {
    for (const s of SECTORS) {
      const lots = DEFAULT_ROSTER[s.id].filter((t) => t !== null);
      expect(lots).toHaveLength(Math.min(6, candidatesOf(s.id).length));
      expect(new Set(lots).size).toBe(lots.length);
      for (const t of placedTickers(DEFAULT_ROSTER).filter((x) => lots.includes(x))) expect(candidatesOf(s.id).some((c) => c.ticker === t)).toBe(true);
    }
    expect(new Set(placedTickers(DEFAULT_ROSTER)).size).toBe(SECTORS.reduce((n, s) => n + DEFAULT_ROSTER[s.id].filter((t) => t !== null).length, 0));
  });

  it('keeps the refineries where the user placed them', () => {
    expect(DEFAULT_ROSTER.refinery).toEqual(['CNERGY', 'ATRL', 'NRL', null, 'PRL']);
  });

  it('stands bigger companies behind smaller ones, so nobody is hidden, except the refineries placed by hand', () => {
    const cap = (t: string | null) => COMPANIES.find((c) => c.ticker === t)!.marketCap;
    for (const s of SECTORS.filter((x) => x.id !== 'refinery'))
      DEFAULT_ROSTER[s.id].forEach((a, i) =>
        DEFAULT_ROSTER[s.id].forEach((b, j) => {
          if (lotDepth(s.id, i) < lotDepth(s.id, j)) expect(cap(a), `${a} behind ${b}`).toBeGreaterThanOrEqual(cap(b));
        }),
      );
  });

  it('gives lots at the same depth out in lot order, not by a rounding error', () => {
    for (const s of SECTORS) expect(new Set(Array.from({ length: LOTS_PER_DISTRICT }, (_, plot) => lotDepth(s.id, plot))).size, s.id).toBeLessThanOrEqual(5);
    expect(DEFAULT_ROSTER.cement).toEqual(['LUCK', 'BWCL', 'FCCL', 'MLCF', 'DGKC', 'CHCC']);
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
      // a color three.js can read: one it can't leaves the building white
      expect(new Color('#ffffff').set(c.accent).getHexString(), c.ticker).not.toBe('ffffff');
      expect(c.sharesOutstanding, c.ticker).toBeGreaterThan(0);
      expect(c.marketCap, c.ticker).toBeGreaterThan(0);
    }
  });
});

describe('map editor moves', () => {
  /** Every company and park on the map with the spot it has, as seen from above. */
  const spots = ({ cells, parks, roster }: City) =>
    SECTORS.flatMap((s) => [
      { t: `${s.id} park`, at: parkOnMap(cells[s.id], parks[s.id]).join() },
      ...roster[s.id].flatMap((t, plot) => (t ? [{ t, at: lotOnMap(cells[s.id], plot, parks[s.id]).join() }] : [])),
    ]);
  const seen = (city: City) => new Map(spots(city).map((x) => [x.t, x.at]));
  /** The real lots agree: nobody shares ground with anyone or with a park. */
  const expectNoOverlap = ({ cells, parks, roster }: City) => {
    setLayout(cells, parks);
    const lots = SECTORS.flatMap((o) => [parkRect(o.id), ...roster[o.id].flatMap((t, plot) => (t ? [lotRect(o.id, plot)] : []))]);
    setLayout(DEFAULT_CELLS, DEFAULT_PARKS);
    // one assertion for all the pairs: one each is most of a million over these tests, too slow for GitHub's machine
    expect(lots.flatMap((a, i) => lots.slice(i + 1).filter((b) => overlaps(a, b)).map((b) => [a, b]))).toEqual([]);
  };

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

  it('fills all eight lots, then only takes a new company in place of another, and never empties a sector', () => {
    const spare = candidatesOf('banks').map((c) => c.ticker).filter((t) => !DEFAULT_ROSTER.banks.includes(t));
    const full = moveTo(moveTo(DEFAULT_ROSTER, 6, spare[0]), 7, spare[1]);
    expect(countIn(full, 'banks')).toBe(LOTS_PER_DISTRICT);
    expect(sanitizeRoster(JSON.parse(JSON.stringify(full)))).toEqual(full);
    expect(countIn(moveTo(full, 3, spare[2]), 'banks')).toBe(LOTS_PER_DISTRICT);
    expect(moveTo(full, 8, spare[2])).toBe(full);
    let r = DEFAULT_ROSTER;
    for (const t of placedTickers(DEFAULT_ROSTER)) r = takeOff(r, t);
    for (const s of SECTORS) expect(countIn(r, s.id)).toBe(1);
  });

  it('moves a park to any lot, wherever it was: the company there goes to its old place and nobody else moves', () => {
    for (const s of SECTORS)
      for (let first = 0; first < LOTS_PER_DISTRICT; first++) {
        const start = movePark(DEFAULT_CITY, s.id, first);
        for (let plot = 0; plot < LOTS_PER_DISTRICT; plot++) {
          const before = seen(start);
          const after = seen(movePark(start, s.id, plot));
          const park = `${s.id} park`;
          const moved = start.roster[s.id][plot];
          expect(after.get(park)).toBe(lotOnMap(start.cells[s.id], plot, start.parks[s.id]).join());
          for (const [t, at] of before) if (t !== park) expect(after.get(t), t).toBe(t === moved ? before.get(park) : at);
        }
        expectNoOverlap(movePark(start, s.id, (first + 3) % LOTS_PER_DISTRICT));
        // the lot the park took has the corner, so moving the park there undoes it
        expect(movePark(start, s.id, first)).toEqual(DEFAULT_CITY);
      }
  });

  it('moves a sector to any block with its companies and park where they were', () => {
    for (const s of SECTORS)
      for (const to of BLOCKS)
        for (const city of [DEFAULT_CITY, movePark({ ...DEFAULT_CITY, roster: moveTo(DEFAULT_ROSTER, 7, DEFAULT_ROSTER[s.id][0]!) }, s.id, 3)]) {
          const next = moveSector(city, s.id, to);
          expect(new Set(SECTORS.map((o) => next.cells[o.id].join())).size).toBe(SECTORS.length);
          expect(seen(next)).toEqual(seen(city));
          expectNoOverlap(next);
          expect(moveSector(next, s.id, DEFAULT_CELLS[s.id])).toEqual(city);
        }
  });

  it('keeps a saved map made before a sector was added, and gives the new sector a free block', () => {
    const { food, ...before } = DEFAULT_CELLS;
    expect(sanitizeCells(before)).toEqual({ ...before, food });
    // its own block was taken in that map
    const taken = sanitizeCells({ ...before, oil: food });
    expect(taken.oil).toEqual(food);
    expect(new Set(SECTORS.map((s) => taken[s.id].join())).size).toBe(SECTORS.length);
  });

  it('says what every automobile company makes, and nobody else', () => {
    for (const c of COMPANIES) expect(c.makes !== undefined, c.ticker).toBe(c.sectorId === 'autos');
  });

  it('says what every food company packs, and nobody else', () => {
    for (const c of COMPANIES) expect(c.packs !== undefined, c.ticker).toBe(c.sectorId === 'food');
  });

  it('says what every pharmaceutical company makes, and nobody else', () => {
    for (const c of COMPANIES) expect(c.doses !== undefined, c.ticker).toBe(c.sectorId === 'pharma');
  });

  it('says what every steel company makes, and nobody else', () => {
    for (const c of COMPANIES) expect(c.steel !== undefined, c.ticker).toBe(c.sectorId === 'steel');
  });

  it('says what every fuel company sells, and nobody else', () => {
    for (const c of COMPANIES) expect(c.fuel !== undefined, c.ticker).toBe(c.sectorId === 'fuel');
  });

  it('says what every refinery is known for, and nobody else', () => {
    for (const c of COMPANIES) expect(c.refinery !== undefined, c.ticker).toBe(c.sectorId === 'refinery');
  });

  it('says what every sugar mill makes besides sugar, and nobody else', () => {
    for (const c of COMPANIES) expect(c.sugar !== undefined, c.ticker).toBe(c.sectorId === 'sugar');
  });

  it('refuses the Exchange\'s block and blocks off the map', () => {
    expect(moveSector(DEFAULT_CITY, 'oil', [0, 0])).toBe(DEFAULT_CITY);
    expect(moveSector(DEFAULT_CITY, 'oil', [3, 0])).toBe(DEFAULT_CITY);
  });

  it('reads saved blocks and gaps safely', () => {
    const moved = moveSector({ ...DEFAULT_CITY, roster: moveTo(DEFAULT_ROSTER, 7, DEFAULT_ROSTER.oil[0]!) }, 'oil', [-1, -1]);
    expect(sanitizeCells(JSON.parse(JSON.stringify(moved.cells)))).toEqual(moved.cells);
    expect(sanitizeRoster(JSON.parse(JSON.stringify(moved.roster)))).toEqual(moved.roster);
    expect(moved.parks.oil).not.toBe(CORNER);
    expect(sanitizeParks(JSON.parse(JSON.stringify(moved.parks)))).toEqual(moved.parks);
    for (const bad of [null, 'x', {}, { oil: 9 }, { oil: -1 }, { oil: 1.5 }, { oil: '2' }]) expect(sanitizeParks(bad)).toEqual(DEFAULT_PARKS);
    expect(isDefaultCells(moved.cells)).toBe(false);
    expect(isDefaultCity(DEFAULT_CITY)).toBe(true);
    expect(isDefaultCity(movePark(DEFAULT_CITY, 'oil', 7))).toBe(false);
    for (const bad of [null, 'x', {}, { ...DEFAULT_CELLS, oil: [0, 0] }, { ...DEFAULT_CELLS, oil: DEFAULT_CELLS.banks }, { ...DEFAULT_CELLS, oil: [5, 5] }]) expect(sanitizeCells(bad)).toEqual(DEFAULT_CELLS);
    expect(sanitizeRoster({ oil: [null, null] }).oil).toEqual(DEFAULT_ROSTER.oil);
  });
});
