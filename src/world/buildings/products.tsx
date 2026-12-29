import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, Color, Euler, Matrix4, MeshStandardMaterial, Object3D, Quaternion, Vector3, type BufferGeometry, type InstancedMesh } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import type { Makes } from '../../config/companies';
import { Box, Cyl, GEO, mat, type Vec3 } from '../kit';
import { Many } from '../movers';

/*
 * What an automobile plant builds: cars, motorbikes, tractors or trucks. Each
 * is one list of shapes, nose along +x and about 0.95 long, drawn two ways:
 * `Product` as ordinary shapes for the parked ones (they merge into the site's
 * other fixed parts), and `Fleet` as instances for the ones that move.
 */

/** A box standing on `at`, or a wheel (a cylinder across z) with its middle at `at`. No color: it takes the paint. */
type Part = { at: Vec3; color?: string; rot?: number } & ({ box: Vec3 } | { wheel: [r: number, w: number] });

export type ProductKind = Makes | 'bikeRidden';

const TYRE = '#2c2c34';
const GLASS = '#bfe0ee';
const STEEL = '#aab2b8';

const BIKE: Part[] = [
  { wheel: [0.17, 0.08], at: [0.3, 0.17, 0], color: TYRE },
  { wheel: [0.17, 0.08], at: [-0.3, 0.17, 0], color: TYRE },
  { box: [0.26, 0.17, 0.13], at: [0, 0.14, 0], color: STEEL },
  { box: [0.3, 0.15, 0.17], at: [0.1, 0.33, 0] },
  { box: [0.36, 0.08, 0.14], at: [-0.2, 0.38, 0], color: '#3a3a42' },
  { box: [0.06, 0.4, 0.06], at: [0.27, 0.2, 0], color: STEEL, rot: 0.3 },
  { box: [0.05, 0.05, 0.38], at: [0.2, 0.56, 0], color: '#3a3a42' },
];

const PARTS: Record<ProductKind, Part[]> = {
  cars: [
    { box: [0.95, 0.2, 0.44], at: [0, 0.09, 0] },
    { box: [0.52, 0.16, 0.38], at: [-0.06, 0.29, 0], color: GLASS },
    { box: [0.44, 0.05, 0.38], at: [-0.07, 0.45, 0] },
    { wheel: [0.11, 0.48], at: [0.28, 0.11, 0], color: TYRE },
    { wheel: [0.11, 0.48], at: [-0.28, 0.11, 0], color: TYRE },
    { box: [0.03, 0.06, 0.36], at: [0.475, 0.17, 0], color: '#fff6cf' },
  ],
  bikes: BIKE,
  bikeRidden: [
    ...BIKE,
    { box: [0.18, 0.34, 0.22], at: [-0.1, 0.46, 0], color: '#3c4a66', rot: -0.35 },
    { box: [0.17, 0.17, 0.17], at: [0.03, 0.8, 0], color: '#f4f4f2' },
  ],
  tractors: [
    { box: [0.5, 0.22, 0.24], at: [0.18, 0.24, 0] },
    { box: [0.3, 0.12, 0.3], at: [-0.2, 0.26, 0], color: '#4c4f56' },
    { box: [0.28, 0.26, 0.32], at: [-0.2, 0.38, 0], color: GLASS },
    { box: [0.36, 0.05, 0.4], at: [-0.2, 0.64, 0] },
    { box: [0.05, 0.24, 0.05], at: [0.24, 0.46, 0.05], color: '#4c4f56' },
    { wheel: [0.24, 0.5], at: [-0.23, 0.24, 0], color: TYRE },
    { wheel: [0.11, 0.52], at: [-0.23, 0.24, 0], color: '#f0c94a' },
    { wheel: [0.14, 0.42], at: [0.33, 0.14, 0], color: TYRE },
  ],
  trucks: [
    { box: [0.95, 0.09, 0.36], at: [0, 0.13, 0], color: '#4c4f56' },
    { box: [0.27, 0.36, 0.42], at: [0.33, 0.16, 0] },
    { box: [0.03, 0.14, 0.36], at: [0.47, 0.34, 0], color: GLASS },
    { box: [0.6, 0.4, 0.44], at: [-0.15, 0.22, 0], color: '#eceff0' },
    { box: [0.61, 0.07, 0.45], at: [-0.15, 0.36, 0] },
    { wheel: [0.12, 0.46], at: [0.3, 0.12, 0], color: TYRE },
    { wheel: [0.12, 0.46], at: [-0.28, 0.12, 0], color: TYRE },
  ],
};

