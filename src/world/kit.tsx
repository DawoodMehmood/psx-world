import * as THREE from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { RoundedBox } from '@react-three/drei';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Static } from './Static';
import { useDraft, useDraftsVersion } from './editDraft';
import { collectParts, partsSignature, type InstancePart } from './instances';
import { Many } from './movers';

/**
 * Low-poly building kit. Every shape shares a unit geometry and a cached
 * flat-color material, so a city of hundreds of parts stays cheap.
 * Positions are given with y at the shape's *base*, which makes stacking easy.
 */

export type Vec3 = [number, number, number];

const materials = new Map<string, THREE.MeshStandardMaterial>();

export function mat(color: string, glow = 0): THREE.MeshStandardMaterial {
  const key = `${color}|${glow}`;
  let m = materials.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.85,
      metalness: 0,
      flatShading: true,
      emissive: glow > 0 ? new THREE.Color(color) : new THREE.Color(0),
      emissiveIntensity: glow,
    });
    // never changed after this, so a merge may bake the glow in (Static.tsx)
    m.userData.fixedGlow = glow;
    materials.set(key, m);
  }
  return m;
}

/** Neutral base for instanced meshes that take their color per instance. */
const WHITE = mat('#ffffff');

/** Half a capsule lying along x: open end at the origin, a straight wall, then a round end; 1 in radius, 2.2 long. */
function capsuleHalf(side: 1 | -1) {
  const wall = new THREE.CylinderGeometry(1, 1, 1.2, 10, 1, true).translate(0, 0.6, 0);
  const end = new THREE.SphereGeometry(1, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.2, 0);
  const half = mergeBufferGeometries([wall, end])!.rotateZ((-side * Math.PI) / 2);
  wall.dispose();
  end.dispose();
  return half;
}

export const GEO = {
  capsuleRight: capsuleHalf(1),
  capsuleLeft: capsuleHalf(-1),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 18),
  cylLow: new THREE.CylinderGeometry(1, 1, 1, 8),
  /** For wide, low things such as paving, where the 18 sides of `cyl` show as corners. */
  cylRound: new THREE.CylinderGeometry(1, 1, 1, 96),
  cone: new THREE.CylinderGeometry(0, 1, 1, 18),
  blob: new THREE.IcosahedronGeometry(1, 0),
  dome: new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  ball: new THREE.SphereGeometry(1, 14, 10),
  /** Triangular prism along z, apex up: for gabled roofs. */
  prism: new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(Math.PI / 2).rotateZ(Math.PI),
  /** Half a cylinder along z, round side up, standing on its flat side (left open): for arched roofs. */
  arch: new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2),
};

interface ShapeProps {
  at?: Vec3;
  color: string;
  glow?: number;
  rot?: Vec3;
  shadow?: boolean;
  /** Dev only: where this shape is written, put there by the asset editor's Vite plugin. */
  __src?: string;
}

export function Box(props: ShapeProps & { size: Vec3; rounded?: number }) {
  const { size, at = [0, 0, 0], color, glow, rot, shadow = true, rounded = 0, __src } = useDraft(props);
  const [w, h, d] = size;
  const pos: Vec3 = [at[0], at[1] + h / 2, at[2]];
  const userData = __src ? { src: __src } : undefined;
  if (rounded > 0) {
    return (
      <RoundedBox args={size} radius={rounded} smoothness={2} position={pos} rotation={rot} material={mat(color, glow)} castShadow={shadow} receiveShadow userData={userData} />
    );
  }
  return <mesh geometry={GEO.box} material={mat(color, glow)} position={pos} rotation={rot} scale={[w, h, d]} castShadow={shadow} receiveShadow userData={userData} />;
}

