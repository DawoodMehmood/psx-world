import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { TorusGeometry, Vector3, type BufferGeometry, type Group } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createSeesaw, lean, rock } from '../../engine/seesaw';
import { useMarketVisual } from '../../store/useSimStore';
import { isCalm } from '../calm';
import { Box, Cyl, mat, Roof } from '../kit';
import { Static } from '../Static';
import { tube, type Ring } from './bronze';

/*
 * A bull and a bear on a playground seesaw, in the Exchange's front garden: the
 * whole market at a glance. The bull is up when the index is above its last
 * close, the bear when it is below (engine/seesaw.ts). The two are toys, rounder and smaller than the
 * bronze statues by the doors, so they don't read as copies of them.
 *
 * The plank lies along x and is seen from +z. The bull is on the right, the
 * side of the bull statue, and the bear on the left, facing each other.
 */

const PIVOT = 1.25;
const HALF = 4.5;
const UPRIGHT = new Vector3(0, 0, 1);

const RED = '#d2483c';
const HIDE = '#a4652f';
const HORN = '#ecd3a0';
const FUR = '#6a4c38';
const PALE = '#b9977a';
const BLACK = '#241812';

/** Toys face +x and stand on y 0. */
const both = (f: (s: number) => BufferGeometry[]) => [-1, 1].flatMap(f);
const leg = (x: number, z: number, wide: number, top: number, foot = 0) => tube([[x, top, z, wide * 1.15, wide * 1.15], [x, foot, z, wide, wide]], 7, UPRIGHT);

const BULL_LEGS: [number, number][] = [[-0.68, -0.27], [-0.68, 0.27], [0.4, -0.3], [0.4, 0.3]];
const BULL_HIDE = mergeGeometries([
  tube([[-0.98, 1.08, 0, 0.2, 0.22], [-0.78, 1.08, 0, 0.45, 0.46], [-0.15, 1.04, 0, 0.52, 0.5], [0.35, 1.17, 0, 0.55, 0.57], [0.72, 1.32, 0, 0.4, 0.42]], 9),
  ...BULL_LEGS.map(([x, z]) => leg(x, z, 0.17, 0.95, 0.2)),
  tube([[0.6, 1.45, 0, 0.32, 0.32], [0.88, 1.5, 0, 0.42, 0.38], [1.15, 1.32, 0, 0.32, 0.3]], 8),
  ...both((s) => [tube([[0.8, 1.55, s * 0.38, 0.06, 0.09], [0.76, 1.5, s * 0.56, 0.06, 0.12], [0.72, 1.42, s * 0.74, 0.02, 0.03]], 6)]),
  tube([[-0.92, 1.25, 0, 0.06, 0.06], [-1.16, 1.5, 0, 0.05, 0.05], [-1.2, 1.78, 0, 0.05, 0.05], [-1.02, 1.96, 0, 0.05, 0.05]], 6, UPRIGHT),
])!;
const BULL_HORN = mergeGeometries([
  tube([[1.08, 1.32, 0, 0.3, 0.27], [1.32, 1.17, 0, 0.29, 0.24], [1.44, 1.1, 0, 0.22, 0.17]], 8),
  ...both((s) => [tube([[0.84, 1.76, s * 0.2, 0.12, 0.12], [0.84, 1.88, s * 0.46, 0.11, 0.11], [0.88, 2.1, s * 0.6, 0.075, 0.075], [0.94, 2.32, s * 0.55, 0.015, 0.015]], 6)]),
])!;
const BULL_BLACK = mergeGeometries([
  ...BULL_LEGS.map(([x, z]) => leg(x, z, 0.2, 0.22)),
  tube([[-1.1, 1.9, 0, 0.05, 0.05], [-0.92, 2.02, 0, 0.11, 0.11], [-0.7, 1.98, 0, 0.02, 0.02]], 6, UPRIGHT),
  ...both((s) => [
    tube([[1.02, 1.55, s * 0.24, 0.08, 0.08], [1.06, 1.58, s * 0.36, 0.06, 0.06]], 6),
    tube([[1.38, 1.19, s * 0.1, 0.05, 0.05], [1.49, 1.19, s * 0.11, 0.035, 0.035]], 5),
  ]),
])!;
const NOSE_RING = new TorusGeometry(0.13, 0.03, 5, 12).rotateY(Math.PI / 2).translate(1.48, 1.02, 0).toNonIndexed();
NOSE_RING.computeVertexNormals();

