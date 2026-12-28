import { create } from 'zustand';
import { COMPANY_BY_TICKER } from '../config/companies';
import { DEFAULT_CELLS, setCells, type Cells } from '../config/layout';
import { cloneRoster, DEFAULT_ROSTER, isDefaultCells, isDefaultRoster, plotOf, sanitizeCells, sanitizeRoster, swapInto, type Roster } from '../config/roster';

/*
 * The viewer's own city: which block each sector has and which company stands
 * on each lot. It lives in this browser only.
 */

const ROSTER_KEY = 'psx-world-roster';
const CELLS_KEY = 'psx-world-blocks';

function read(key: string): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown, isDefault: boolean) {
  try {
    if (isDefault) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage can be blocked or full: the change still works for this visit */
  }
}

interface RosterState {
  roster: Roster;
  cells: Cells;
  /** Put `ticker` on lot `plot` of its sector (trading places if it already has one). */
  place: (sectorId: string, plot: number, ticker: string) => void;
  /** Take over a whole city from the map editor. */
  apply: (cells: Cells, roster: Roster) => void;
  reset: () => void;
}

const savedCells = sanitizeCells(read(CELLS_KEY));
setCells(savedCells);

export const useRosterStore = create<RosterState>((set, get) => ({
  roster: sanitizeRoster(read(ROSTER_KEY)),
  cells: savedCells,
  place: (sectorId, plot, ticker) => {
    const sector = COMPANY_BY_TICKER[ticker]?.sectorId;
    if (!sector || sector !== sectorId) return;
    const { cells, roster, apply } = get();
    const next = swapInto(roster, sector, plot, ticker);
    if (next !== roster) apply(cells, next);
  },
  apply: (cells, roster) => {
    // a roster only fits the blocks it was made for, so both are saved together
    const isDefault = isDefaultCells(cells) && isDefaultRoster(roster);
    write(CELLS_KEY, cells, isDefault);
    write(ROSTER_KEY, roster, isDefault);
    setCells(cells);
    set({ cells, roster });
  },
  reset: () => get().apply(DEFAULT_CELLS, cloneRoster(DEFAULT_ROSTER)),
}));

/** The lot a company stands on right now, or null when it is not on the map. */
export const usePlot = (ticker: string): number | null => useRosterStore((s) => plotOf(s.roster, ticker));

/** Changes when a sector moves to another block: a `key` for whatever has to be drawn again then. */
export const useCityKey = (): string => useRosterStore((s) => Object.values(s.cells).join('|'));
