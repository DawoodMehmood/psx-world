import { COMPANIES, COMPANY_BY_TICKER } from './companies';
import { BLOCKS, CORNER, DEFAULT_CELLS, DEFAULT_PARKS, layoutAfterMove, LOT_COUNT, lotDepth, type Cells, type Parks } from './layout';
import { SECTORS, type SectorId } from './sectors';

/*
 * Which company stands on which lot (DESIGN.md: lots are separate from
 * companies). A district has LOTS_PER_DISTRICT lots, nearest the Exchange
 * first. The default city uses up to six of them, fewer in a sector with fewer
 * companies, to keep some open ground; a viewer can fill them all. The default ones are hand-picked for variety of
 * size, not the biggest N, and stand with the biggest at the back so nobody is
 * hidden (SPEC §3), except the refineries, which are placed by hand. A viewer can swap any lot for another company of the same
 * sector from its card, and move companies and whole sectors in the map editor
 * (ui/MapEditor.tsx, store/useRosterStore.ts).
 */

export const LOTS_PER_DISTRICT = LOT_COUNT;

/** For each sector the company on each lot, null where a lot is empty; lots past the end are empty too. */
export type Roster = Record<SectorId, (string | null)[]>;

/** The companies on the map by default. Their order here doesn't matter. */
const PICKS: Record<Exclude<SectorId, 'refinery'>, string[]> = {
  banks: ['MEBL', 'HBL', 'UBL', 'MCB', 'BAFL', 'BOP'],
  oil: ['OGDC', 'PPL', 'MARI', 'POL'],
  cement: ['LUCK', 'DGKC', 'FCCL', 'BWCL', 'MLCF', 'CHCC'],
  tech: ['SYS', 'TRG', 'AVN', 'PTC', 'AIRLINK', 'NETSOL'],
  power: ['HUBC', 'KEL', 'KAPCO', 'NPL', 'PKGP', 'EPQL'],
  fertilizer: ['FFC', 'FATIMA', 'EFERT', 'AHCL', 'AGL'],
  autos: ['ATLH', 'INDU', 'MTL', 'SAZEW', 'HCAR', 'HINO'],
  textiles: ['ILP', 'KTML', 'NML', 'SAPT', 'GATM', 'NCL'],
  food: ['NESTLE', 'ISIL', 'FCEPL', 'NATF', 'MUREB', 'UNITY'],
  pharma: ['GLAXO', 'ABOT', 'HALEON', 'SEARL', 'FEROZ', 'BFBIO'],
  steel: ['ISL', 'MUGHAL', 'INIL', 'ASL', 'PECO', 'ASTL'],
  fuel: ['PSO', 'APL', 'SNGP', 'WAFI', 'SSGC', 'HTL'],
  sugar: ['TSML', 'JDWS', 'KPUS', 'AABS', 'HABSM', 'MIRKS'],
};

/**
 * Gives each company a lot by size: the biggest gets the lot furthest from the
 * camera, the smallest the nearest. Which lots are at the back depends on the
 * sector's block, so this follows if the sector moves.
 */
function backToFront(sectorId: SectorId, tickers: string[]): string[] {
  const bySize = [...tickers].sort((a, b) => COMPANY_BY_TICKER[b].marketCap - COMPANY_BY_TICKER[a].marketCap);
  const lots = tickers.map((_, plot) => plot).sort((a, b) => lotDepth(sectorId, a) - lotDepth(sectorId, b) || a - b);
  const out: string[] = [];
  lots.forEach((plot, i) => (out[plot] = bySize[i]));
  return out;
}

/** The refineries' default lots are chosen by hand, not by size: null is the empty one. */
const REFINERIES = ['CNERGY', 'ATRL', 'NRL', null, 'PRL'];

export const DEFAULT_ROSTER: Roster = Object.fromEntries(SECTORS.map((s) => [s.id, s.id === 'refinery' ? REFINERIES : backToFront(s.id, PICKS[s.id])])) as Roster;

export const cloneRoster = (r: Roster): Roster => Object.fromEntries(SECTORS.map((s) => [s.id, [...r[s.id]]])) as Roster;

