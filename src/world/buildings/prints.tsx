import { BufferAttribute, BufferGeometry } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { mat } from '../kit';

/*
 * What the textile mill prints on its cloth. The same prints are on the cloth
 * on the line, on the tower, on the rolls in the racks and on the trucks, so
 * that what comes off the line can be found around the site.
 */
export type Print = 'flowers' | 'diamonds';
/** A finished roll of cloth is as thick on a truck as it is in the racks. */
export const SPOOL_R = 0.2;

/** Triangles lying flat, facing up, in one shade. */
function flat(corners: number[][], shade: [number, number, number]): BufferGeometry {
  const n = corners.length;
  const fill = (v: number[]) => new BufferAttribute(new Float32Array(Array.from({ length: n }, () => v).flat()), 3);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(corners.flat()), 3));
  g.setAttribute('normal', fill([0, 1, 0]));
  g.setAttribute('color', fill(shade));
  return g;
}
const disc = (cx: number, cz: number, y: number, r: number) =>
  Array.from({ length: 7 }, (_, k) => {
    const [a, b] = [(k / 7) * Math.PI * 2, ((k + 1) / 7) * Math.PI * 2];
    return [[cx, y, cz], [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r], [cx + Math.sin(b) * r, y, cz + Math.cos(b) * r]];
  }).flat();

const PETALS = flat([0, 1, 2, 3, 4].flatMap((k) => disc(Math.sin((k / 5) * Math.PI * 2) * 0.6, Math.cos((k / 5) * Math.PI * 2) * 0.6, 0, 0.42)), [1, 1, 1]);
const HEART = flat(disc(0, 0, 0.1, 0.32), [0.8, 0.6, 0.36]);
/** A flower: five round petals to be tinted, and a darker heart. */
export const FLOWER = mergeBufferGeometries([PETALS, HEART])!;
/** A diamond, longer along z. */
export const DIAMOND = flat([[0, 0, 1.35], [1, 0, 0], [0, 0, -1.35], [0, 0, 1.35], [0, 0, -1.35], [-1, 0, 0]], [1, 1, 1]);

/** Round the roll from its top, in turn along its length. */
const FLOWERS_ROUND = [-0.55, 0.45, -0.1, 0.7, -0.7, 0.2];
const DIAMONDS_ROUND = [0, 0.75, 0, -0.75];

/** The print on a roll of cloth lying along z, on the upper half that can be seen. Put it inside a `Static`. */
export function RollPrint({ kind, r, length, on, accent, shift = 0 }: { kind: Print; r: number; length: number; on: string; accent: string; shift?: number }) {
  const ink = on === '#f3e9d2' ? accent : '#fff3cf';
  const size = r * (kind === 'flowers' ? 0.42 : 0.3);
  const n = Math.max(3, Math.round(length / (size * (kind === 'flowers' ? 2 : 2.4))));
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const round = kind === 'flowers' ? FLOWERS_ROUND[(i + shift) % 6] : DIAMONDS_ROUND[(i + shift) % 4];
        const z = ((i + 0.5) / n - 0.5) * (length - size);
        return (
          <group key={i} rotation={[0, 0, -round]}>
            <group position={[0, r + 0.006, z]} scale={[size, 0.06, size]}>
              {kind === 'flowers' ? (
                <>
                  <mesh geometry={PETALS} material={mat(ink)} receiveShadow />
                  <mesh geometry={HEART} material={mat('#e0a030')} receiveShadow />
                </>
              ) : (
                <mesh geometry={DIAMOND} material={mat(ink)} receiveShadow />
              )}
            </group>
          </group>
        );
      })}
    </>
  );
}
