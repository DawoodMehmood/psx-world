import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Object3D, Vector2, type InstancedMesh } from 'three';
import { wobble } from '../calm';
import { mat } from '../kit';
import { useMotion } from '../motion';
import { Many } from '../movers';

/** A number between 0 and 1 that is always the same for the same `n`. */
const some = (n: number) => Math.abs((Math.sin(n * 127.1) * 43758.5453) % 1);

/** The ridges, and the furrows between them. */
const BARK = ['#7d5434', '#8a5f3c', '#74492c'];
const FURROW = '#684327';
const WOOD = ['#dcb07a', '#d5a870'];
const CHAR = ['#2a211d', '#3a2c25'];

interface LogShape {
  /** Along x from here to there. */
  from: number;
  to: number;
  r: number;
  seed: number;
  /** Split down the middle, its flat pale face up. */
  split?: boolean;
  /** Burnt black up to about here. */
  burnt: number;
}

/**
 * A piece of firewood along x, as one shape per color. Its bark is ridged and wanders, it is
 * thicker in some places than others and a little crooked, and its far end is cut across, with rings.
 */
function firewood({ from, to, r, seed, split = false, burnt }: LogShape) {
  const parts = new Map<string, number[]>();
  type P = [number, number, number];
  const quad = (color: string, a: P, b: P, c: P, d: P) => {
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color)!.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  const steps = 16;
  const barks = split ? 18 : 33;
  const faces = split ? 6 : 0;
  const around = barks + faces;
  /** A place on the outside: how far along, and which corner of the cross-section. */
  const at = (i: number, j: number, smooth = false): P => {
    const t = i / steps;
    const k = j % around;
    const x = from + (to - from) * t;
    const thick = r * (0.86 + 0.14 * t) * (1 + 0.05 * Math.sin(t * 7 + seed));
    const [bendY, bendZ] = [0.05 * r * Math.sin(t * 5 + seed), 0.3 * r * Math.sin(t * 2.6 + seed * 2)];
    const spin = 0.12 * Math.sin(t * 6 + seed * 3);
    if (k <= barks && !(faces === 0 && k === barks)) {
      const a = split ? Math.PI / 2 + (k / barks) * Math.PI : (k / barks) * Math.PI * 2 + spin;
      // two corners out for each ridge and one in for the furrow beside it
      const furrow = smooth || (split && (k === 0 || k === barks)) ? 0 : k % 3 === 2 ? 0.14 * (0.7 + 0.6 * some(k * 3.1 + i + seed)) : 0.03 * some(k + i * 2.3);
      const out = thick * (1 + 0.05 * Math.sin(a * 3 + seed) + 0.03 * Math.sin(a * 2 + t * 4) - furrow);
      return [x, Math.cos(a) * out + bendY, Math.sin(a) * out + bendZ];
    }
    // the split face, from one edge of the bark to the other, torn along the grain
    const f = (k - barks) / faces;
    return [x, thick * 0.12 * (some(k * 5.3 + seed) - 0.3) + bendY, thick * (2 * f - 1) + bendZ];
  };
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < around; j++) {
      const x = from + ((to - from) * (i + 0.5)) / steps;
      const black = x + (some(j * 7 + seed * 31) - 0.5) * 0.4 < burnt;
      // each ridge keeps its color for a long way, with a break here and there
      const ridge = Math.floor(j / 3);
      const stretch = Math.floor((i + some(ridge + seed) * 6) / 6);
      const color = black ? CHAR[j % 2] : j >= barks ? WOOD[j % 2] : j % 3 ? FURROW : BARK[Math.floor(some(ridge * 3.7 + stretch + seed) * BARK.length)];
      quad(color, at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
    }
  // the cut end: bark round the outside, then rings in the wood
  const rings: [number, string][] = [[1, FURROW], [0.84, WOOD[0]], [0.66, '#b98650'], [0.6, WOOD[0]], [0.38, '#b98650'], [0.32, WOOD[0]], [0.12, '#a87442'], [0, '']];
  const middle = at(steps, 0).map((_, axis) => (axis === 0 ? to : axis === 1 ? 0.05 * r * Math.sin(5 + seed) : 0.3 * r * Math.sin(2.6 + seed * 2))) as P;
  const inward = (j: number, share: number): P => {
    const p = at(steps, j, share < 1);
    return [to + (share < 1 ? 0.012 : 0), middle[1] + (p[1] - middle[1]) * share, middle[2] + (p[2] - middle[2]) * share];
  };
  for (let k = 0; k < rings.length - 1; k++)
    for (let j = 0; j < around; j++) quad(k === 0 && j >= barks ? WOOD[1] : rings[k][1], inward(j, rings[k][0]), inward(j + 1, rings[k][0]), inward(j + 1, rings[k + 1][0]), inward(j, rings[k + 1][0]));
  return [...parts].map(([color, pos]) => {
    const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    return { color, geo };
  });
}

