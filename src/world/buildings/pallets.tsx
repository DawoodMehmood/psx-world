import { HEALTH } from '../../engine/types';
import { Box } from '../kit';
import { Static } from '../Static';
import { Pack, type PackKind } from './packs';
import type { ArchetypeProps } from './types';

/* Four pallets of finished cartons in a row beside the trucks, on food and pharmaceutical sites. */

const WOOD = '#a37444';

interface PalletSite {
  at: readonly [number, number];
  w: number;
  d: number;
}

export function PalletBase({ site }: { site: PalletSite }) {
  const { at, w, d } = site;
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#c8bda8" shadow={false} />
        {PALLETS.map((x) => (
          <Box key={x} size={[0.98, 0.08, 1.0]} at={[(x * w) / 4.8, 0.05, 0]} color={WOOD} shadow={false} />
        ))}
      </Static>
    </group>
  );
}

const PALLETS = [-1.8, -0.6, 0.6, 1.8];
/** Cartons on a pallet, three by three on the ground and fewer on top: [across, layer, deep]. */
const PILE: [number, number, number][] = [
  ...[-1, 0, 1].flatMap((i) => [-1, 0, 1].map((k): [number, number, number] => [i, 0, k])),
  [-1, 1, -1],
  [0, 1, -1],
  [1, 1, -1],
  [-1, 1, 0],
];

/** Finished cartons, and one pallet of open crates that shows the packs. A struggling company can't sell them, so they lie under sheets. */
export function Pallets({ site, index, kind, carton, accent, seed, health }: Pick<ArchetypeProps, 'accent' | 'seed' | 'health'> & { site: PalletSite; index: number; kind: PackKind; carton: PackKind }) {
  const { at, w } = site;
  const unsold = HEALTH.indexOf(health) <= 0;
  const shown = (seed + index) % 3;
  return (
    <>
      <PalletBase site={site} />
      <group position={[at[0], 0.13, at[1]]}>
        <Static>
          {PALLETS.map((x, p) => (
            <group key={x} position={[(x * w) / 4.8, 0, 0]}>
              {unsold ? (
                <>
                  <Box size={[0.94, 0.27, 0.96]} color="#b5b0a2" rounded={0.06} />
                  <Box size={[0.86, 0.22, 0.36]} at={[0, 0.25, -0.28]} color="#bdb8aa" rounded={0.06} />
                </>
              ) : p === shown ? (
                [-0.25, 0.25].flatMap((z) => [
                  <Box key={`c${z}`} size={[0.94, 0.12, 0.46]} at={[0, 0, z]} color={accent} />,
                  ...[-0.3, 0, 0.3].flatMap((px) => [-0.1, 0.1].map((dz) => <Pack key={`${px}${z}${dz}`} kind={kind} accent={accent} at={[px, 0.09, z + dz]} />)),
                ])
              ) : (
                PILE.filter(([, layer], i) => !layer || (i + p + seed) % 4 !== 0).map(([i, layer, k]) => <Pack key={`${i}${layer}${k}`} kind={carton} accent={accent} at={[i * 0.31, layer * 0.245, k * 0.31]} rotY={(i + k) % 2 ? Math.PI / 2 : 0} />)
              )}
            </group>
          ))}
        </Static>
      </group>
    </>
  );
}
