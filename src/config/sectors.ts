export type SectorId = 'banks' | 'oil' | 'cement' | 'tech' | 'power' | 'fertilizer' | 'autos' | 'textiles' | 'food' | 'pharma' | 'steel' | 'fuel' | 'sugar' | 'refinery';

export interface SectorDefinition {
  id: SectorId;
  name: string;
  /**
   * The district's block in the city grid, [column, row], with the Exchange at
   * [0, 0]. Columns run to the screen's lower right, rows to its lower left, so
   * [-1, -1] is at the back. Free blocks and what follows from this: layout.ts.
   */
  cell: [number, number];
  /** The district's ground: `GRASS`, unless another color means something. */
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

/** The city's grass, which every district stands on unless its ground says something about the sector: sand for oil fields, quarry stone for cement. */
export const GRASS = '#86c556';

export const SECTORS: SectorDefinition[] = [
  { id: 'banks', name: 'Commercial Banks', cell: [-1, 0], ground: GRASS, pad: '#e9e2d0', color: '#3b82c4', capRange: { low: 20, high: 1200 } },
  { id: 'tech', name: 'Tech & Communication', cell: [0, -1], ground: GRASS, pad: '#dfe7e4', color: '#7c5cd6', capRange: { low: 5, high: 250 } },
  { id: 'oil', name: 'Oil & Gas Exploration', cell: [0, 1], ground: '#d8bf86', pad: '#cfae74', color: '#d9822b', capRange: { low: 30, high: 1500 } },
  { id: 'cement', name: 'Cement', cell: [1, 0], ground: '#cdc3ad', pad: '#bdb39f', color: '#7d7468', capRange: { low: 15, high: 650 } },
  { id: 'power', name: 'Power', cell: [1, -1], ground: GRASS, pad: '#aeb6b5', color: '#1f8f9c', capRange: { low: 1, high: 300 } },
  { id: 'fertilizer', name: 'Fertilizer', cell: [-1, 1], ground: GRASS, pad: '#cdc9b2', color: '#5b962c', capRange: { low: 5, high: 950 } },
  { id: 'autos', name: 'Automobiles', cell: [1, 1], ground: GRASS, pad: '#c3c7cb', color: '#cf4436', capRange: { low: 4, high: 220 } },
  { id: 'textiles', name: 'Textiles', cell: [-1, -1], ground: GRASS, pad: '#d6ccbc', color: '#b04a8c', capRange: { low: 2, high: 140 } },
  { id: 'food', name: 'Food', cell: [2, 0], ground: GRASS, pad: '#ddd5c3', color: '#b07c10', capRange: { low: 2, high: 330 } },
  { id: 'pharma', name: 'Pharmaceuticals', cell: [0, 2], ground: GRASS, pad: '#dde6e4', color: '#12a07a', capRange: { low: 2, high: 110 } },
  { id: 'steel', name: 'Steel & Engineering', cell: [0, -2], ground: GRASS, pad: '#b7babf', color: '#52667f', capRange: { low: 0.5, high: 36 } },
  { id: 'fuel', name: 'Oil & Gas Marketing', cell: [-2, 0], ground: GRASS, pad: '#bdbbb4', color: '#8f5a34', capRange: { low: 0.5, high: 161 } },
  { id: 'sugar', name: 'Sugar', cell: [2, 1], ground: GRASS, pad: '#ddd8c8', color: '#e0567f', capRange: { low: 0.6, high: 58 } },
  { id: 'refinery', name: 'Refineries', cell: [-1, 2], ground: GRASS, pad: '#c6c8c4', color: '#3f4f9a', capRange: { low: 25, high: 90 } },
];

export const SECTOR_BY_ID = Object.fromEntries(SECTORS.map((s) => [s.id, s])) as Record<SectorId, SectorDefinition>;

/** Smallest and largest cap across every listed company, in Rs billions. A simulation seed like the sector ranges. */
export const MARKET_CAP_RANGE: CapRange = { low: 1, high: 1500 };
