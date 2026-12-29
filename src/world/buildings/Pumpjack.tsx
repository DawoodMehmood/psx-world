import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { ExtrudeGeometry, Shape, type Group } from 'three';
import { Box, Cyl, mat, Rope, type Vec3 } from '../kit';
import { useMotion } from '../motion';
import { Static } from '../Static';

/*
 * A nodding pumpjack. A motor turns the cranks with their heavy weights, the
 * arms push the tail of the beam up and down, and the head at the other end
 * lifts the rod out of the well. The parts are a true linkage, so they always meet.
 */

/** Drawn at its own size, side on, then scaled to the site: where the beam rocks, how far the head and the tail reach, and the crank. */
const PUMP = { x: -0.1, y: 2.75, head: 1.5, tail: 1.25, crankX: -1.35, crankY: 1.0, throw: 0.36, arm: 1.75 };
/** Where the well is, along the pumpjack. */
export const WELL = PUMP.x + PUMP.head;
const SCALE = 0.6;
/** Puts the well where the site's pipes start, 0.95 along x. */
const OFFSET = 0.95 - WELL * SCALE;
/** How high the clamp on the rod is when the beam is level. */
const CLAMP = 1.86;
/** The head: its front is an arc round the pivot, so the cable over it always hangs straight down into the well. */
const HORSE_HEAD = (() => {
  const shape = new Shape();
  shape.moveTo(1.0, 0.15);
  shape.lineTo(1.12, 0.6);
  for (let i = 0; i <= 8; i++) {
    const a = 0.46 - i / 8;
    shape.lineTo(Math.cos(a) * PUMP.head, Math.sin(a) * PUMP.head);
  }
  shape.lineTo(1.0, -0.15);
  return new ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false }).translate(0, 0, -0.18);
})();
const STEEL = '#4b555d';
const DARK = '#39424a';
const CREAM = '#f4efe2';

/** What stands still: the frame, the post and, unless it is still being built, the motor and the well. */
function Stand({ bare = false, shutIn = false, giant = false }: { bare?: boolean; shutIn?: boolean; giant?: boolean }) {
  const post = shutIn ? '#b9b2a4' : CREAM;
  return (
    <>
      {!giant && <Box size={[3.6, 0.1, 1.3]} at={[-0.2, 0, 0]} color="#a1978a" />}
      <group position={[0, giant ? 0 : 0.1, 0]}>
        {[-0.42, 0.42].map((z) => (
          <Box key={z} size={[2.6, 0.14, 0.18]} at={[-0.55, 0, z]} color={STEEL} />
        ))}
        {[-1.76, -0.55, 0.65].map((x) => (
          <Box key={x} size={[0.16, 0.12, 0.9]} at={[x, 0, 0]} color={STEEL} />
        ))}
      </group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Rope from={[PUMP.x - 0.5, 0.12, s * 0.42]} to={[PUMP.x, PUMP.y - 0.12, s * 0.2]} r={0.085} color={post} shadow />
          <Rope from={[PUMP.x + 0.6, 0.12, s * 0.42]} to={[PUMP.x, PUMP.y - 0.12, s * 0.2]} r={0.085} color={post} shadow />
          <Rope from={[PUMP.x - 0.27, 1.25, s * 0.32]} to={[PUMP.x + 0.33, 1.25, s * 0.32]} r={0.05} color={post} />
        </group>
      ))}
      {!bare && (
        <>
          <Cyl r={0.13} h={0.56} at={[PUMP.x, PUMP.y - 0.06, 0]} rot={[Math.PI / 2, 0, 0]} color={STEEL} low center />
          <Box size={[0.5, 0.58, 0.4]} at={[PUMP.crankX, 0.1, 0]} color={STEEL} />
          <Box size={[0.6, 0.56, 0.42]} at={[PUMP.crankX, 0.66, 0]} color="#5f6a73" rounded={giant ? 0.08 : undefined} />
          <Cyl r={0.1} h={0.76} at={[PUMP.crankX, PUMP.crankY, 0]} rot={[Math.PI / 2, 0, 0]} color={DARK} low center />
          {/* the well; on a company's site it has a red valve */}
          <Cyl r={0.28} h={0.1} at={[WELL, giant ? 0 : 0.1, 0]} color={STEEL} low={!giant} />
          <Cyl r={0.15} h={1.3} at={[WELL, 0, 0]} color="#59646d" low={!giant} />
          <Cyl r={0.2} h={0.12} at={[WELL, 1.28, 0]} color={STEEL} low={!giant} />
          {giant ? <Cyl r={0.22} h={0.1} at={[WELL, 0.55, 0]} color={STEEL} /> : <Box size={[0.52, 0.2, 0.22]} at={[WELL, 0.72, 0]} color="#d8463b" shadow={false} />}
        </>
      )}
    </>
  );
}

