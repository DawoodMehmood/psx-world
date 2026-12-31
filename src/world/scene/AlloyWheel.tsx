import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, ExtrudeGeometry, FrontSide, LatheGeometry, MeshStandardMaterial, Shape, Vector2, Vector3, type Group } from 'three';
import { Box, Cyl, mat, type Vec3 } from '../kit';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { PLINTH } from './parkPlan';
import { SUN_OFFSET } from './shadowFit';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;
const ring = (points: [number, number][], around = 40) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), around).rotateX(Math.PI / 2);
/** The premium wheel, its axle along z: a low tyre, and the deep rim with its polished lip. */
const TYRE = ring([[1.86, -0.59], [1.91, -0.52], [1.91, 0.52], [1.86, 0.59], [1.62, 0.63], [1.38, 0.57], [1.32, 0.4], [1.32, -0.57], [1.62, -0.63], [1.86, -0.59]], 60);
/**
 * What casts the tyre's shadow: the tyre again, unseen, moved towards the sun. The shadow falls in the same
 * place, but the shadow bias, which ignores the last quarter of a unit above the ground, no longer
 * eats into it where the tyre curves up from the paving.
 */
const SHADOW_ONLY = new MeshStandardMaterial({ colorWrite: false, depthWrite: false, shadowSide: FrontSide });
const TO_SUN = new Vector3(...SUN_OFFSET).setLength(0.3);
/** The rim is made a little smaller and set forward, so that it sits level with the side of the thick tyre. */
const RIM: { scale: Vec3; position: Vec3 } = { scale: [0.93, 0.93, 1], position: [0, 0, 0.11] };
/** Out to the top of the tread, which stands on the paving. */
const TREAD = 1.945;
const AXLE = PLINTH.top + TREAD;
const RIB = ring([[1.9, -0.075], [1.945, -0.07], [1.945, 0.07], [1.9, 0.075]], 60);
const LIP = ring([[1.45, 0.34], [1.47, 0.47], [1.38, 0.48], [1.34, 0.3], [1.32, 0.24]]);
const BARREL_IN = ring([[1.32, 0.24], [1.24, -0.36], [0, -0.38]]);
/** One arm of the forked spokes, from the hub out to the lip. */
const ARMS = [-1, 1].map((s) => {
  const out = (r: number, turn: number): [number, number] => [Math.sin(turn) * r, Math.cos(turn) * r];
  const outline = new Shape();
  [out(0.2, s * 0.05), out(0.3, s * 0.62), out(1.36, s * 0.27), out(1.36, s * 0.17)].forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  outline.closePath();
  return new ExtrudeGeometry(outline, { depth: 0.1, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.03, bevelSegments: 1 });
});
/** The brake's grip, a piece of a ring over the edge of the disc. */
const CALIPER = (() => {
  const s = new Shape();
  s.absarc(0, 0, 1.08, -0.68, 0.68, false);
  s.absarc(0, 0, 0.62, 0.6, -0.6, true);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 12 });
})();

const STEEL = '#a9b3b9';
const DARK = '#3a4249';
const HEX = new CylinderGeometry(1, 1, 1, 6);

