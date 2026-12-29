import { BufferAttribute, BufferGeometry, Color, MeshStandardMaterial } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import type { Packs } from '../../config/companies';
import { GEO, mat, type Vec3 } from '../kit';

/*
 * What a food plant fills, and the cartons it goes into. The same packs ride
 * the lift, the spiral and the belt, stand in the open crates and are pictured
 * on the trucks, so one can be followed round the site. No real brands.
 */

/** One shape of a pack: `at` is the middle of its base. */
type Part = [shape: 'box' | 'cylLow' | 'prism', size: Vec3, at: Vec3, color: string];

const CREAM = '#fff6df';
export const KRAFT = '#d6aa70';

/** What is in the pots. */
export const COOKING: Record<Packs, string> = { milk: '#fdfbf3', snacks: '#c98a45', jars: '#d8432f', drinks: '#eda128', oil: '#f4cf3d' };

const PARTS: Record<Packs | 'carton', (accent: string) => Part[]> = {
  milk: (a) => [
    ['box', [0.18, 0.2, 0.18], [0, 0, 0], '#fbfaf5'],
    ['box', [0.186, 0.08, 0.186], [0, 0.05, 0], a],
    ['prism', [0.18, 0.1, 0.18], [0, 0.2, 0], a],
    ['box', [0.03, 0.05, 0.18], [0, 0.28, 0], '#fbfaf5'],
  ],
  snacks: (a) => [
    ['box', [0.2, 0.25, 0.09], [0, 0.02, 0], a],
    ['box', [0.22, 0.03, 0.05], [0, 0, 0], CREAM],
    ['box', [0.22, 0.03, 0.05], [0, 0.26, 0], CREAM],
    ['box', [0.13, 0.12, 0.1], [0, 0.08, 0], '#f6c93a'],
  ],
  jars: (a) => [
    ['cylLow', [0.1, 0.19, 0.1], [0, 0, 0], '#c93a28'],
    ['cylLow', [0.106, 0.09, 0.106], [0, 0.05, 0], CREAM],
    ['cylLow', [0.1, 0.06, 0.1], [0, 0.2, 0], a],
  ],
  drinks: (a) => [
    ['cylLow', [0.08, 0.2, 0.08], [0, 0, 0], '#2f8a57'],
    ['cylLow', [0.086, 0.09, 0.086], [0, 0.06, 0], a],
    ['cylLow', [0.035, 0.1, 0.035], [0, 0.2, 0], '#2f8a57'],
    ['cylLow', [0.042, 0.03, 0.042], [0, 0.29, 0], '#f6c93a'],
  ],
  oil: (a) => [
    ['box', [0.18, 0.25, 0.13], [0, 0, 0], '#f6cf45'],
    ['box', [0.186, 0.11, 0.136], [0, 0.07, 0], a],
    ['cylLow', [0.03, 0.05, 0.03], [0.05, 0.25, 0], '#7a5a2a'],
  ],
  carton: (a) => [
    ['box', [0.28, 0.24, 0.28], [0, 0, 0], KRAFT],
    ['box', [0.07, 0.245, 0.285], [0, 0, 0], a],
    ['box', [0.285, 0.1, 0.12], [0, 0.06, 0], CREAM],
  ],
};

/** Where a part's unit shape goes, and how big. */
function placed([shape, [w, h, d], [x, y, z]]: Part): { position: Vec3; scale: Vec3 } {
  // a roof's unit shape is a triangle round its middle (see Roof in kit.tsx)
  if (shape === 'prism') return { position: [x, y + h / 3, z], scale: [w / 1.732, h / 1.5, d] };
  return { position: [x, y + h / 2, z], scale: [w, h, d] };
}

/** A pack or carton standing on `at`. Put it inside a `Static`. */
export function Pack({ kind, accent, at = [0, 0, 0], rotY = 0, size = 1 }: { kind: Packs | 'carton'; accent: string; at?: Vec3; rotY?: number; size?: number }) {
  return (
    <group position={at} rotation={[0, rotY, 0]} scale={size}>
      {PARTS[kind](accent).map((p, i) => (
        <mesh key={i} geometry={GEO[p[0]]} material={mat(p[3])} {...placed(p)} castShadow={kind === 'carton' && i === 0} receiveShadow />
      ))}
    </group>
  );
}

/** For the instanced ones on the belts: the colors are in the shape. */
export const PACK_PAINT = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });

/** A pack or carton as one shape. Dispose of it when done. */
export function packShape(kind: Packs | 'carton', accent: string): BufferGeometry {
  const c = new Color();
  const parts = PARTS[kind](accent).map((p) => {
    const { position, scale } = placed(p);
    const g = GEO[p[0]].toNonIndexed();
    g.deleteAttribute('uv');
    g.scale(...scale).translate(...position);
    c.set(p[3]);
    g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat()), 3));
    return g;
  });
  const shape = mergeBufferGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return shape;
}