/** One still going up: its frame and post. */
export function PumpjackBase({ at }: { at: [number, number] }) {
  return (
    <group position={[at[0] + OFFSET, 0, at[1]]} scale={SCALE}>
      <Static>
        <Stand bare />
      </Static>
    </group>
  );
}

/** A working one; its pace follows the plot's motion clock. A shut-in one stands still with its head down, painted grey, with a red tag beside it. */
export function Pumpjack({ at, accent, phase, shutIn }: { at: Vec3; accent: string; phase: number; shutIn: boolean }) {
  return (
    <group position={[at[0] + OFFSET, at[1], at[2]]} scale={SCALE}>
      <PumpjackMachine color={accent} pace={1.6} phase={phase} shutIn={shutIn} />
    </group>
  );
}

/** The machine at its own size, standing on y = 0. `giant` is the one in the park: finer, and without the slab and the valve of a working site. `pace` is how fast its cranks turn. */
export function PumpjackMachine({ color, pace, phase = 0, shutIn = false, giant = false }: { color: string; pace: number; phase?: number; shutIn?: boolean; giant?: boolean }) {
  const motion = useMotion();
  const beam = useRef<Group>(null);
  const crank = useRef<Group>(null);
  const arms = useRef<Group>(null);
  const rod = useRef<Group>(null);
  const cable = useRef<Group>(null);
  useFrame(() => {
    // stopped with the pin at the top, which is with the head at the bottom
    const turn = shutIn ? Math.PI / 2 : motion.t * pace + phase;
    const px = PUMP.crankX + Math.cos(turn) * PUMP.throw;
    const py = PUMP.crankY + Math.sin(turn) * PUMP.throw;
    const dx = PUMP.x - PUMP.tail - px;
    const dy = Math.sqrt(PUMP.arm ** 2 - dx * dx);
    const rock = Math.asin((PUMP.y - py - dy) / PUMP.tail);
    const clamp = CLAMP + rock * PUMP.head;
    if (beam.current) beam.current.rotation.z = rock;
    if (crank.current) crank.current.rotation.z = turn;
    if (arms.current) {
      arms.current.position.set(px, py, 0);
      arms.current.rotation.z = -Math.atan2(dx, dy);
    }
    if (rod.current) rod.current.position.y = clamp;
    if (cable.current) {
      cable.current.position.y = clamp;
      cable.current.scale.y = PUMP.y - clamp;
    }
  });
  const paint = shutIn ? '#9a948a' : color;
  const light = shutIn ? '#b9b2a4' : CREAM;
  return (
    <group>
      <Static>
        <Stand shutIn={shutIn} giant={giant} />
        {shutIn && (
          <group position={[-0.6, 0, 0.75]}>
            <Box size={[0.1, 1.1, 0.1]} color="#5b554d" shadow={false} />
            <Box size={[0.6, 0.4, 0.07]} at={[0, 0.85, 0.03]} color="#e8463a" shadow={false} />
            <Box size={[0.4, 0.08, 0.08]} at={[0, 1.01, 0.06]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      <group ref={beam} position={[PUMP.x, PUMP.y, 0]}>
        <Static moving single>
          <Box size={[2.45, 0.3, 0.26]} at={[-0.13, -0.05, 0]} color={paint} />
          <mesh geometry={HORSE_HEAD} material={mat(paint)} />
          <Box size={[0.16, 0.31, 0.27]} at={[0.72, -0.055, 0]} color={light} />
          <Cyl r={0.08} h={1.0} at={[-PUMP.tail, 0, 0]} rot={[Math.PI / 2, 0, 0]} color={DARK} low center />
        </Static>
      </group>
      <group ref={arms}>
        <Static moving single>
          {[-0.46, 0.46].map((z) => (
            <Box key={z} size={[0.1, PUMP.arm, 0.08]} at={[0, 0, z]} color={light} />
          ))}
        </Static>
      </group>
      <group ref={crank} position={[PUMP.crankX, PUMP.crankY, 0]}>
        <Static moving single>
          {[-0.34, 0.34].map((z) => (
            <group key={z}>
              <Box size={[0.8, 0.18, 0.09]} at={[0.24, -0.09, z]} color={DARK} />
              <Box size={[0.36, 0.62, 0.14]} at={[0.5, -0.31, z]} color={paint} rounded={giant ? 0.06 : undefined} />
            </group>
          ))}
        </Static>
      </group>
      <group ref={cable} position={[WELL, CLAMP, 0]}>
        <Static moving single>
          {[-0.09, 0.09].map((z) => (
            <Box key={z} size={[0.05, 1, 0.05]} at={[0.01, 0, z]} color="#2c2c34" />
          ))}
        </Static>
      </group>
      <group ref={rod} position={[WELL, CLAMP, 0]}>
        <Static moving single>
          <Box size={[0.18, 0.12, 0.38]} at={[0, -0.06, 0]} color="#f2b632" />
          <Cyl r={0.05} h={1.05} at={[0, -1.05, 0]} color="#dfe4e6" low />
        </Static>
      </group>
    </group>
  );
}
