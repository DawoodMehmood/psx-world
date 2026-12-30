import { ExtrudeGeometry, LatheGeometry, PlaneGeometry, Shape, Vector2, type BufferGeometry } from 'three';
import { Box, Cyl, mat } from '../kit';

/*
 * A small airliner, nose along −x, its wheels on y = 0. The body is one shape
 * from nose to tail; everything painted on it lies on its curve.
 */

const WHITE = '#f3f1ea';
const WING = '#dfe3e4';
const PANE = '#2f5a74';
const STEEL = '#b9c2c7';
const STEEL_DARK = '#66727a';
const TYRE = '#2c2c34';

/** How high the body's middle is. */
export const BODY_Y = 0.62;
/** How far back the engines' middles are: under the wings, their mouths just at the front edge. */
export const ENGINE_X = 0.23;
/** The body along its length: how far back, how thick, and how far its middle is off the straight. The nose droops a little; the tail sweeps up, its top staying level. */
const STATIONS: [x: number, r: number, off: number][] = [
  [-1.74, 0.001, -0.075],
  [-1.72, 0.055, -0.073],
  [-1.67, 0.105, -0.067],
  [-1.58, 0.16, -0.055],
  [-1.45, 0.213, -0.036],
  [-1.28, 0.256, -0.016],
  [-1.08, 0.282, -0.004],
  [-0.88, 0.29, 0],
  [0.85, 0.29, 0],
  [1.15, 0.272, 0.016],
  [1.45, 0.225, 0.058],
  [1.72, 0.16, 0.112],
  [1.92, 0.095, 0.16],
  [2.03, 0.045, 0.192],
  [2.05, 0.001, 0.2],
];
function station(x: number): [r: number, off: number] {
  const next = STATIONS.findIndex(([at]) => at >= x);
  const k = next < 0 ? STATIONS.length - 1 : Math.max(1, next);
  const [a, b] = [STATIONS[k - 1], STATIONS[k]];
  const f = (x - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

const BODY = (() => {
  const g = new LatheGeometry(STATIONS.map(([x, r]) => new Vector2(r, x)), 20);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getY(i);
    at.setXYZ(i, x, station(x)[1] - at.getX(i), at.getZ(i));
  }
  g.computeVertexNormals();
  return g;
})();

/** Paint on the body: from one point along it to another, and between two angles down from its top, toward +z. */
function paint(x0: number, x1: number, a0: number, a1: number, along = 1): BufferGeometry {
  const g = new PlaneGeometry(1, 1, along, 4);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = x0 + (at.getX(i) + 0.5) * (x1 - x0);
    const a = a1 - (at.getY(i) + 0.5) * (a1 - a0);
    const [r, off] = station(x);
    at.setXYZ(i, x, off + Math.cos(a) * (r + 0.006), Math.sin(a) * (r + 0.006));
  }
  g.computeVertexNormals();
  return g;
}
type Corner = [x: number, angle: number];
/** One cockpit window laid on the nose by its corners, on the +z side or (−1) mirrored to the other. */
function pane([topFront, topBack, lowFront, lowBack]: [Corner, Corner, Corner, Corner], side: number): BufferGeometry {
  const g = new PlaneGeometry(1, 1, 4, 4);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const u = 0.5 + at.getX(i) * side;
    const v = 0.5 - at.getY(i);
    const mix = (k: 0 | 1) => (topFront[k] * (1 - u) + topBack[k] * u) * (1 - v) + (lowFront[k] * (1 - u) + lowBack[k] * u) * v;
    const [x, a] = [mix(0), mix(1)];
    const [r, off] = station(x);
    at.setXYZ(i, x, off + Math.cos(a) * (r + 0.006), Math.sin(a) * (r + 0.006) * side);
  }
  g.computeVertexNormals();
  return g;
}
/** The cockpit: a low band of windows, level round the nose. Each side has a front pane and two side ones, getting smaller. */
const WINDSCREEN = [1, -1].flatMap((side) => [
  pane([[-1.47, 0.04], [-1.41, 0.55], [-1.6, 0.06], [-1.53, 0.72]], side),
  pane([[-1.395, 0.62], [-1.28, 0.86], [-1.515, 0.8], [-1.36, 1.08]], side),
  pane([[-1.26, 0.9], [-1.17, 1.02], [-1.335, 1.12], [-1.2, 1.21]], side),
]);
const WINDOWS = Array.from({ length: 11 }, (_, i) => -0.98 + i * 0.2).flatMap((x) => [paint(x, x + 0.09, 1.22, 1.54), paint(x, x + 0.09, -1.54, -1.22)]);
const STRIPES = [paint(-1.5, 1.75, 1.78, 2.08, 24), paint(-1.5, 1.75, -2.08, -1.78, 24)];

