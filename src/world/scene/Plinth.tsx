import type { ReactNode } from 'react';
import type { SectorId } from '../../config/sectors';
import { Cyl } from '../kit';
import { Static } from '../Static';
import { PLINTH, STONE } from './parkPlan';

/** How much bigger each landmark is drawn than its own numbers, set side by side so that all of them fill the paving about equally. */
const SIZES: Record<SectorId, number> = {
  banks: 1,
  tech: 1.16,
  oil: 1,
  cement: 1.15,
  power: 1.18,
  fertilizer: 1,
  autos: 1,
  textiles: 1,
  food: 1,
  pharma: 1.08,
  steel: 1.12,
  fuel: 1.15,
  sugar: 1,
  refinery: 0.93,
};

/** The round paving in the middle of every park, the same two steps everywhere, with the sector's landmark on it. The landmark is drawn standing at `PLINTH.top`. */
export function Plinth({ id, children }: { id: SectorId; children: ReactNode }) {
  const size = SIZES[id];
  const step = PLINTH.top / 2;
  return (
    <>
      <Static>
        <Cyl round r={PLINTH.r} h={step} color={STONE.edge} />
        <Cyl round r={PLINTH.floor} h={step} at={[0, step, 0]} color={STONE.top} />
      </Static>
      <group position={[0, PLINTH.top * (1 - size), 0]} scale={size}>
        {children}
      </group>
    </>
  );
}
