import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Object3D, type Group, type InstancedMesh } from 'three';
import { DOLLAR } from '../buildings/money';
import { Box, Cyl, GEO, mat } from '../kit';
import { Many } from '../movers';
import { useMotion } from '../motion';
import { Static } from '../Static';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;
const dummy = new Object3D();
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const NOTE = { w: 1.5, d: 0.72 };
const GREEN = '#5fae62';
const PALE = '#cfe8c4';
/** Where the notes lie waiting, and where the counted ones land: [height, depth]. */
const HOPPER = { y: 2.02, z: -0.3, h: 0.62 };
const TRAY = { y: 0.6, z: 0.98, h: 0.42 };
/** Notes seen on their way into the machine, and as many again on their way out; in between they are inside it. */
const FLYING = 2;
/** One stack, as shares of the time it takes: counted by, strapped and taken away by, and the next one put in. */
const STACK = { pace: 0.055, counted: 0.72, strapped: 0.78, taken: 0.9 };

/** The bars of a digit, clockwise from the top and then the middle: [x, y, lying]. */
export const BARS: [number, number, boolean][] = [
  [0, 0.2, true],
  [0.105, 0.1, false],
  [0.105, -0.1, false],
  [0, -0.2, true],
  [-0.105, -0.1, false],
  [-0.105, 0.1, false],
  [0, 0, true],
];
/** Which bars each number lights. */
export const LIT = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
const DIGITS = [-0.4, 0, 0.4];

/** What a note looks like from above: a pale line round the green, and the coins' dollar sign on a pale circle. */
function NoteFace() {
  return (
    <>
      <Box size={[NOTE.w * 0.86, 0.012, NOTE.d * 0.76]} color={PALE} shadow={false} />
      <Box size={[NOTE.w * 0.8, 0.02, NOTE.d * 0.66]} color={GREEN} shadow={false} />
      <Cyl r={0.22} h={0.028} color={PALE} shadow={false} />
      <mesh geometry={DOLLAR} material={mat('#2f7d43')} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.19, 0.19, 0.04]} />
    </>
  );
}