/** Cylinder standing on `at`. Pass `center` when rotating it (pipes, axles) so `at` is its middle, and `round` when it is wide enough for its sides to show as corners. */
export function Cyl(props: ShapeProps & { r: number; h: number; low?: boolean; round?: boolean; center?: boolean }) {
  const { r, h, at = [0, 0, 0], color, glow, rot, shadow = true, low = false, round = false, center = false, __src } = useDraft(props);
  return (
    <mesh
      geometry={round ? GEO.cylRound : low ? GEO.cylLow : GEO.cyl}
      material={mat(color, glow)}
      position={[at[0], at[1] + (center ? 0 : h / 2), at[2]]}
      rotation={rot}
      scale={[r, h, r]}
      castShadow={shadow}
      receiveShadow
      userData={__src ? { src: __src } : undefined}
    />
  );
}

export function Cone(props: ShapeProps & { r: number; h: number }) {
  const { r, h, at = [0, 0, 0], color, rot, __src } = useDraft(props);
  return <mesh geometry={GEO.cone} material={mat(color)} position={[at[0], at[1] + h / 2, at[2]]} rotation={rot} scale={[r, h, r]} castShadow receiveShadow userData={__src ? { src: __src } : undefined} />;
}

export function Dome(props: ShapeProps & { r: number }) {
  const { r, at = [0, 0, 0], color, glow, __src } = useDraft(props);
  return <mesh geometry={GEO.dome} material={mat(color, glow)} position={at} scale={[r, r, r]} castShadow receiveShadow userData={__src ? { src: __src } : undefined} />;
}

export function Ball(props: ShapeProps & { r: number }) {
  const { r, at = [0, 0, 0], color, glow, shadow = true, __src } = useDraft(props);
  return <mesh geometry={GEO.ball} material={mat(color, glow)} position={at} scale={[r, r, r]} castShadow={shadow} userData={__src ? { src: __src } : undefined} />;
}

/** Gabled roof sitting on top of a w×d footprint, ridge along z. */
export function Roof(props: ShapeProps & { w: number; d: number; h: number }) {
  const { w, d, h, at = [0, 0, 0], color, __src } = useDraft(props);
  return <mesh geometry={GEO.prism} material={mat(color)} position={[at[0], at[1] + h / 3, at[2]]} scale={[w / 1.732, h / 1.5, d]} castShadow receiveShadow userData={__src ? { src: __src } : undefined} />;
}

/** A faceted lump, radii `size` around its center `at`: tree crowns, bushes, boulders. */
export function Blob(props: ShapeProps & { size: Vec3 }) {
  const { size, at = [0, 0, 0], color, glow, rot, shadow = true, __src } = useDraft(props);
  return <mesh geometry={GEO.blob} material={mat(color, glow)} position={at} rotation={rot} scale={size} castShadow={shadow} userData={__src ? { src: __src } : undefined} />;
}

/** One tree's shapes. `Tree` draws it, and the instanced forest (`Trees`) reads it to build its instances, so editing it changes both. */
export function TreeModel({ color }: { color: string }) {
  return (
    <>
      <Cyl r={0.12} h={0.6} color="#8a5a34" low />
      <Blob size={[0.6, 0.65, 0.6]} at={[0, 1.05, 0]} color={color} />
      <Blob size={[0.38, 0.4, 0.38]} at={[0.15, 1.45, 0.05]} rot={[0.4, 0.6, 0]} color={color} />
    </>
  );
}

/** Round cartoon tree. */
export function Tree(props: { at: Vec3; size?: number; color?: string; __src?: string }) {
  const { at, size = 1, color = '#4fa83d', __src } = useDraft(props);
  return (
    <group position={at} scale={size} userData={__src ? { src: __src } : undefined}>
      <Static>
        <TreeModel color={color} />
      </Static>
    </group>
  );
}

export interface TreeSpec {
  at: Vec3;
  size?: number;
  color?: string;
}

/**
 * Many static trees as instanced meshes (one per part of the tree model: trunk and
 * two crowns) instead of three meshes per tree. The model is a real `TreeModel`
 * drawn off-screen, so the forest always matches `Tree` and follows edits to it.
 * A part that was drawn with the white tint material takes each tree's color
 * (instance colors over a white material); the others keep their own.
 */