/** The paint shop's colors: the company's own first. */
export const paints = (accent: string) => [accent, '#f4f4f2', '#c3cad0', '#e9b93a', accent, '#4a5564', '#7fb6d6'];

/** One finished vehicle, for parked ones. Put it inside a `Static`. */
export function Product({ kind, color, at = [0, 0, 0], yaw = 0, size = 1 }: { kind: ProductKind; color: string; at?: Vec3; yaw?: number; size?: number }) {
  return (
    <group position={at} rotation={[0, yaw, 0]} scale={size}>
      {PARTS[kind].map((p, i) =>
        'box' in p ? (
          <Box key={i} size={p.box} at={p.at} rot={[0, 0, p.rot ?? 0]} color={p.color ?? color} />
        ) : (
          <Cyl key={i} r={p.wheel[0]} h={p.wheel[1]} at={p.at} rot={[Math.PI / 2, 0, 0]} color={p.color ?? color} low center shadow={false} />
        ),
      )}
    </group>
  );
}

const DETAIL = new MeshStandardMaterial({ roughness: 0.85, metalness: 0, flatShading: true, vertexColors: true });
const merged = new Map<ProductKind, { paint: BufferGeometry; detail: BufferGeometry }>();

/** A product as two geometries: what takes the paint, and the rest with its colors baked in. */
function geometryOf(kind: ProductKind) {
  let g = merged.get(kind);
  if (g) return g;
  const build = (painted: boolean) =>
    mergeBufferGeometries(
      PARTS[kind]
        .filter((p) => (p.color === undefined) === painted)
        .map((p) => {
          const box = 'box' in p;
          const geo = (box ? GEO.box : GEO.cylLow).toNonIndexed();
          geo.deleteAttribute('uv');
          const size = box ? new Vector3(...p.box) : new Vector3(p.wheel[0], p.wheel[1], p.wheel[0]);
          const turn = new Quaternion().setFromEuler(box ? new Euler(0, 0, p.rot ?? 0) : new Euler(Math.PI / 2, 0, 0));
          geo.applyMatrix4(new Matrix4().compose(new Vector3(p.at[0], p.at[1] + (box ? p.box[1] / 2 : 0), p.at[2]), turn, size));
          if (p.color !== undefined) {
            const c = new Color(p.color);
            const n = geo.attributes.position.count;
            geo.setAttribute('color', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
          }
          return geo;
        }),
    )!;
  g = { paint: build(true), detail: build(false) };
  merged.set(kind, g);
  return g;
}

const dummy = new Object3D();
const tint = new Color();

/**
 * Up to `max` vehicles on the move. Each frame `place` puts vehicle `i` by
 * setting the object it is given, and returns its color, or null to leave it out.
 */
export function Fleet({ kind, max, place, cast = true }: { kind: ProductKind; max: number; place: (o: Object3D, i: number, now: number) => string | null; cast?: boolean }) {
  const paint = useRef<InstancedMesh>(null);
  const detail = useRef<InstancedMesh>(null);
  const geo = useMemo(() => geometryOf(kind), [kind]);
  const last = useRef<string[]>([]);
  useLayoutEffect(() => {
    last.current = [];
    for (let i = 0; i < max; i++) paint.current?.setColorAt(i, tint.set('#ffffff'));
  }, [max, kind]);
  useFrame(({ clock }) => {
    const [a, b] = [paint.current, detail.current];
    if (!a || !b) return;
    let n = 0;
    for (let i = 0; i < max; i++) {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      const color = place(dummy, i, clock.elapsedTime);
      if (color === null) continue;
      dummy.updateMatrix();
      a.setMatrixAt(n, dummy.matrix);
      b.setMatrixAt(n, dummy.matrix);
      if (last.current[n] !== color) {
        last.current[n] = color;
        a.setColorAt(n, tint.set(color));
        if (a.instanceColor) a.instanceColor.needsUpdate = true;
      }
      n++;
    }
    a.count = b.count = n;
    a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Many key={`p${kind}${max}`} ref={paint} args={[geo.paint, mat('#ffffff'), max]} frustumCulled={false} castShadow={cast} />
      <Many key={`d${kind}${max}`} ref={detail} args={[geo.detail, DETAIL, max]} frustumCulled={false} />
    </>
  );
}