const upright = (rings: Ring[], sides: number) => tube(rings, sides, UPRIGHT);
const BEAR_FUR = mergeGeometries([
  // sitting: a pear of a body, legs out in front, arms reaching for the handle
  upright([[-0.1, 0, 0, 0.46, 0.5], [-0.12, 0.4, 0, 0.56, 0.6], [-0.06, 0.9, 0, 0.48, 0.52], [0.02, 1.25, 0, 0.35, 0.4], [0.04, 1.45, 0, 0.2, 0.24]], 9),
  tube([[-0.28, 1.76, 0, 0.26, 0.28], [-0.05, 1.8, 0, 0.46, 0.43], [0.24, 1.78, 0, 0.43, 0.39], [0.42, 1.72, 0, 0.27, 0.25]], 9),
  ...both((s) => [
    tube([[-0.02, 2.05, s * 0.3, 0.13, 0.13], [-0.02, 2.2, s * 0.39, 0.16, 0.12], [-0.02, 2.31, s * 0.42, 0.09, 0.07]], 7),
    tube([[0.0, 1.2, s * 0.4, 0.17, 0.17], [0.5, 0.98, s * 0.44, 0.16, 0.16], [0.95, 0.88, s * 0.3, 0.14, 0.14]], 7),
    tube([[0.1, 0.24, s * 0.36, 0.25, 0.24], [0.78, 0.2, s * 0.42, 0.2, 0.2], [0.86, 0.24, s * 0.42, 0.22, 0.24], [1.0, 0.25, s * 0.42, 0.21, 0.24]], 8),
  ]),
])!;
const BEAR_PALE = mergeGeometries([
  upright([[0.16, 0.1, 0, 0.36, 0.34], [0.15, 0.42, 0, 0.38, 0.4], [0.14, 0.85, 0, 0.34, 0.34], [0.16, 1.08, 0, 0.1, 0.12]], 8),
  tube([[0.36, 1.68, 0, 0.24, 0.21], [0.62, 1.66, 0, 0.2, 0.17], [0.72, 1.66, 0, 0.12, 0.1]], 8),
  ...both((s) => [tube([[0.98, 0.25, s * 0.42, 0.14, 0.16], [1.03, 0.25, s * 0.42, 0.12, 0.14]], 7)]),
])!;
const BEAR_BLACK = mergeGeometries([
  tube([[0.62, 1.78, 0, 0.1, 0.06], [0.77, 1.74, 0, 0.08, 0.06]], 6),
  ...both((s) => [tube([[0.34, 1.88, s * 0.2, 0.07, 0.07], [0.42, 1.91, s * 0.23, 0.05, 0.05]], 6)]),
])!;

/** How far from the middle each toy is, and how big. */
const SEAT = 3.15;
const TOY = 1.12;

export function Seesaw({ at }: { at: [number, number, number] }) {
  const { lead } = useMarketVisual();
  const market = useRef(lead);
  market.current = lead;
  const plank = useRef<Group>(null);
  const state = useRef(createSeesaw());

  useFrame((_, frameDt) => {
    const dt = Math.min(frameDt, 0.1);
    (isCalm() ? lean : rock)(state.current, market.current, dt);
    if (plank.current) plank.current.rotation.z = state.current.tilt;
  });

  return (
    <group position={at} rotation={[0, Math.PI / 4, 0]}>
      <Static>
        <Roof w={1.7} d={1.1} h={PIVOT} color="#7d8790" />
      </Static>
      <group ref={plank} position={[0, PIVOT, 0]}>
        <Static moving single>
          <Box size={[HALF * 2, 0.16, 0.95]} at={[0, -0.02, 0]} color="#dba04c" />
          <Cyl r={0.14} h={1.2} center at={[0, -0.03, 0]} rot={[Math.PI / 2, 0, 0]} color="#5d666e" />
          {/* the bear holds its handle; the bull's is clear of its nose */}
          {[-1.93, 1.3].map((x) => (
            <group key={x} position={[x, 0.14, 0]}>
              <Box size={[0.14, 1.05, 0.14]} color={RED} />
              <Box size={[0.16, 0.16, 1.05]} at={[0, 0.98, 0]} color={RED} />
            </group>
          ))}
          <group position={[SEAT, 0.14, 0]} rotation={[0, Math.PI, 0]} scale={TOY}>
            <mesh geometry={BULL_HIDE} material={mat(HIDE)} castShadow receiveShadow />
            <mesh geometry={BULL_HORN} material={mat(HORN)} castShadow receiveShadow />
            <mesh geometry={BULL_BLACK} material={mat(BLACK)} />
            <mesh geometry={NOSE_RING} material={mat('#f5c832')} />
          </group>
          <group position={[-SEAT, 0.14, 0]} scale={TOY}>
            <mesh geometry={BEAR_FUR} material={mat(FUR)} castShadow receiveShadow />
            <mesh geometry={BEAR_PALE} material={mat(PALE)} castShadow receiveShadow />
            <mesh geometry={BEAR_BLACK} material={mat(BLACK)} />
          </group>
        </Static>
      </group>
    </group>
  );
}
