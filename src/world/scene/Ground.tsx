import type { ReactNode } from 'react';
import { alongX, avenues, CARRIAGEWAY_AT, centerLines, districtRect, districtStreets, center, edgeLines, LAND, overlaps, type Rect } from '../../config/layout';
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
  const roads = [...avenues(), ...SECTORS.flatMap((s) => districtStreets(s.id))];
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
      <AvenueLines />
    </Static>
    </StaticScope>
  );
}

const YELLOW = '#f5b82e';
const WHITE = '#f7f3e8';

/** Paint on the avenues, as on a real undivided double road: a double yellow line down the middle, broken white between lanes, solid white at the sides. */
function AvenueLines() {
  return (
    <>
      {centerLines().map((r, i) => {
        const w = 0.1;
        const pair: Rect[] = alongX(r) ? [{ ...r, maxZ: r.minZ + w }, { ...r, minZ: r.maxZ - w }] : [{ ...r, maxX: r.minX + w }, { ...r, minX: r.maxX - w }];
        return pair.map((line, j) => <Slab key={`${i}-${j}`} rect={line} y={0.06} h={0.02} color={YELLOW} />);
      })}
      {edgeLines().map((r, i) => (
        <Slab key={`e${i}`} rect={r} y={0.06} h={0.02} color={WHITE} />
      ))}
      <LaneDashes />
    </>
  );
}

/** White dashes between the two lanes of each carriageway, left out where two avenues cross. */
function LaneDashes() {
  const roads = avenues();
  const dashes: ReactNode[] = [];
  roads.forEach((avenue, a) => {
    const flat = alongX(avenue);
    const [from, to] = flat ? [avenue.minX, avenue.maxX] : [avenue.minZ, avenue.maxZ];
    const [cx, cz] = center(avenue);
    // one tile long, every other tile counted from the Exchange, so they run on evenly from one block to the next
    for (let d = Math.ceil(from); d < to; d++) {
      const mid = d + 0.5;
      if (Math.floor(Math.abs(mid)) % 2) continue;
      const [mx, mz] = flat ? [mid, cz] : [cx, mid];
      const spot: Rect = { minX: mx - 0.5, maxX: mx + 0.5, minZ: mz - 0.5, maxZ: mz + 0.5 };
      if (roads.some((r) => overlaps(r, spot) && alongX(r) !== flat)) continue;
      for (const side of [-CARRIAGEWAY_AT, CARRIAGEWAY_AT]) {
        const [x, z] = flat ? [mid, cz + side] : [cx + side, mid];
        dashes.push(<Box key={`${a}-${d}-${side}`} size={flat ? [1, 0.02, 0.1] : [0.1, 0.02, 1]} at={[x, 0.06, z]} color={WHITE} shadow={false} />);
      }
    }
  });
  return <>{dashes}</>;
}
