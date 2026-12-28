export type SectorId = 'banks' | 'oil' | 'cement' | 'tech' | 'power';

export interface SectorDefinition {
  id: SectorId;
  name: string;
  /**
   * The district's block in the city grid, [column, row]. The first four blocks,
   * [-1 or 0, -1 or 0], meet at the Exchange; the grid grows outward from them
   * and a new block must touch one in use. Columns run to the screen's lower
   * right, rows to its lower left, so [-1, -1] is at the back. Free blocks and
   * what follows from this: layout.ts.
   */
  cell: [number, number];
  /** Ground tint for the district. */
  ground: string;
  /** Plot pad color. */
  pad: string;
  /** UI color for chips and labels. */
  color: string;
  /**
   * Smallest and largest market cap in the whole listed sector, in Rs billions
   * (DESIGN.md §2). Simulation seeds, not real data: live data replaces them
   * with the full PSX sector list.
   */
  capRange: CapRange;
}

export interface CapRange {
  low: number;
  high: number;
}

export const SECTORS: SectorDefinition[] = [
  { id: 'banks', name: 'Commercial Banks', cell: [-1, -1], ground: '#9fd16a', pad: '#e9e2d0', color: '#3b82c4', capRange: { low: 20, high: 1200 } },
  { id: 'tech', name: 'Tech & Communication', cell: [0, -1], ground: '#8fcf86', pad: '#dfe7e4', color: '#7c5cd6', capRange: { low: 5, high: 250 } },
  { id: 'oil', name: 'Oil & Gas', cell: [-1, 0], ground: '#d8bf86', pad: '#cfae74', color: '#d9822b', capRange: { low: 30, high: 1500 } },
  { id: 'cement', name: 'Cement', cell: [0, 0], ground: '#cdc3ad', pad: '#bdb39f', color: '#7d7468', capRange: { low: 15, high: 650 } },
  { id: 'power', name: 'Power', cell: [0, -2], ground: '#b3cb8d', pad: '#aeb6b5', color: '#1f8f9c', capRange: { low: 1, high: 300 } },
];

export const SECTOR_BY_ID = Object.fromEntries(SECTORS.map((s) => [s.id, s])) as Record<SectorId, SectorDefinition>;

/** Smallest and largest cap across every listed company, in Rs billions. A simulation seed like the sector ranges. */
export const MARKET_CAP_RANGE: CapRange = { low: 1, high: 1500 };