/** A flat plate with the outline given, `thick` through, its middle at 0. */
function plate(outline: [number, number][], thick: number) {
  const g = new ExtrudeGeometry(new Shape(outline.map(([x, y]) => new Vector2(x, y))), { depth: thick, bevelEnabled: false });
  return g.translate(0, 0, -thick / 2);
}
/** The fin leans back and narrows upward; the white band crosses it. */
const FIN = plate([[1.22, 0.2], [1.9, 0.2], [2.12, 0.93], [1.84, 0.93]], 0.05);
const finAt = (y: number): [number, number] => [1.22 + ((y - 0.2) / 0.73) * 0.62, 1.9 + ((y - 0.2) / 0.73) * 0.22];
const FIN_BAND = plate([[finAt(0.6)[0] - 0.006, 0.6], [finAt(0.6)[1] + 0.006, 0.6], [finAt(0.74)[1] + 0.006, 0.74], [finAt(0.74)[0] - 0.006, 0.74]], 0.06);
/** Swept wings and tailplanes, one a side. */
const flat = (outline: [number, number][], thick: number) => [1, -1].map((s) => plate(outline.map(([x, z]) => [x, z * s]), thick).rotateX(Math.PI / 2));
const WINGS = flat([[-0.24, 0.15], [0.48, 0.15], [0.68, 1.24], [0.44, 1.24]], 0.05);
const TAILPLANES = flat([[1.46, 0.05], [1.88, 0.05], [2.0, 0.62], [1.82, 0.62]], 0.04);

export function Airliner({ accent }: { accent: string }) {
  return (
    <>
      <group position={[0, BODY_Y, 0]}>
        <mesh geometry={BODY} material={mat(WHITE)} castShadow receiveShadow />
        {[...WINDSCREEN, ...WINDOWS].map((g) => (
          <mesh key={g.uuid} geometry={g} material={mat(PANE)} />
        ))}
        {STRIPES.map((g) => (
          <mesh key={g.uuid} geometry={g} material={mat(accent)} receiveShadow />
        ))}
        <mesh geometry={FIN} material={mat(accent)} castShadow receiveShadow />
        <mesh geometry={FIN_BAND} material={mat(WHITE)} />
        {WINGS.map((g) => (
          <mesh key={g.uuid} geometry={g} material={mat(WING)} position={[0, -0.16, 0]} castShadow receiveShadow />
        ))}
        {TAILPLANES.map((g) => (
          <mesh key={g.uuid} geometry={g} material={mat(WING)} position={[0, 0.13, 0]} castShadow receiveShadow />
        ))}
      </group>
      {[-1, 1].map((s) => (
        <group key={s}>
          {/* an engine under each wing, and a wheel by its root */}
          <Cyl r={0.13} h={0.4} at={[ENGINE_X, BODY_Y - 0.33, s * 0.6]} rot={[0, 0, Math.PI / 2]} color={STEEL} center />
          <Cyl r={0.1} h={0.02} at={[ENGINE_X - 0.205, BODY_Y - 0.33, s * 0.6]} rot={[0, 0, Math.PI / 2]} color="#3c454b" center shadow={false} />
          <Box size={[0.26, 0.08, 0.05]} at={[ENGINE_X + 0.04, BODY_Y - 0.24, s * 0.6]} color={WING} shadow={false} />
          <Cyl r={0.09} h={0.09} at={[0.28, 0.14, s * 0.22]} rot={[Math.PI / 2, 0, 0]} color={TYRE} low center shadow={false} />
          <Box size={[0.05, 0.25, 0.05]} at={[0.28, 0.14, s * 0.18]} color={STEEL_DARK} shadow={false} />
        </group>
      ))}
      <Box size={[0.05, 0.25, 0.05]} at={[-1.15, 0.14, 0]} color={STEEL_DARK} shadow={false} />
      <Cyl r={0.08} h={0.1} at={[-1.15, 0.13, 0]} rot={[Math.PI / 2, 0, 0]} color={TYRE} low center shadow={false} />
    </>
  );
}
