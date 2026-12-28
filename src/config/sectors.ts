export type SectorId = 'banks' | 'oil' | 'cement' | 'tech' | 'power';

export interface SectorDefinition {
  id: SectorId;
  name: string;
  /** Which way the district runs from its origin: sign of x and z. Camera looks from +x,+z, so (-1,-1) is the back of the screen. */
  quadrant: [1 | -1, 1 | -1];
  /** Where the district is laid out from. The first four run from the Exchange; later ones stand on their own land past the end of an avenue (layout.ts). */
  origin?: [number, number];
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
  { id: 'banks', name: 'Commercial Banks', quadrant: [-1, -1], ground: '#9fd16a', pad: '#e9e2d0', color: '#3b82c4', capRange: { low: 20, high: 1200 } },
  { id: 'tech', name: 'Tech & Communication', quadrant: [1, -1], ground: '#8fcf86', pad: '#dfe7e4', color: '#7c5cd6', capRange: { low: 5, high: 250 } },
  { id: 'oil', name: 'Oil & Gas', quadrant: [-1, 1], ground: '#d8bf86', pad: '#cfae74', color: '#d9822b', capRange: { low: 30, high: 1500 } },
  { id: 'cement', name: 'Cement', quadrant: [1, 1], ground: '#cdc3ad', pad: '#bdb39f', color: '#7d7468', capRange: { low: 15, high: 650 } },
  // centred on the end of the back avenue: x −24 … 24, z −69 … −117
  { id: 'power', name: 'Power', quadrant: [1, -1], origin: [-34, -59], ground: '#b3cb8d', pad: '#aeb6b5', color: '#1f8f9c', capRange: { low: 1, high: 300 } },
];

export const SECTOR_BY_ID = Object.fromEntries(SECTORS.map((s) => [s.id, s])) as Record<SectorId, SectorDefinition>;

/** Smallest and largest cap across every listed company, in Rs billions. A simulation seed like the sector ranges. */
export const MARKET_CAP_RANGE: CapRange = { low: 1, high: 1500 };
