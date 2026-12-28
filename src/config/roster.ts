import { COMPANIES, COMPANY_BY_TICKER } from './companies';
import { lotDepth } from './layout';
import { SECTORS, type SectorId } from './sectors';

/*
 * Which company stands on which lot (DESIGN.md: lots are separate from
 * companies). A district has room for LOTS_PER_DISTRICT lots, nearest the
 * Exchange first; the roster fills up to MAX_ROSTER of them, fewer in a
 * sector with fewer companies. The default ones are hand-picked for variety of
 * size, not the biggest N, and stand with the biggest at the back so nobody is
 * hidden (SPEC §3). A viewer can swap any lot for another company of the same
 * sector (store/useRosterStore.ts).
 */

export const MAX_ROSTER = 6;
export const LOTS_PER_DISTRICT = 8;

export type Roster = Record<SectorId, string[]>;

/** The companies on the map by default. Their order here doesn't matter. */
const PICKS: Roster = {
  banks: ['MEBL', 'HBL', 'UBL', 'MCB', 'BAFL', 'BOP'],
  oil: ['OGDC', 'PPL', 'MARI', 'POL'],
  cement: ['LUCK', 'DGKC', 'FCCL', 'BWCL', 'MLCF', 'CHCC'],
  tech: ['SYS', 'TRG', 'AVN', 'PTC', 'AIRLINK', 'NETSOL'],
  power: ['HUBC', 'KEL', 'KAPCO', 'NPL', 'PKGP', 'EPQL'],
  fertilizer: ['FFC', 'FATIMA', 'EFERT', 'AHCL', 'AGL'],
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

export const DEFAULT_ROSTER: Roster = Object.fromEntries(SECTORS.map((s) => [s.id, backToFront(s.id, PICKS[s.id])])) as Roster;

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

/** A roster read back from storage: the saved lots where they are valid, the defaults elsewhere, never a company twice or in the wrong district. */
export function sanitizeRoster(raw: unknown): Roster {
  const out = cloneRoster(DEFAULT_ROSTER);
  if (!raw || typeof raw !== 'object') return out;
  for (const s of SECTORS) {
    const saved = (raw as Record<string, unknown>)[s.id];
    const size = DEFAULT_ROSTER[s.id].length;
    if (!Array.isArray(saved) || saved.length !== size) continue;
    const ok = saved.every((t) => typeof t === 'string' && COMPANY_BY_TICKER[t]?.sectorId === s.id) && new Set(saved).size === size;
    if (ok) out[s.id] = [...saved] as string[];
  }
  return out;
}

/** Every company currently on the map, in district then lot order. */
export const placedTickers = (roster: Roster): string[] => SECTORS.flatMap((s) => roster[s.id]);