/** Banks: a giant note-counting machine, working faster when the district is busy. Notes are drawn from under the stack on top into the machine, and come out under the display onto the pile in the tray. The numbers count to a hundred, and the bundle is strapped and taken away. */
export function NoteCounter({ color }: { color: string }) {
  const motion = useMotion();
  const waiting = useRef<Group>(null);
  const waitingTop = useRef<Group>(null);
  const counted = useRef<Group>(null);
  const countedPile = useRef<Group>(null);
  const countedTop = useRef<Group>(null);
  const strap = useRef<Group>(null);
  const roller = useRef<Group>(null);
  const flying = useRef<(Group | null)[]>([]);
  const digits = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    const p = (t * STACK.pace) % 1;
    const { counted: end, strapped, taken } = STACK;
    const done = Math.min(1, p / end);
    const running = p < end;
    if (roller.current && running) roller.current.rotation.x = -t * 7; // its underside moves with the notes, into the machine
    // the stack goes down as it is counted, and the next one is lowered in at the end
    const left = running ? 1 - done * 0.94 : p < taken ? 0.001 : 1;
    if (waiting.current) {
      waiting.current.visible = running || p > taken;
      waiting.current.position.y = HOPPER.y + (p > taken ? (1 - smooth(taken, 1, p)) * 1.5 : 0);
      const pile = waiting.current.children[0];
      pile.scale.y = left;
    }
    if (waitingTop.current) waitingTop.current.position.y = HOPPER.h * left;
    // the counted ones pile up, are strapped, and slide out to the front
    const out = smooth(strapped + 0.03, taken, p);
    if (counted.current) {
      counted.current.visible = p > 0.02 && p < taken;
      counted.current.position.set(0, TRAY.y + Math.sin(out * Math.PI) * 0.12, TRAY.z + out * 0.75);
      counted.current.scale.setScalar(1 - smooth(0.6, 1, out) * 0.999);
    }
    if (countedPile.current) countedPile.current.scale.y = Math.max(0.02, done);
    if (countedTop.current) countedTop.current.position.y = TRAY.h * done;
    if (strap.current) strap.current.visible = p > end + 0.015;
    const on = p > 0.015 && p < end - 0.01;
    const top = TRAY.y + TRAY.h * done + 0.064;
    for (let i = 0; i < FLYING * 2; i++) {
      const note = flying.current[i];
      if (!note) continue;
      note.visible = on;
      const q = (t * 1.7 + i / FLYING) % 1;
      if (i < FLYING) {
        // out from under the stack, beneath the roller, and down into the slot
        const down = smooth(0.55, 1, q);
        note.position.set(0, HOPPER.y + 0.03 - down * 0.5, HOPPER.z + 0.05 + q * 0.5);
        note.rotation.set(down * 1.3, 0, 0);
      } else {
        // out under the front panel, and flat onto the pile, as high as that is now
        const land = smooth(0.25, 1, q);
        // a newer note is always above the one before it
        const clear = top + 0.14 * (1 - q);
        const y = Math.max(clear, 1.02 + (top - 1.02) * land);
        note.position.set(0, y, 0.32 + (TRAY.z - 0.32) * smooth(0, 0.9, q));
        // tilted only as far as its front edge stays clear of the pile
        note.rotation.set(Math.min(0.45 * (1 - land), (y - clear) / (NOTE.d / 2)), 0, 0);
      }
    }
    const d = digits.current;
    if (!d) return;
    const number = p > taken ? 0 : Math.floor(done * 100);
    DIGITS.forEach((x, k) => {
      const n = Math.floor(number / 10 ** (2 - k)) % 10;
      BARS.forEach(([bx, by, lying], b) => {
        const lit = LIT[n][b] === '1';
        dummy.position.set(x + bx, by, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(lying ? 0.17 : 0.05, lying ? 0.05 : 0.155, lit ? 0.03 : 0.001);
        if (!lit) dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        d.setMatrixAt(k * BARS.length + b, dummy.matrix);
      });
    });
    d.instanceMatrix.needsUpdate = true;
  });
  const shell = '#f1ede2';
  const dark = '#2f373e';
  const edges = [0.12, 0.27, 0.42, 0.57, 0.72, 0.87];
  return (
    <group>
      <Static>
        <Cyl r={2.25} h={0.14} color="#cfc8b8" />
        <Cyl r={1.98} h={0.14} at={[0, 0.14, 0]} color="#e6e0d2" />
      </Static>
      <group position={[-0.1, 0.28, -0.19]} rotation={[0, FACING - 0.3, 0]}>
        <Static>
          <Box size={[2.75, 0.42, 2.5]} at={[0, 0, 0.22]} color={dark} rounded={0.08} />
          {/* the two sides */}
          {[-1, 1].map((s) => (
            <group key={s}>
              <Box size={[0.46, 1.95, 1.7]} at={[s * 1.12, 0.36, -0.14]} color={shell} rounded={0.1} />
              <Box size={[0.46, 0.62, 0.95]} at={[s * 1.12, 0.36, 0.96]} color={shell} rounded={0.1} />
              <Box size={[0.48, 0.16, 1.5]} at={[s * 1.12, 1.95, -0.14]} color={color} rounded={0.05} shadow={false} />
            </group>
          ))}
          {/* the body, the shelf the stack waits on, and the plate it leans against */}
          <Box size={[1.82, 1.6, 0.95]} at={[0, 0.38, -0.42]} color={dark} />
          <Box size={[1.82, 0.1, 0.95]} at={[0, 1.93, -0.35]} color={dark} />
          <Box size={[2.1, 1.35, 0.16]} at={[0, 1.7, -0.92]} color={shell} rounded={0.06} />
          {/* the front panel with the display; the notes go down behind it and come out under it, into the tray */}
          <Box size={[1.82, 0.95, 0.16]} at={[0, 1.2, 0.5]} color={color} />
          <Box size={[1.5, 0.64, 0.06]} at={[0, 1.36, 0.59]} color={dark} />
          <Box size={[1.82, 0.13, 1.0]} at={[0, 0.42, 0.95]} color="#9aa3aa" />
          {/* buttons on the right side */}
          <Cyl r={0.12} h={0.05} at={[1.12, 0.7, 1.445]} rot={[Math.PI / 2, 0, 0]} color="#4fbf5b" center shadow={false} />
          <Cyl r={0.12} h={0.05} at={[-1.12, 0.7, 1.445]} rot={[Math.PI / 2, 0, 0]} color="#d8463b" center shadow={false} />
        </Static>
        <group position={[0, 1.68, 0.63]}>
          <Many ref={digits} args={[GEO.box, mat('#7dff8a', 0.9), DIGITS.length * BARS.length]} frustumCulled={false} />
        </group>
        <group ref={roller} position={[0, 2.26, 0.29]}>
          <Static moving>
            <Cyl r={0.17} h={1.8} rot={[0, 0, Math.PI / 2]} color={dark} low center />
            {[-0.5, 0.5].map((x) => (
              <group key={x} position={[x, 0, 0]}>
                <Cyl r={0.22} h={0.2} rot={[0, 0, Math.PI / 2]} color="#e8573f" center />
                <Box size={[0.22, 0.09, 0.45]} at={[0, -0.045, 0]} color="#b53d2a" shadow={false} />
              </group>
            ))}
          </Static>
        </group>
        <group ref={waiting} position={[0, HOPPER.y, HOPPER.z]}>
          <group>
            <Static moving>
              <Box size={[NOTE.w, HOPPER.h, NOTE.d]} color={GREEN} />
              {edges.map((f) => (
                <Box key={f} size={[NOTE.w + 0.012, 0.03, NOTE.d + 0.012]} at={[0, HOPPER.h * f, 0]} color={PALE} shadow={false} />
              ))}
            </Static>
          </group>
          <group ref={waitingTop}>
            <Static moving>
              <NoteFace />
            </Static>
          </group>
        </group>
        <group ref={counted} position={[0, TRAY.y, TRAY.z]}>
          <group ref={countedPile}>
            <Static moving>
              <Box size={[NOTE.w, TRAY.h, NOTE.d]} color={GREEN} />
              {edges.map((f) => (
                <Box key={f} size={[NOTE.w + 0.012, 0.03, NOTE.d + 0.012]} at={[0, TRAY.h * f, 0]} color={PALE} shadow={false} />
              ))}
            </Static>
          </group>
          <group ref={countedTop}>
            <Static moving>
              <NoteFace />
            </Static>
          </group>
          <group ref={strap}>
            <Static moving>
              <Box size={[0.34, TRAY.h + 0.05, NOTE.d + 0.04]} color="#ffffff" />
            </Static>
          </group>
        </group>
        {/* the notes on the move, printed like the ones in the stacks */}
        {Array.from({ length: FLYING * 2 }, (_, i) => (
          <group
            key={i}
            ref={(g) => {
              flying.current[i] = g;
            }}
          >
            <Static moving>
              <Box size={[NOTE.w, 0.02, NOTE.d]} at={[0, -0.02, 0]} color={GREEN} />
              <NoteFace />
            </Static>
          </group>
        ))}
      </group>
    </group>
  );
}