/** Whether a roster is the default city, lot for lot. */
export const isDefaultRoster = (r: Roster): boolean => SECTORS.every((s) => r[s.id].length === DEFAULT_ROSTER[s.id].length && r[s.id].every((t, i) => t === DEFAULT_ROSTER[s.id][i]));

/** The companies a sector can show on its lots: every company in the pool that belongs to it. */
export const candidatesOf = (sectorId: SectorId) => COMPANIES.filter((c) => c.sectorId === sectorId);

/** Where a company stands: its district's lot number, or null when it is not on the map. */
export function plotOf(roster: Roster, ticker: string): number | null {
  const c = COMPANY_BY_TICKER[ticker];
  if (!c) return null;
  const i = roster[c.sectorId].indexOf(ticker);
  return i < 0 ? null : i;
}

/**
 * Put `ticker` on lot `plot` of its sector. If it already stands on another
 * lot, the two companies trade places; otherwise the old occupant leaves the map.
 */
export function swapInto(roster: Roster, sectorId: SectorId, plot: number, ticker: string): Roster {
  if (COMPANY_BY_TICKER[ticker]?.sectorId !== sectorId || plot < 0 || plot >= roster[sectorId].length) return roster;
  const next = cloneRoster(roster);
  const lots = next[sectorId];
  const from = lots.indexOf(ticker);
  if (from === plot) return roster;
  if (from >= 0) lots[from] = lots[plot];
  lots[plot] = ticker;
  return next;
}

/** How many companies a sector has on the map. */
export const countIn = (roster: Roster, sectorId: SectorId) => roster[sectorId].filter(Boolean).length;

/** Drops the empty lots at the end, so two rosters that look the same are the same. */
function trim(lots: (string | null)[]): (string | null)[] {
  let n = lots.length;
  while (n > 0 && !lots[n - 1]) n--;
  return Array.from({ length: n }, (_, i) => lots[i] ?? null);
}

/**
 * Put `ticker` on any of its sector's lots, empty ones too. One already on the
 * map trades places with whatever is there; a new one takes over the lot.
 * Returns the same roster if there is nothing to do.
 */
export function moveTo(roster: Roster, plot: number, ticker: string): Roster {
  const sectorId = COMPANY_BY_TICKER[ticker]?.sectorId;
  if (!sectorId || plot < 0 || plot >= LOTS_PER_DISTRICT) return roster;
  const lots = Array.from({ length: LOTS_PER_DISTRICT }, (_, i) => roster[sectorId][i] ?? null);
  const from = lots.indexOf(ticker);
  if (from === plot) return roster;
  if (from >= 0) lots[from] = lots[plot];
  lots[plot] = ticker;
  return { ...roster, [sectorId]: trim(lots) };
}

/** Take a company off the map and leave its lot empty. A sector keeps at least one. */
export function takeOff(roster: Roster, ticker: string): Roster {
  const sectorId = COMPANY_BY_TICKER[ticker]?.sectorId;
  if (!sectorId || !roster[sectorId].includes(ticker) || countIn(roster, sectorId) <= 1) return roster;
  return { ...roster, [sectorId]: trim(roster[sectorId].map((t) => (t === ticker ? null : t))) };
}

const sameCell = (a: readonly [number, number], b: readonly [number, number]) => a[0] === b[0] && a[1] === b[1];

/** The whole arrangement: each sector's block, where its park is, and who stands on its lots. */
export interface City {
  cells: Cells;
  parks: Parks;
  roster: Roster;
}
export const DEFAULT_CITY: City = { cells: DEFAULT_CELLS, parks: DEFAULT_PARKS, roster: DEFAULT_ROSTER };

/** Move a sector to another block, trading places with the sector already there. Its companies and park keep their place within the block as you see it. */
export function moveSector(city: City, sectorId: SectorId, to: [number, number]): City {
  const from = city.cells[sectorId];
  if (sameCell(from, to) || !BLOCKS.some((b) => sameCell(b, to))) return city;
  const next: City = { cells: { ...city.cells }, parks: { ...city.parks }, roster: { ...city.roster } };
  const settle = (id: SectorId, a: [number, number], b: [number, number]) => {
    const { park, lot } = layoutAfterMove(city.parks[id], a, b);
    const lots: (string | null)[] = Array.from({ length: LOTS_PER_DISTRICT }, () => null);
    city.roster[id].forEach((t, plot) => t && (lots[lot(plot)] = t));
    next.cells[id] = b;
    next.parks[id] = park;
    next.roster[id] = trim(lots);
  };
  const other = SECTORS.find((s) => sameCell(city.cells[s.id], to))?.id;
  settle(sectorId, from, to);
  if (other) settle(other, to, from);
  return next;
}

