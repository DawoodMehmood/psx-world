import { useMemo } from 'react';
import { ExtrudeGeometry, LatheGeometry, Shape, Vector2 } from 'three';
import { useDraft } from '../editDraft';
import { Bend, GEO, mat, type Vec3 } from '../kit';

/*
 * The shark in Cnergyico's sea, nose along +x. Its parts can be changed in the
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

/** Half the body's height and width, a share of the way from the nose to the tail. */
const profile = ({ head, chest, waist, tail }: Build): [along: number, tall: number, wide: number][] => {
  const at = (along: number, [tall, wide]: Size, t = 1, w = t): [number, number, number] => [along, (tall / 2) * t, (wide / 2) * w];
  return [[0, 0.001, 0.001], at(0.017, head, 0.47, 0.53), at(0.1, head), at(0.25, chest, 0.95, 0.98), at(0.43, chest), at(0.63, waist), at(0.82, tail), at(0.97, tail, 0.48, 0.38), [1, 0.001, 0.001]];
};
const noseX = (b: Build) => b.length / 2 + 0.01;

/** Part of the body, between two angles round it: the back or the belly. */
function skin(b: Build, from: number, turn: number) {
  const lines = profile(b);
  const g = new LatheGeometry(lines.map(([along]) => new Vector2(1, -along)), 10, from, turn);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [along, tall, wide] = lines[i % lines.length];
    at.setXYZ(i, noseX(b) - along * b.length, at.getX(i) * tall, at.getZ(i) * wide);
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
  const [tall, wide] = [a[1] + (z[1] - a[1]) * f, a[2] + (z[2] - a[2]) * f];
  return [noseX(b) - along * b.length, tall * up, wide * Math.sqrt(1 - up * up)];
}

export function SharkBody(props: Build & { eye: number; color: string; belly: string; __src?: string }) {
  const { length, head, chest, waist, tail, eye, color, belly, __src } = useDraft(props);
  const key = [length, ...head, ...chest, ...waist, ...tail].join();
  const { b, back, under } = useMemo(() => {
    const b: Build = { length, head, chest, waist, tail };
    return { b, back: skin(b, -0.25, Math.PI + 0.5), under: skin(b, Math.PI + 0.25, Math.PI - 0.5) };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ex, ey, ez] = onSkin(b, 0.125, 0.36);
  // one line round the snout, from one cheek to the other
  const cheek = [0.19, 0.12, 0.06, 0.02].map((along) => onSkin(b, along, -0.4 + along));
  const mouth: Vec3[] = [...cheek, [noseX(b) + 0.002, cheek[3][1], 0], ...cheek.map(([x, y, z]): Vec3 => [x, y, -z]).reverse()];
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <mesh geometry={back} material={mat(color)} castShadow />
      <mesh geometry={under} material={mat(belly)} castShadow />
      <Bend path={mouth} r={0.006} color="#7c3038" />
      {/* plain meshes, not kit shapes, so a click on them in the editor picks the body they sit on */}
      {[1, -1].map((side) => (
        <group key={side}>
          <mesh geometry={GEO.ball} material={mat('#1d2429')} position={[ex, ey, side * ez]} scale={eye} />
          {[0.217, 0.258, 0.3].map((along) => {
            const [x, y, z] = onSkin(b, along, -0.2);
            return <mesh key={along} geometry={GEO.box} material={mat('#2b3138')} position={[x, y + chest[0] * 0.09, side * z]} scale={[0.007, chest[0] * 0.28, 0.014]} />;
          })}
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
  back: fin((o) => o.moveTo(0.09, 0.055).quadraticCurveTo(0.02, 0.15, -0.06, 0.2).quadraticCurveTo(-0.045, 0.11, -0.07, 0.045).closePath(), 0.018, 0.01, 0.05),
  tail: fin(
    (o) => o.moveTo(-0.2, 0.026).quadraticCurveTo(-0.3, 0.05, -0.4, 0.19).quadraticCurveTo(-0.36, 0.06, -0.325, 0).quadraticCurveTo(-0.34, -0.05, -0.355, -0.1).quadraticCurveTo(-0.28, -0.04, -0.2, -0.026).closePath(),
    0.016,
    -0.2,
    0,
  ),
  side: fin((o) => o.moveTo(0.14, 0).quadraticCurveTo(0.08, 0.13, -0.04, 0.21).quadraticCurveTo(-0.01, 0.08, 0.02, 0).closePath(), 0.014, 0.08, 0),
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
  return <SharkFin kind="back" at={[0.01, 0.08, 0]} rot={[0, 0, 0]} size={[1, 1]} color="#6f8794" />;
}

export function Shark() {
  return (
    <>
      <SharkBody length={0.6} head={[0.136, 0.152]} chest={[0.216, 0.216]} waist={[0.156, 0.148]} tail={[0.084, 0.068]} eye={0.013} color="#6f8794" belly="#f2f0e8" />
      <SharkBackFin />
      <SharkFin kind="tail" at={[-0.2, 0, 0]} rot={[0, 0, 0]} size={[1, 1]} color="#6f8794" />
      <SharkFin kind="side" at={[0.1, -0.045, 0.07]} rot={[1.92, 0, 0]} size={[1, 1]} color="#6f8794" />
    </>
  );
}