export function Trees({ trees }: { trees: TreeSpec[] }) {
  const model = useRef<THREE.Group>(null);
  const [parts, setParts] = useState<InstancePart[]>([]);
  const signature = useRef<string | null>(null);
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const drafts = useDraftsVersion();
  // after every render (and every unsaved edit in dev), read the model again; nothing is redone unless it changed
  useLayoutEffect(() => {
    if (!model.current) return;
    // the model is only read, never drawn or clicked: its meshes are told not to take part in picking
    model.current.traverse((o) => {
      o.raycast = () => {};
    });
    const next = collectParts(model.current, WHITE);
    const sig = partsSignature(next);
    if (sig === signature.current) return;
    signature.current = sig;
    setParts(next);
  }, [drafts, trees]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    parts.forEach((part, p) => {
      const mesh = meshes.current[p];
      if (!mesh) return;
      trees.forEach((t, i) => {
        o.position.set(...t.at);
        o.scale.setScalar(t.size ?? 1);
        o.rotation.set(0, 0, 0);
        o.updateMatrix();
        mesh.setMatrixAt(i, m.multiplyMatrices(o.matrix, part.matrix));
        mesh.setColorAt(i, c.set(part.color ?? t.color ?? '#4fa83d'));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }, [parts, trees]);
  return (
    <>
      <group ref={model} visible={false}>
        <TreeModel color="#ffffff" />
      </group>
      {parts.map((part, p) => (
        <Many
          key={`${p}:${trees.length}:${parts.length}`}
          ref={(el) => {
            meshes.current[p] = el;
          }}
          args={[part.geometry, WHITE, trees.length]}
          castShadow={part.cast}
          receiveShadow={part.receive}
          frustumCulled={false}
          userData={{ instanced: true, src: part.src }}
        />
      ))}
    </>
  );
}

/** Small parked/driving car, nose along +x. */
export function Car(props: { color: string; at?: Vec3; rotY?: number; __src?: string }) {
  const { color, at = [0, 0, 0], rotY = 0, __src } = useDraft(props);
  return (
    <group position={at} rotation={[0, rotY, 0]} userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[1.1, 0.35, 0.6]} at={[0, 0.12, 0]} color={color} rounded={0.08} />
        <Box size={[0.6, 0.28, 0.52]} at={[-0.08, 0.45, 0]} color="#dff3ff" rounded={0.06} />
        <Cyl r={0.13} h={0.64} at={[0.32, 0.13, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        <Cyl r={0.13} h={0.64} at={[-0.32, 0.13, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
      </Static>
    </group>
  );
}

export interface WindowGridProps {
  /** Building footprint center and size. */
  at: Vec3;
  w: number;
  d: number;
  floors: number;
  floorHeight?: number;
  baseHeight?: number;
  cols?: number;
  /** Share of windows lit, 0–1. Activity will drive this from M2 on. */
  lit?: number;
  litColor?: string;
  darkColor?: string;
  seed?: number;
}

/**
 * Windows on the two faces the camera can see (+x and +z). Each window has a
 * fixed pseudo-random threshold, so changing `lit` turns windows on and off
 * one by one instead of reshuffling.
 */
export function WindowGrid({ at, w, d, floors, floorHeight = 1, baseHeight = 0.6, cols = 3, lit = 0.5, litColor = '#ffe27a', darkColor = '#5b6f86', seed = 1 }: WindowGridProps) {
  const out: ReactNode[] = [];
  const winH = floorHeight * 0.5;
  for (const face of ['x', 'z'] as const) {
    const span = face === 'x' ? d : w;
    const step = span / cols;
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        const offset = -span / 2 + step * (c + 0.5);
        const y = at[1] + baseHeight + f * floorHeight;
        const threshold = fract(Math.sin((f * 31 + c * 7 + seed * 13 + (face === 'x' ? 0 : 101)) * 12.9898) * 43758.5453);
        const on = threshold < lit;
        const color = on ? litColor : darkColor;
        const pos: Vec3 = face === 'x' ? [at[0] + w / 2 + 0.01, y, at[2] + offset] : [at[0] + offset, y, at[2] + d / 2 + 0.01];
        const size: Vec3 = face === 'x' ? [0.06, winH, step * 0.55] : [step * 0.55, winH, 0.06];
        out.push(<Box key={`${face}-${f}-${c}`} size={size} at={pos} color={color} glow={on ? 0.6 : 0} shadow={false} />);
      }
    }
  }
  return <>{out}</>;
}

const fract = (n: number) => n - Math.floor(n);

const UP = new THREE.Vector3(0, 1, 0);

/** A thin line between two points: guy ropes, tie-downs. Casts no shadow unless asked to, for struts that carry something. */
export function Rope({ from, to, color = '#3a3328', r = 0.025, shadow = false }: { from: Vec3; to: Vec3; color?: string; r?: number; shadow?: boolean }) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
  const mid = a.add(b).multiplyScalar(0.5);
  return <mesh geometry={GEO.cylLow} material={mat(color)} position={mid} quaternion={q} scale={[r, len, r]} castShadow={shadow} />;
}

/**
 * The way a bent pipe runs through `path`, as points along it. With `corner`
 * it runs straight and turns each corner in an arc that starts that far before
 * it (a metal pipe); without, it flows through every point (a hose, a rope).
 */
export function bendPoints(path: readonly Vec3[], corner?: number): THREE.Vector3[] {
  const via = path.map((p) => new THREE.Vector3(...p));
  if (corner === undefined) return new THREE.CatmullRomCurve3(via, false, 'centripetal').getSpacedPoints((via.length - 1) * 6);
  const out = [via[0]];
  for (let i = 1; i < via.length - 1; i++) {
    const before = via[i - 1].clone().sub(via[i]);
    const after = via[i + 1].clone().sub(via[i]);
    const a = via[i].clone().addScaledVector(before, Math.min(corner / before.length(), 0.5));
    const b = via[i].clone().addScaledVector(after, Math.min(corner / after.length(), 0.5));
    out.push(...new THREE.QuadraticBezierCurve3(a, via[i], b).getPoints(5));
  }
  out.push(via[via.length - 1]);
  return out.filter((p, i) => !i || p.distanceTo(out[i - 1]) > 1e-4);
}

const bends = new Map<string, THREE.BufferGeometry>();
function bendGeometry(path: readonly Vec3[], r: number, corner: number | undefined, sides: number) {
  const key = `${path.map((p) => p.join()).join('|')}/${r}/${corner}/${sides}`;
  const known = bends.get(key);
  if (known) return known;
  const way = bendPoints(path, corner);
  const n = way.length;
  const at: number[] = [];
  const faces: number[] = [];
  const along = (i: number) => way[Math.min(n - 1, i + 1)].clone().sub(way[Math.max(0, i - 1)]).normalize();
  // carried from ring to ring, so the pipe does not twist
  let side = new THREE.Vector3(1, 0, 0);
  if (Math.abs(along(0).x) > 0.8) side.set(0, 0, 1);
  for (let i = 0; i < n; i++) {
    const t = along(i);
    side = side.addScaledVector(t, -side.dot(t)).normalize();
    const up = t.clone().cross(side);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const p = way[i].clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
      at.push(p.x, p.y, p.z);
      if (i) {
        const [a0, b0] = [(i - 1) * sides + k, (i - 1) * sides + ((k + 1) % sides)];
        faces.push(a0, b0, a0 + sides, b0, b0 + sides, a0 + sides);
      }
    }
  }
  // the two ends, closed
  at.push(...way[0].toArray(), ...way[n - 1].toArray());
  for (let k = 0; k < sides; k++) {
    const l = (n - 1) * sides;
    faces.push(n * sides, (k + 1) % sides, k, n * sides + 1, l + k, l + ((k + 1) % sides));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  bends.set(key, g);
  return g;
}

/** A pipe, hose or rope that bends, in one smooth piece (see `bendPoints`). Use this, not a chain of `Rope`s, whose joints gape. For paths that never change. */
export function Bend({ path, r, color, corner, sides = 8, shadow = false }: { path: readonly Vec3[]; r: number; color: string; corner?: number; sides?: number; shadow?: boolean }) {
  return <mesh geometry={bendGeometry(path, r, corner, sides)} material={mat(color)} castShadow={shadow} receiveShadow />;
}

export const TARP_BLUE = '#3d7fd9';

/**
 * A tarp thrown over a w×d block whose top is at `top`: a sheet across the
 * top, skirts hanging `drop` down every side with a darker hem, tie-down
 * ropes across it and, if `pegs`, guy ropes from each corner to a ground peg.
 */
export function Tarp({ w, d, top, drop, at = [0, 0, 0], color = TARP_BLUE, hem = '#2c62b0', pegs = true }: { w: number; d: number; top: number; drop: number; at?: Vec3; color?: string; hem?: string; pegs?: boolean }) {
  const t = 0.05;
  const skirtY = top - drop;
  const bands = Math.max(2, Math.round(Math.max(w, d) / 1.6));
  const alongX = w >= d;
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  return (
    <group position={at}>
      <Static>
      <Box size={[w + t * 2, 0.07, d + t * 2]} at={[0, top, 0]} color={color} rounded={0.03} />
      {/* skirts, with a darker hem */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[w, drop, t]} at={[0, skirtY, s * (d / 2 + t / 2)]} color={color} shadow={false} />
          <Box size={[w, 0.08, t + 0.02]} at={[0, skirtY, s * (d / 2 + t / 2)]} color={hem} shadow={false} />
          <Box size={[t, drop, d]} at={[s * (w / 2 + t / 2), skirtY, 0]} color={color} shadow={false} />
          <Box size={[t + 0.02, 0.08, d]} at={[s * (w / 2 + t / 2), skirtY, 0]} color={hem} shadow={false} />
        </group>
      ))}
      {/* tie-downs over the top and down both skirts */}
      {Array.from({ length: bands }, (_, i) => {
        const f = -0.5 + (i + 0.5) / bands;
        return alongX ? (
          <group key={i}>
            <Box size={[0.05, 0.02, d + t * 2 + 0.02]} at={[f * w, top + 0.07, 0]} color="#e8dcc0" shadow={false} />
            {[-1, 1].map((s) => (
              <Box key={s} size={[0.05, drop, 0.02]} at={[f * w, skirtY, s * (d / 2 + t + 0.01)]} color="#e8dcc0" shadow={false} />
            ))}
          </group>
        ) : (
          <group key={i}>
            <Box size={[w + t * 2 + 0.02, 0.02, 0.05]} at={[0, top + 0.07, f * d]} color="#e8dcc0" shadow={false} />
            {[-1, 1].map((s) => (
              <Box key={s} size={[0.02, drop, 0.05]} at={[s * (w / 2 + t + 0.01), skirtY, f * d]} color="#e8dcc0" shadow={false} />
            ))}
          </group>
        );
      })}
      {pegs &&
        corners.map(([sx, sz]) => {
          const peg: Vec3 = [sx * (w / 2 + 0.45), 0, sz * (d / 2 + 0.45)];
          return (
            <group key={`${sx}${sz}`}>
              <Rope from={[sx * (w / 2 + t), skirtY + 0.05, sz * (d / 2 + t)]} to={[peg[0], 0.08, peg[2]]} color="#e8dcc0" r={0.02} />
              <Box size={[0.08, 0.14, 0.08]} at={peg} color="#8a5a34" shadow={false} />
            </group>
          );
        })}
      </Static>
    </group>
  );
}
