import type { ReactNode } from 'react';
import { avenues, districtRect, districtStreets, mainRoads, center, LAND, overlaps, type Rect } from '../../config/layout';
import { SECTORS } from '../../config/sectors';
import { Box } from '../kit';
import { Static, StaticScope } from '../Static';

const size = (r: Rect): [number, number] => [r.maxX - r.minX, r.maxZ - r.minZ];

function Slab({ rect, y, h, color }: { rect: Rect; y: number; h: number; color: string }) {
  const [w, d] = size(rect);
  const [x, z] = center(rect);
  return <Box size={[w, h, d]} at={[x, y, z]} color={color} shadow={false} />;
}

/** Floating island base, district ground and roads with lane dashes. */
export function Ground() {
  const roads = [...mainRoads(), ...SECTORS.flatMap((s) => districtStreets(s.id))];
  return (
    <StaticScope>
    <Static>
      {/* island: grass top over a chunky dirt block */}
      {LAND.map((r, i) => {
        const [w, d] = size(r);
        const [x, z] = center(r);
        return (
          <group key={i} position={[x, 0, z]}>
            <Box size={[w + 1, 3, d + 1]} at={[0, -3.2, 0]} color="#a0703f" shadow={false} />
            <Box size={[w + 1.3, 0.5, d + 1.3]} at={[0, -0.95, 0]} color="#7a5230" shadow={false} />
            <Box size={[w + 1, 0.4, d + 1]} at={[0, -0.4, 0]} color="#86c556" shadow={false} />
          </group>
        );
      })}

      {SECTORS.map((s) => (
        <Slab key={s.id} rect={districtRect(s.id)} y={0} h={0.02} color={s.ground} />
      ))}

      {roads.map((r, i) => (
        <Slab key={i} rect={r} y={0.01} h={0.05} color="#8e8b88" />
      ))}
      <LaneDashes />
    </Static>
    </StaticScope>
  );
}

/** Cream dashes down the middle of the avenues, left out where another road crosses. */
function LaneDashes() {
  const roads = mainRoads();
  const dashes: ReactNode[] = [];
  avenues().forEach((avenue, a) => {
    const alongX = avenue.maxX - avenue.minX > avenue.maxZ - avenue.minZ;
    const [from, to] = alongX ? [avenue.minX, avenue.maxX] : [avenue.minZ, avenue.maxZ];
    const [cx, cz] = center(avenue);
    // one tile long, every other tile counted from the Exchange, so they run on evenly from one block to the next
    for (let d = Math.ceil(from); d < to; d++) {
      const mid = d + 0.5;
      if (Math.floor(Math.abs(mid)) % 2) continue;
      const [x, z] = alongX ? [mid, cz] : [cx, mid];
      const spot: Rect = { minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5 };
      if (roads.some((r) => overlaps(r, spot) && !(alongX ? r.minZ === avenue.minZ : r.minX === avenue.minX))) continue;
      dashes.push(<Box key={`${a}-${d}`} size={alongX ? [1, 0.02, 0.15] : [0.15, 0.02, 1]} at={[x, 0.06, z]} color="#f3ead2" shadow={false} />);
    }
  });
  return <>{dashes}</>;
}