/** A cross-shaped wheel wrench lying on the ground, a socket on the end of each arm. */
function WheelWrench() {
  const arm = 0.58;
  return (
    <group position={[0, 0.12, 0]}>
      {[0, 1].map((k) => (
        <group key={k} rotation={[0, (k * Math.PI) / 2, 0]}>
          <Cyl r={0.055} h={arm * 2} rot={[0, 0, Math.PI / 2]} color={STEEL} center />
          {[-1, 1].map((s) => (
            <group key={s}>
              <Cyl r={0.12} h={0.24} at={[s * arm, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#c4ccd1" center />
              <mesh geometry={HEX} material={mat(DARK)} position={[s * (arm + 0.115), 0, 0]} rotation={[0, 0, Math.PI / 2]} scale={[0.085, 0.02, 0.085]} />
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

/** A wheel nut standing on its flange, centred on its own middle. */
function WheelNut() {
  return (
    <>
      <Cyl r={0.135} h={0.04} at={[0, -0.09, 0]} color={STEEL} center />
      <mesh geometry={HEX} material={mat('#c4ccd1')} scale={[0.11, 0.18, 0.11]} castShadow receiveShadow />
      <Cyl r={0.06} h={0.02} at={[0, 0.085, 0]} color={DARK} center shadow={false} />
    </>
  );
}

/** Automobiles: a giant sports car wheel. The brake behind its slim spokes stays still while it turns, faster when the district is busy. */
export function AlloyWheel({ color }: { color: string }) {
  const motion = useMotion();
  const wheel = useRef<Group>(null);
  useFrame(() => {
    if (wheel.current) wheel.current.rotation.z = motion.t * 0.5;
  });
  const flat: Vec3 = [Math.PI / 2, 0, 0];
  const alloy = '#e3e8ea';
  return (
    <group>
      <Static>
        {/* what a wheel is changed with, on the paving in front of it */}
        <group position={[0, PLINTH.top, 0]} rotation={[0, FACING, 0]}>
          <group position={[-0.5, 0, 1.36]} rotation={[0, 0.5, 0]}>
            <WheelWrench />
          </group>
          <group position={[0.62, 0.11, 1.3]}>
            <WheelNut />
          </group>
          {/* one on its side, resting on its flange and a corner */}
          <group position={[0.95, 0.115, 1.62]} rotation={[0, 0.7, 0]}>
            <group rotation={[Math.PI / 2 - 0.12, 0, 0]}>
              <WheelNut />
            </group>
          </group>
        </group>
      </Static>
      <group position={TO_SUN}>
        <mesh geometry={TYRE} material={SHADOW_ONLY} position={[0, AXLE, 0]} rotation={[0, FACING - 0.1, 0]} scale={[TREAD / 1.91, TREAD / 1.91, 1]} castShadow />
      </group>
      <group position={[0, AXLE, 0]} rotation={[0, FACING - 0.1, 0]}>
        <group {...RIM}>
        <Static>
          <mesh geometry={CALIPER} material={mat(color)} position={[0, 0, -0.16]} rotation={[0, 0, 0.35]} />
        </Static>
        </group>
        <group ref={wheel}>
          <Static moving>
            <mesh geometry={TYRE} material={mat('#202025')} />
            {/* a road tread: flat slanting blocks with thin grooves between them, and a plain rib in the middle */}
            <mesh geometry={RIB} material={mat('#2f2f36')} />
            {Array.from({ length: 52 }, (_, i) => (
              <group key={i} rotation={[0, 0, (i / 52) * Math.PI * 2]}>
                {[-1, 1].map((s) => (
                  <Box key={s} size={[0.19, 0.06, 0.36]} at={[0, 1.885, s * 0.31]} rot={[0, s * 0.35, 0]} color="#2f2f36" shadow={false} />
                ))}
              </group>
            ))}
            <group {...RIM}>
            <mesh geometry={LIP} material={mat('#f5f7f8')} />
            <mesh geometry={BARREL_IN} material={mat('#4a525a')} />
            {/* the drilled brake disc */}
            <Cyl r={0.98} h={0.07} at={[0, 0, -0.06]} rot={flat} color="#b9c1c6" center shadow={false} />
            <Cyl r={0.5} h={0.16} at={[0, 0, -0.04]} rot={flat} color="#59626a" center shadow={false} />
            {Array.from({ length: 30 }, (_, i) => {
              const a = (i / 30) * Math.PI * 2;
              const r = [0.66, 0.76, 0.86][i % 3];
              return <Cyl key={i} r={0.03} h={0.08} low at={[Math.cos(a) * r, Math.sin(a) * r, -0.06]} rot={flat} color="#4a525a" center shadow={false} />;
            })}
            {[0, 1, 2, 3, 4].map((i) => (
              <group key={i} rotation={[0, 0, (i / 5) * Math.PI * 2]}>
                {ARMS.map((g, k) => (
                  // the hub sits deeper than the lip
                  <mesh key={k} geometry={g} material={mat(alloy)} position={[0, 0, 0.16]} rotation={[0.1, 0, 0]} castShadow />
                ))}
              </group>
            ))}
            <Cyl r={0.36} h={0.2} at={[0, 0, 0.2]} rot={flat} color={alloy} center shadow={false} />
            {[0, 1, 2, 3, 4].map((i) => {
              const a = ((i + 0.5) / 5) * Math.PI * 2 + Math.PI / 2;
              return <Cyl key={i} r={0.045} h={0.1} low at={[Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.31]} rot={flat} color="#4a525a" center shadow={false} />;
            })}
            <Cyl r={0.17} h={0.14} at={[0, 0, 0.32]} rot={flat} color="#26262c" center shadow={false} />
            </group>
          </Static>
        </group>
      </group>
    </group>
  );
}
