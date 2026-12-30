import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { Box } from '../kit';
import { Static } from '../Static';

/*
 * What the bronze animals of the Exchange are made of: parts drawn as tubes
 * through rings, [x, y, z, half-width, half-height], and a stone plinth.
 */
export type Ring = [x: number, y: number, z: number, wide: number, tall: number];

export const BRONZE = '#94602f';
export const WORN = '#a56e37';
export const POLISHED = '#c08d4b';
export const DARK = '#33200f';

/** A flat-shaded tube through the rings, closed at both ends. One that bends from upright to level needs its own `across`, square to the bend, or it twists and pinches there. */
export function tube(rings: Ring[], sides = 8, across?: Vector3): BufferGeometry {
  const at = rings.map((r) => new Vector3(r[0], r[1], r[2]));
  const loops = rings.map(([, , , wide, tall], i) => {
    const along = at[Math.min(i + 1, at.length - 1)].clone().sub(at[Math.max(i - 1, 0)]).normalize();
    // an upright part has no "up" of its own, so it takes the way the bull faces
    const up = across ?? (Math.abs(along.y) > 0.8 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0));
    const side = new Vector3().crossVectors(along, up).normalize();
    const top = new Vector3().crossVectors(side, along).normalize();
    return Array.from({ length: sides }, (_, k) => {
      const a = ((k + 0.5) / sides) * Math.PI * 2;
      return at[i].clone().addScaledVector(side, Math.cos(a) * wide).addScaledVector(top, Math.sin(a) * tall);
    });
  });
  const out: number[] = [];
  const tri = (...ps: Vector3[]) => ps.forEach((p) => out.push(p.x, p.y, p.z));
  for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides;
    for (let i = 0; i + 1 < loops.length; i++) {
      tri(loops[i][k], loops[i + 1][n], loops[i][n]);
      tri(loops[i][k], loops[i + 1][k], loops[i + 1][n]);
    }
    const last = loops.length - 1;
    tri(at[0], loops[0][k], loops[0][n]);
    tri(at[last], loops[last][n], loops[last][k]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

/** Size of a statue on its plinth, and the plinth's height. */
export const STATUE_SCALE = 1.35;
export const PLINTH = 0.95;

export function Plinth() {
  return (
    <Static>
      <Box size={[6.6, 0.2, 4.4]} color="#bfb59d" />
      <Box size={[6, PLINTH - 0.35, 3.8]} at={[0, 0.2, 0]} color="#8d8676" />
      <Box size={[6.3, 0.15, 4.1]} at={[0, PLINTH - 0.15, 0]} color="#d9cfb8" />
    </Static>
  );
}
