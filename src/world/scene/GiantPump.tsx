import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, ExtrudeGeometry, LatheGeometry, Shape, SphereGeometry, TubeGeometry, Vector2, Vector3, type Group } from 'three';
import { Bend, Box, Cyl, GEO, mat } from '../kit';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { NumberWheel, STEP, WHEELS } from './ElectricityMeter';
import { GroundShadow } from './GroundShadow';

/** The hose of the giant pump: out of its side, down in a loop beside it, and over to the nozzle, clear of the can. */
const PUMP_HOSE = new TubeGeometry(
  new CatmullRomCurve3([[0.16, 2.63, 0.1], [0.34, 2.63, 0.1], [0.5, 2.46, 0.12], [0.54, 1.6, 0.16], [0.62, 0.95, 0.2], [0.76, 0.95, 0.22], [0.84, 1.7, 0.22], [0.86, 2.6, 0.22], [0.94, 2.92, 0.22], [1.08, 3.0, 0.22]].map(([x, y, z]) => new Vector3(x, y, z))),
  90,
  0.085,
  14,
);
/** Where the drops fall, and the bottom of the spout they leave. */
const SPOUT = { x: 1.5, y: 2.5 };
/** A drop's height as it leaves the spout, its tip just inside, and once it is wholly inside the can. */
const DROP_FROM = SPOUT.y - 0.2;
const DROP_TO = 0.96;
/** The share of the time between drops that one spends falling. */
const DROP_FALL = 0.4;
/** The window the numbers roll in: its middle, its size, and how much smaller its wheels are than the electricity meter's. */
const WINDOW = { y: 2.51, w: 0.78, h: 0.27, scale: 0.66, wheels: 4 };
const round = (list: [number, number][], around: number) => new LatheGeometry(list.map(([r, y]) => new Vector2(r, y)), around);
const GLOBE = new SphereGeometry(0.5, 48, 28);
/** A falling drop, its tip up. */
const DROP = round([[0, -0.11], [0.05, -0.099], [0.09, -0.063], [0.11, -0.005], [0.1, 0.055], [0.066, 0.12], [0.03, 0.19], [0, 0.25]], 20);
/** The drop on its front: a flat badge with an eased edge. */
const BADGE = (() => {
  const [r, tip] = [0.24, 0.62];
  const s = new Shape();
  s.moveTo(0, tip);
  s.bezierCurveTo(0.06, tip - 0.16, r, 0.24, r, 0);
  s.absarc(0, 0, r, 0, -Math.PI, true);
  s.bezierCurveTo(-r, 0.24, -0.06, tip - 0.16, 0, tip);
  return new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 24 });
})();
/** The nozzle's body along x, from the hose to where the spout leaves it: a grip, then the valve. */
const NOZZLE = round([[0, 0], [0.09, 0], [0.095, 0.03], [0.08, 0.07], [0.08, 0.24], [0.11, 0.31], [0.125, 0.38], [0.105, 0.44], [0.06, 0.47], [0, 0.47]], 24).rotateZ(-Math.PI / 2);