/** Move a sector's park to where one of its lots is. Whatever is on that lot goes to the park's old place. */
export function movePark(city: City, sectorId: SectorId, plot: number): City {
  if (plot < 0 || plot >= LOTS_PER_DISTRICT) return city;
  const old = city.parks[sectorId];
  // the lot the park stands on has the corner, so its ground is the corner's
  const park = plot === old ? CORNER : plot;
  const lots = Array.from({ length: LOTS_PER_DISTRICT }, (_, i) => city.roster[sectorId][i] ?? null);
  // between two lots, the two numbers trade corners and have to trade companies too
  if (old !== CORNER && park !== CORNER) [lots[old], lots[park]] = [lots[park], lots[old]];
  return { ...city, parks: { ...city.parks, [sectorId]: park }, roster: { ...city.roster, [sectorId]: trim(lots) } };
}

export const isDefaultCity = ({ cells, parks, roster }: City) => isDefaultCells(cells) && SECTORS.every((s) => parks[s.id] === CORNER) && isDefaultRoster(roster);

/** Parks read back from storage: the corner where a saved one is missing or wrong. */
export function sanitizeParks(raw: unknown): Parks {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(SECTORS.map((s) => [s.id, Number.isInteger(saved[s.id]) && (saved[s.id] as number) >= 0 && (saved[s.id] as number) <= CORNER ? saved[s.id] : CORNER])) as Parks;
}

export const isDefaultCells = (cells: Cells) => SECTORS.every((s) => sameCell(cells[s.id], DEFAULT_CELLS[s.id]));

/**
 * Blocks read back from storage: all or nothing, since one bad block can put two
 * sectors in one place. A sector added since they were saved gets its usual
 * block, or a free one if the viewer has moved another sector there.
 */
export function sanitizeCells(raw: unknown): Cells {
  if (!raw || typeof raw !== 'object') return DEFAULT_CELLS;
  const out: Partial<Cells> = {};
  const taken = new Set<string>();
  const added: SectorId[] = [];
  for (const s of SECTORS) {
    const c = (raw as Record<string, unknown>)[s.id];
    if (c === undefined) {
      added.push(s.id);
      continue;
    }
    const block = Array.isArray(c) && c.length === 2 ? BLOCKS.find((b) => b[0] === c[0] && b[1] === c[1]) : undefined;
    if (!block || taken.has(block.join())) return DEFAULT_CELLS;
    taken.add(block.join());
    out[s.id] = block;
  }
  for (const id of added) {
    const block = [DEFAULT_CELLS[id], ...BLOCKS].find((b) => !taken.has(b.join()));
    if (!block) return DEFAULT_CELLS;
    taken.add(block.join());
    out[id] = block;
  }
  return out as Cells;
}

/** A roster read back from storage: the saved lots where they are valid, the defaults elsewhere, never a company twice or in the wrong district. */
export function sanitizeRoster(raw: unknown): Roster {
  const out = cloneRoster(DEFAULT_ROSTER);
  if (!raw || typeof raw !== 'object') return out;
  for (const s of SECTORS) {
    const saved = (raw as Record<string, unknown>)[s.id];
    if (!Array.isArray(saved) || saved.length > LOTS_PER_DISTRICT) continue;
    const placed = saved.filter((t) => t !== null);
    const ok = placed.length > 0 && placed.every((t) => typeof t === 'string' && COMPANY_BY_TICKER[t]?.sectorId === s.id) && new Set(placed).size === placed.length;
    if (ok) out[s.id] = trim(saved as (string | null)[]);
  }
  return out;
}

/** Every company currently on the map, in district then lot order. */
export const placedTickers = (roster: Roster): string[] => SECTORS.flatMap((s) => roster[s.id].filter((t) => t !== null));
