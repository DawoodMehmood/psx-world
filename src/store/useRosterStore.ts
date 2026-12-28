import { create } from 'zustand';
import { COMPANY_BY_TICKER } from '../config/companies';
import { setLayout } from '../config/layout';
import { DEFAULT_CITY, isDefaultCity, plotOf, sanitizeCells, sanitizeParks, sanitizeRoster, swapInto, type City } from '../config/roster';

/*
 * The viewer's own city: which block each sector has, where its park is and
 * which company stands on each lot. It lives in this browser only.
 */

const ROSTER_KEY = 'psx-world-roster';
const CELLS_KEY = 'psx-world-blocks';
const PARKS_KEY = 'psx-world-parks';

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

interface RosterState extends City {
  /** Put `ticker` on lot `plot` of its sector (trading places if it already has one). */
  place: (sectorId: string, plot: number, ticker: string) => void;
  /** Take over a whole city from the map editor. */
  apply: (city: City) => void;
  reset: () => void;
}

const saved: City = { cells: sanitizeCells(read(CELLS_KEY)), parks: sanitizeParks(read(PARKS_KEY)), roster: sanitizeRoster(read(ROSTER_KEY)) };
setLayout(saved.cells, saved.parks);

export const useRosterStore = create<RosterState>((set, get) => ({
  ...saved,
  place: (sectorId, plot, ticker) => {
    const sector = COMPANY_BY_TICKER[ticker]?.sectorId;
    if (!sector || sector !== sectorId) return;
    const { cells, parks, roster, apply } = get();
    const next = swapInto(roster, sector, plot, ticker);
    if (next !== roster) apply({ cells, parks, roster: next });
  },
  apply: ({ cells, parks, roster }) => {
    // a roster only fits the blocks and parks it was made for, so they are saved together
    const isDefault = isDefaultCity({ cells, parks, roster });
    write(CELLS_KEY, cells, isDefault);
    write(PARKS_KEY, parks, isDefault);
    write(ROSTER_KEY, roster, isDefault);
    setLayout(cells, parks);
    set({ cells, parks, roster });
  },
  reset: () => get().apply(DEFAULT_CITY),
}));

/** The lot a company stands on right now, or null when it is not on the map. */
export const usePlot = (ticker: string): number | null => useRosterStore((s) => plotOf(s.roster, ticker));

/** Changes when a sector moves to another block or its park to another lot: a `key` for whatever has to be drawn again then. */
export const useCityKey = (): string => useRosterStore((s) => [...Object.values(s.cells), ...Object.values(s.parks)].join('|'));
