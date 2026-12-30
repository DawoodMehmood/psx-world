import { useMemo } from 'react';
import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Shape, Vector2 } from 'three';
import { useDraft } from '../editDraft';
import { Bend, GEO, mat, type Vec3 } from '../kit';

/*
 * The shark in Cnergyico's sea, nose along +x: a great white, with the outline
 * measured from a scale drawing of one and made about a third plumper. Its parts can be changed in the
 * shape editor (`?assets=shark`): the body by how tall and wide it is at four
 * places, and each fin on its own. The eyes, gills and mouth stay on the skin.
 */

type Size = [tall: number, wide: number];
interface Build {
  /** Nose to the root of the tail fin. */
  length: number;
  head: Size;
  chest: Size;
  waist: Size;
  tail: Size;
}

/** Half the body's height and width, and how far its middle is off the axis, a share of the way from the nose to the tail. The snout is a point, the chest the thickest part. */
const profile = ({ head, chest, waist, tail }: Build): [along: number, tall: number, wide: number, mid: number][] => {
  const at = (along: number, [tall, wide]: Size, t: number, sag: number): [number, number, number, number] => [along, (tall / 2) * t, (wide / 2) * t, -sag * chest[0]];
  return [[0, 0.001, 0.001, 0], at(0.012, head, 0.2, 0), at(0.045, head, 0.56, 0.02), at(0.1, head, 1, 0.055), at(0.22, chest, 0.83, 0.08), at(0.33, chest, 0.96, 0.09), at(0.43, chest, 1, 0.09), at(0.63, waist, 1, 0.08), at(0.82, tail, 1, 0), at(0.95, tail, 0.45, 0), [1, 0.001, 0.001, 0]];
};
const noseX = (b: Build) => b.length / 2 + 0.01;

/** Part of the body, between two angles round it: the back or the belly. */
function skin(b: Build, from: number, turn: number) {
  const lines = profile(b);
  const g = new LatheGeometry(lines.map(([along]) => new Vector2(1, -along)), 12, from, turn);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [along, tall, wide, mid] = lines[i % lines.length];
    at.setXYZ(i, noseX(b) - along * b.length, mid + at.getX(i) * tall, at.getZ(i) * wide);
  }
  g.computeVertexNormals();
  return g;
}

/** The point on its left side, a share of the way back and a share of the way up (−1 to 1). */
function onSkin(b: Build, along: number, up: number): Vec3 {
  const lines = profile(b);
  const i = Math.max(1, lines.findIndex((l) => l[0] >= along));
  const [a, z] = [lines[i - 1], lines[i]];
  const f = (along - a[0]) / (z[0] - a[0]);
  const [tall, wide, mid] = [1, 2, 3].map((k) => a[k] + (z[k] - a[k]) * f);
  return [noseX(b) - along * b.length, mid + tall * up, wide * Math.sqrt(1 - up * up)];
}

/** Half the mouth's width, as an angle round the body from the middle of the belly. */
const CHEEK = 1.2;
/** Teeth in the upper row and the lower one, broad and pointed like a saw's, and how far across the mouth each row reaches. */
const ROWS = [
  { teeth: 11, long: 0.5 },
  { teeth: 10, long: 0.38 },
] as const;

/** An open mouth under the snout: a crescent on the skin, its corners swept back, and a row of pointed teeth along each lip. */
function bite(b: Build) {
  // `across` runs from one corner (−1) to the other (1), `open` from the upper lip (0) to the lower (1)
  const at = (across: number, open: number, out: number) => {
    const bow = across * across;
    const along = 0.07 + 0.115 * bow + open * 0.085 * (1 - bow);
    const [x, bottom] = onSkin(b, along, -1);
    const [, middle, wide] = onSkin(b, along, 0);
    const a = across * CHEEK;
    return [x + out * 0.5, middle - (middle - bottom + out) * Math.cos(a), (wide + out) * Math.sin(a)];
  };
  const build = (faces: number[][][]) => {
    const g = new BufferGeometry();
    // seen from both sides, so it does not matter which way round a face is
    g.setAttribute('position', new Float32BufferAttribute(faces.flatMap((f) => [...f, ...[...f].reverse()]).flat(), 3));
    g.computeVertexNormals();
    return g;
  };
  const gape: number[][][] = [];
  const [N, M] = [16, 4];
  for (let i = 0; i < N; i++)
    for (let k = 0; k < M; k++) {
      const [p, q, u, v] = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([n, m]) => at((n / N) * 2 - 1, m / M, 0.003));
      gape.push([p, q, u], [p, u, v]);
    }
  const points = ROWS.flatMap(({ teeth, long }, row) =>
    Array.from({ length: teeth }, (_, i) => {
      const [l, r] = [i, i + 1].map((n) => ((n / teeth) * 2 - 1) * 0.86);
      return [at(l, row, 0.004), at(r, row, 0.004), at((l + r) / 2, row ? 1 - long : long, 0.009)];
    }),
  );
  return { mouth: build(gape), teeth: build(points) };
}