/**
 * Four pieces pushed in under the pot from the front and the sides: the direction, the wood, and how far it is rolled over.
 * No two lie opposite each other, or they would look like one long log, and none hides behind the front lamp.
 */
const LOGS = [
  { a: 2.2, roll: 0, wood: { from: 0.45, to: 2.2, r: 0.24, seed: 1, burnt: 1.35 } },
  { a: 1.34, roll: -0.45, wood: { from: 0.45, to: 2.1, r: 0.29, seed: 2.3, split: true, burnt: 1.3 } },
  { a: 0.34, roll: 0, wood: { from: 0.45, to: 2.3, r: 0.26, seed: 4.1, burnt: 1.35 } },
  { a: -0.5, roll: 0.5, wood: { from: 0.45, to: 2.15, r: 0.28, seed: 5.2, split: true, burnt: 1.3 } },
].map((log) => ({ ...log, parts: firewood(log.wood) }));

/** The firewood, to go in a `Static`. `ground` is the height it lies on. */
export function Firewood({ ground }: { ground: number }) {
  return (
    <>
      {LOGS.map(({ a, roll, wood, parts }) => (
        <group key={a} position={[0, ground + wood.r * 0.97, 0]} rotation={[0, -a, 0]}>
          <group rotation={[roll, 0, 0]}>
            {parts.map(({ color, geo }) => (
              <mesh key={color} geometry={geo} material={mat(color)} castShadow receiveShadow />
            ))}
          </group>
        </group>
      ))}
    </>
  );
}

/** A tongue of flame, one unit tall from its foot: round low down, drawn to a point. */
const FLAME = new LatheGeometry([[0, 0], [0.7, 0.06], [1, 0.24], [0.82, 0.46], [0.42, 0.74], [0, 1]].map(([x, y]) => new Vector2(x, y)), 8);
const TONGUES = 22;
const at = new Object3D();
at.rotation.order = 'YXZ';

/** Flames licking up round the underside of the pot: orange, with a yellow heart in each. Higher when the district is busy. */
export function PotFlames({ ground }: { ground: number }) {
  const motion = useMotion();
  const flames = useRef<InstancedMesh>(null);
  const hearts = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    const heat = 0.75 + motion.intensity * 0.4;
    [flames.current, hearts.current].forEach((m, heart) => {
      if (!m) return;
      for (let i = 0; i < TONGUES; i++) {
        const a = ((i + some(i) * 0.5) / TONGUES) * Math.PI * 2;
        const out = 1.14 + (i % 2) * 0.17 + heart * 0.09;
        const lick = wobble(Math.sin(t * (6 + (i % 3)) + i * 2.1)) * 0.16 + wobble(Math.sin(t * 11 + i * 1.3)) * 0.07;
        at.position.set(Math.cos(a) * out, ground + 0.02, Math.sin(a) * out);
        // leaning out, the way the pot turns them
        at.rotation.set(0.32 + wobble(Math.sin(t * 5 + i)) * 0.06, Math.PI / 2 - a, wobble(Math.sin(t * 4 + i * 1.7)) * 0.16);
        const wide = (0.12 + some(i + 9) * 0.05) * (heart ? 0.6 : 1);
        at.scale.set(wide, (0.6 + some(i + 4) * 0.5 + lick) * heat * (heart ? 0.55 : 1), wide * 0.8);
        at.updateMatrix();
        m.setMatrixAt(i, at.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      <Many ref={flames} args={[FLAME, mat('#f8560f', 0.6), TONGUES]} frustumCulled={false} />
      <Many ref={hearts} args={[FLAME, mat('#ffd23f', 0.8), TONGUES]} frustumCulled={false} />
    </>
  );
}
