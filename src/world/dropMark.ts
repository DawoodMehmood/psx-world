import { PlaneGeometry } from 'three';

/**
 * A painted drop, in one piece: a round foot running up to a point. Its foot is at y = 0 and it faces +z.
 * With a radius it is laid round a drum of that size, centered on the drum's axis; without one it is flat.
 */
export function dropMark(foot: number, tall: number, round?: number) {
  const lean = foot / (tall - foot);
  // where the straight sides leave the round foot
  const side = foot + foot * lean;
  const g = new PlaneGeometry(1, 1, 8, 20);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const y = (at.getY(i) + 0.5) * tall;
    const half = y < side ? Math.sqrt(Math.max(0, foot ** 2 - (y - foot) ** 2)) : (foot * Math.sqrt(1 - lean ** 2) * (tall - y)) / (tall - side);
    const x = at.getX(i) * 2 * half;
    if (round) at.setXYZ(i, Math.sin(x / round) * round, y, Math.cos(x / round) * round);
    else at.setXYZ(i, x, y, 0);
  }
  g.computeVertexNormals();
  return g;
}