export function SharkBody(props: Build & { eye: number; color: string; belly: string; __src?: string }) {
  const { length, head, chest, waist, tail, eye, color, belly, __src } = useDraft(props);
  const key = [length, ...head, ...chest, ...waist, ...tail].join();
  const { b, back, under, mouth, teeth } = useMemo(() => {
    const b: Build = { length, head, chest, waist, tail };
    return { b, back: skin(b, -0.25, Math.PI + 0.5), under: skin(b, Math.PI + 0.25, Math.PI - 0.5), ...bite(b) };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ex, ey, ez] = onSkin(b, 0.095, 0.3);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <mesh geometry={back} material={mat(color)} castShadow />
      <mesh geometry={under} material={mat(belly)} castShadow />
      <mesh geometry={mouth} material={mat('#a3303c', 0.3)} />
      <mesh geometry={teeth} material={mat('#ffffff', 0.2)} />
      {/* plain meshes, not kit shapes, so a click on them in the editor picks the body they sit on */}
      {[1, -1].map((side) => (
        <group key={side}>
          <mesh geometry={GEO.ball} material={mat('#1d2429')} position={[ex, ey, side * ez * 0.92]} scale={eye} />
          {[0.215, 0.237, 0.259, 0.281, 0.303].map((along) => (
            <Bend key={along} path={[0.36, 0.05, -0.26].map((up): Vec3 => { const [x, y, z] = onSkin(b, along, up); return [x, y, side * z]; })} r={0.0028} sides={5} color="#2b3138" />
          ))}
        </group>
      ))}
    </group>
  );
}

/** A thin fin, drawn from the side with its root at the origin: its front edge curves back to the tip, its back edge is hollow. */
function fin(draw: (s: Shape) => void, thick: number, x: number, y: number) {
  const outline = new Shape();
  draw(outline);
  return new ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false, curveSegments: 6 }).translate(-x, -y, -thick / 2);
}
const FINS = {
  /** Its back edge stands almost upright. */
  back: fin((o) => o.moveTo(0.06, -0.02).quadraticCurveTo(0.025, 0.08, -0.034, 0.115).quadraticCurveTo(-0.02, 0.045, -0.055, -0.02).closePath(), 0.016, 0, 0),
  /** A crescent, the upper half a little longer. */
  tail: fin(
    (o) => o.moveTo(0.03, 0.016).quadraticCurveTo(-0.045, 0.04, -0.15, 0.14).quadraticCurveTo(-0.092, 0.05, -0.085, 0).quadraticCurveTo(-0.083, -0.05, -0.108, -0.115).quadraticCurveTo(-0.035, -0.05, 0.03, -0.016).closePath(),
    0.014,
    0,
    0,
  ),
  side: fin((o) => o.moveTo(0.045, -0.02).quadraticCurveTo(0.015, 0.1, -0.085, 0.18).quadraticCurveTo(-0.045, 0.07, -0.045, -0.02).closePath(), 0.014, 0, 0),
};

/** One fin, or for the side fins the pair: `at` and `rot` are the left one's and the right one mirrors it. `size` stretches it along and out from the body. */
export function SharkFin(props: { kind: keyof typeof FINS; at: Vec3; rot: Vec3; size: [long: number, tall: number]; color: string; __src?: string }) {
  const { kind, at, rot, size, color, __src } = useDraft(props);
  return (kind === 'side' ? [1, -1] : [1]).map((side) => (
    <mesh
      key={side}
      geometry={FINS[kind]}
      material={mat(color)}
      position={[at[0], at[1], at[2] * side]}
      rotation={[rot[0] * side, rot[1] * side, rot[2]]}
      scale={[size[0], size[1], 1]}
      castShadow
      userData={__src ? { src: __src } : undefined}
    />
  ));
}

/** The fin on its back, which is also all that shows of it while it swims. */
export function SharkBackFin() {
  return <SharkFin kind="back" at={[0.02, 0.075, 0]} rot={[0, 0, 0]} size={[0.8, 0.75]} color="#647884" />;
}

export function Shark() {
  return (
    <>
      <SharkBody length={0.6} head={[0.12, 0.13]} chest={[0.2, 0.19]} waist={[0.15, 0.13]} tail={[0.07, 0.05]} eye={0.01} color="#647884" belly="#f2f0e8" />
      <SharkBackFin />
      <SharkFin kind="tail" at={[-0.28, 0, 0]} rot={[0, 0, 0]} size={[0.75, 0.72]} color="#647884" />
      <SharkFin kind="side" at={[0.08, -0.06, 0.07]} rot={[1.92, 0, 0]} size={[0.8, 0.75]} color="#647884" />
      {/* the small fins towards the tail */}
      <SharkFin kind="side" at={[-0.13, -0.05, 0.03]} rot={[2.4, 0, 0]} size={[0.4, 0.25]} color="#647884" />
      <SharkFin kind="back" at={[-0.2, 0.025, 0]} rot={[0, 0, 0]} size={[0.28, 0.2]} color="#647884" />
    </>
  );
}
