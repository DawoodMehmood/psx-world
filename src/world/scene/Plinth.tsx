import type { ReactNode } from 'react';
import type { SectorId } from '../../config/sectors';
import { Cyl } from '../kit';
import { Static } from '../Static';
import { PLINTH } from './parkPlan';

/** The stone each landmark stands on, whether a band of the sector's color runs round its upper step, and how much bigger the landmark is drawn than its own numbers, set side by side so that all of them fill the paving about equally. */
const PARKS: Record<SectorId, { edge: string; top: string; band?: boolean; size?: number }> = {
  banks: { edge: '#cfc8b8', top: '#e6e0d2' },
  tech: { edge: '#c9bda4', top: '#eee5d2', size: 1.16 },
  oil: { edge: '#b8a888', top: '#dccfb2' },
  cement: { edge: '#b0aba1', top: '#d6d1c6', size: 1.15 },
  power: { edge: '#b9b4a8', top: '#dcd7ca', size: 1.18 },
  fertilizer: { edge: '#c4bca6', top: '#d8d0bb' },
  autos: { edge: '#c3c7cb', top: '#dfe2e4' },
  textiles: { edge: '#c9bda9', top: '#e6dccb' },
  food: { edge: '#8f8578', top: '#a59a8b' },
  pharma: { edge: '#b9c4bd', top: '#dfe6e1', size: 1.08 },
  steel: { edge: '#b4b9b4', top: '#dcdfdb', size: 1.12 },
  fuel: { edge: '#c2bcb0', top: '#e2ded4', band: true, size: 1.15 },
  sugar: { edge: '#b9a47e', top: '#cdb892' },
  refinery: { edge: '#b9a47e', top: '#cdb892', size: 0.93 },
};

/** The round paving in the middle of every park, the same two steps everywhere, with the sector's landmark on it. The landmark is drawn standing at `PLINTH.top`. */
export function Plinth({ id, color, children }: { id: SectorId; color: string; children: ReactNode }) {
  const { edge, top, band, size = 1 } = PARKS[id];
  const step = PLINTH.top / 2;
  // on trial in one park; the others follow once the user has approved it
  const round = id === 'banks';
  return (
    <>
      <Static>
        <Cyl round={round} r={PLINTH.r} h={step} color={edge} />
        <Cyl round={round} r={PLINTH.floor} h={step} at={[0, step, 0]} color={top} />
        {band && <Cyl round={round} r={PLINTH.floor + 0.04} h={0.1} at={[0, step, 0]} color={color} shadow={false} />}
      </Static>
      <group position={[0, PLINTH.top * (1 - size), 0]} scale={size}>
        {children}
      </group>
    </>
  );
}