/** Fuel: an old-fashioned petrol pump as tall as a house, with a glowing globe on top. Drops fall from its nozzle into a can and the numbers roll, faster when the district is busy. */
export function GiantPump() {
  const motion = useMotion();
  const drop = useRef<Group>(null);
  const reels = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const p = (motion.t * 0.55) % 1;
    // full size from the start, straight down through the hole in the can, which hides it
    if (drop.current) {
      const fall = p / DROP_FALL;
      drop.current.visible = fall < 1;
      drop.current.position.y = DROP_FROM - fall * fall * (DROP_FROM - DROP_TO);
    }
    // the last wheel turns steadily; each of the others moves on one while the wheel after it goes from 9 to 0
    let at = 1865 + motion.t * 0.9;
    for (let k = WINDOW.wheels - 1; k >= 0; k--) {
      const g = reels.current[k];
      if (g) g.rotation.x = -(at % 10) * STEP + 0.04;
      const over = at / 10;
      at = Math.floor(over) + Math.max(0, (over % 1) * 10 - 9);
    }
  });
  const cream = '#f6f1e4';
  const red = '#cf3b30';
  return (
    <group>
      {/* its base, so that its shadow meets it */}
      <GroundShadow geometry={GEO.box} at={[-0.45 * Math.SQRT1_2, 0.39, 0.45 * Math.SQRT1_2]} rot={[0, Math.PI / 4, 0]} scale={[1.6, 0.22, 1.15]} />
      <Static>
        <group rotation={[0, Math.PI / 4, 0]}>
          <group position={[-0.45, 0.28, 0]}>
            <Box size={[1.6, 0.22, 1.15]} color="#5b656d" rounded={0.06} />
            <Box size={[1.35, 1.35, 0.95]} at={[0, 0.22, 0]} color={red} rounded={0.08} />
            <Box size={[1.2, 1.35, 0.9]} at={[0, 1.5, 0]} color={cream} rounded={0.1} />
            <Box size={[1.42, 0.12, 1.02]} at={[0, 1.5, 0]} color="#e8b01c" rounded={0.05} />
            <Box size={[1.3, 0.16, 1.0]} at={[0, 2.79, 0]} color={red} rounded={0.07} />
            {/* the frame of the window the numbers roll in */}
            {[-1, 1].map((k) => (
              <group key={k}>
                <Box size={[WINDOW.w + 0.18, 0.09, 0.12]} at={[0, WINDOW.y - 0.28 + k * (WINDOW.h / 2 + 0.045) - 0.045, 0.47]} color="#5b656d" rounded={0.02} />
                <Box size={[0.09, WINDOW.h + 0.04, 0.11]} at={[k * (WINDOW.w / 2 + 0.045), WINDOW.y - 0.28 - WINDOW.h / 2 - 0.02, 0.47]} color="#5b656d" />
              </group>
            ))}
            <Box size={[WINDOW.w, WINDOW.h, 0.02]} at={[0, WINDOW.y - 0.28 - WINDOW.h / 2, 0.445]} color="#2a343a" shadow={false} />
            <Box size={[0.62, 0.1, 0.05]} at={[0, 1.8, 0.44]} color="#e8463a" rounded={0.02} shadow={false} />
            {/* a big drop on its front */}
            <mesh geometry={BADGE} material={mat(cream)} position={[0, 0.72, 0.47]} receiveShadow />
            <Cyl round r={0.2} h={0.16} at={[0, 2.94, 0]} color="#5b656d" />
            <mesh geometry={GLOBE} material={mat('#fff1b8', 0.55)} position={[0, 3.5, 0]} castShadow />
            <Cyl round r={0.515} h={0.1} at={[0, 3.45, 0]} color={red} shadow={false} />
          </group>
          <mesh geometry={PUMP_HOSE} material={mat('#2f363c')} castShadow />
          <Box size={[0.2, 0.3, 0.3]} at={[0.22, 2.48, 0.1]} color="#5b656d" rounded={0.04} />
        </group>
        {/* the nozzle, held in the air by its hose, over an open can */}
        <group rotation={[0, Math.PI / 4, 0]}>
          <group position={[0, 0, 0.22]}>
            <Cyl round r={0.105} h={0.1} at={[1.05, 3.0, 0]} rot={[0, 0, Math.PI / 2]} color="#5b656d" center />
            <mesh geometry={NOZZLE} material={mat('#e8b01c')} position={[1.0, 3.0, 0]} castShadow receiveShadow />
            {/* the trigger, and the guard round it */}
            <Bend path={[[1.13, 2.95, 0], [1.13, 2.8, 0], [1.18, 2.74, 0], [1.31, 2.74, 0], [1.37, 2.79, 0], [1.38, 2.92, 0]]} r={0.022} color="#5b656d" shadow />
            <Bend path={[[1.3, 2.94, 0], [1.26, 2.87, 0], [1.19, 2.82, 0]]} r={0.03} color="#2f363c" />
            <Bend path={[[1.4, 3.0, 0], [1.46, 2.98, 0], [SPOUT.x, 2.9, 0], [SPOUT.x, 2.78, 0], [SPOUT.x, SPOUT.y, 0]]} r={0.055} color="#aab2b8" sides={16} shadow />
          </group>
          <group position={[SPOUT.x - 0.06, 0.28, 0.22]}>
            <Box size={[0.7, 0.86, 0.42]} color="#5f8a3a" rounded={0.06} />
            <Box size={[0.5, 0.05, 0.03]} at={[0, 0.4, 0.21]} rot={[0, 0, 0.7]} color="#476a2a" shadow={false} />
            <Box size={[0.5, 0.05, 0.03]} at={[0, 0.4, 0.21]} rot={[0, 0, -0.7]} color="#476a2a" shadow={false} />
            <Cyl round r={0.17} h={0.12} at={[0.06, 0.86, 0]} color="#f2c230" />
            <Cyl round r={0.12} h={0.02} at={[0.06, 0.97, 0]} color="#3a2a16" shadow={false} />
          </group>
        </group>
      </Static>
      <group rotation={[0, Math.PI / 4, 0]}>
        <group position={[-0.45, WINDOW.y, 0.5 - WHEELS.r * WINDOW.scale]} scale={WINDOW.scale}>
          {Array.from({ length: WINDOW.wheels }, (_, i) => (
            <group
              key={i}
              position={[(i - (WINDOW.wheels - 1) / 2) * WHEELS.w, 0, 0]}
              ref={(el) => {
                reels.current[i] = el;
              }}
            >
              <Static moving>
                <NumberWheel color="#fbfaf5" ink="#1d2226" />
              </Static>
            </group>
          ))}
        </group>
        <group ref={drop} position={[SPOUT.x, DROP_FROM, 0.22]}>
          <Static moving single>
            <mesh geometry={DROP} material={mat('#f2a71c')} />
          </Static>
        </group>
      </group>
    </group>
  );
}
