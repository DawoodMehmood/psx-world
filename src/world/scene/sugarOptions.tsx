import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, CylinderGeometry, LatheGeometry, MeshStandardMaterial, Object3D, TorusGeometry, TubeGeometry, Vector2, Vector3, type Group, type InstancedMesh, type Mesh } from 'three';
import { Ball, Blob, Box, Cone, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { Many } from '../movers';
import { Worker } from '../agents';
import { wobble } from '../calm';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { blockRect, center, parkRect } from '../../config/layout';
import { ChaiCup } from './ChaiCup';

/*
 * Try-outs for the sugar park, to be compared on screen and then deleted but for the one chosen:
 * ?sugar=juice, ?sugar=jalebi, ?sugar=gur, ?sugar=tractor, or ?sugar=all (all five, chai cup too, on the empty block beside sugar).
 * Rough on purpose. Without the parameter the park has its chai cup.
 */

const FACING = Math.PI / 4;
const dummy = new Object3D();
const TINY = 0.0001;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const OPTIONS = { chai: ChaiCup, juice: JuicePress, jalebi: Jalebi, gur: GurMaker, tractor: TractorTrolley };
const chosen = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('sugar');

/** ?sugar=all stands them all, full size, on this empty block beside the sugar district, which is cleared of trees for it. */
export const SHOW_BLOCK: [number, number] | null = chosen === 'all' ? [2, 2] : null;
/** Two behind, three in front: [across the screen, toward the camera]. */
const SHOW_AT: [number, number][] = [
  [-9, 5],
  [0, 5],
  [9, 5],
  [-4.8, -7],
  [4.8, -7],
];

export function SugarLandmark({ color }: { color: string }) {
  const Option = OPTIONS[chosen as keyof typeof OPTIONS] ?? ChaiCup;
  if (!SHOW_BLOCK) return <Option color={color} />;
  const [bx, bz] = center(blockRect(SHOW_BLOCK));
  const [px, pz] = center(parkRect('sugar'));
  return (
    <>
      <ChaiCup color={color} />
      <group position={[bx - px, 0, bz - pz]} rotation={[0, FACING, 0]}>
        {Object.values(OPTIONS).map((Each, i) => (
          <group key={i} position={[SHOW_AT[i][0], 0, SHOW_AT[i][1]]} rotation={[0, -FACING, 0]}>
            <Each color={color} />
          </group>
        ))}
      </group>
    </>
  );
}

const WOOD = '#a8713f';
const WOOD_DARK = '#7e4f28';
const STEEL = '#c3ccd1';
const STEEL_DARK = '#66727a';
const GOLD = '#f2c230';

// ── the cane juice press ─────────────────────────────────────────────────────

const GLASS = new MeshStandardMaterial({ color: '#dff3fa', transparent: true, opacity: 0.38, depthWrite: false, roughness: 0.2, flatShading: true });
/** A tall glass mug: its wall outside, the juice inside, never at the brim. */
const MUG = { x: -0.45, y: 1.0, z: 1.0, h: 1.35, top: 0.66, foot: 0.52, full: 1.02 };
const TUMBLER = new CylinderGeometry(MUG.top, MUG.foot, MUG.h, 20, 1, true);
const JUICE = new CylinderGeometry(0.575, 0.46, MUG.full, 20);
const MUG_RIM = new TorusGeometry(MUG.top, 0.045, 8, 28).rotateX(Math.PI / 2);
const MUG_HANDLE = new TorusGeometry(0.34, 0.075, 8, 16, Math.PI).rotateZ(-Math.PI / 2);
const WHEEL = new TorusGeometry(1.25, 0.12, 8, 32);
const RING = new TorusGeometry(1, 0.09, 6, 20).rotateX(Math.PI / 2);
const JUICE_COLOR = '#a9c93f';
const PRESS = { x: -0.45, upper: 3.5, lower: 2.6, r: 0.44, z: -0.2 };
/** The cane lies in a tray at the height of the gap between the rollers: [deep, color]. */
const FEED = { y: 3.05, from: -2.75, to: PRESS.x - 0.1 };
const CANES: [number, string][] = [
  [-0.3, '#9cbb4c'],
  [0, '#8d6a86'],
  [0.3, '#b3cb62'],
];
const JOINT_GAP = 0.36;
const JOINTS = 7;

/** A giant cane press on its cart. Stalks slide down their tray into two rollers, each one shorter until it is gone and the next is laid in; the juice runs into a big glass mug, the crushed cane into a basket. */
function JuicePress({ color }: { color: string }) {
  const motion = useMotion();
  const upper = useRef<Group>(null);
  const lower = useRef<Group>(null);
  const canes = useRef<(Mesh | null)[]>([]);
  const joints = useRef<InstancedMesh>(null);
  const ring = useRef<Mesh>(null);
  useFrame(() => {
    const t = motion.t;
    if (upper.current) upper.current.rotation.z = t * 1.1;
    if (lower.current) lower.current.rotation.z = -t * 1.1;
    const m = joints.current;
    const long = FEED.to - FEED.from;
    CANES.forEach(([z], k) => {
      const p = (t * 0.13 + k / 3) % 1;
      // laid into the tray from just above, then drawn in from its far end
      const lay = Math.min(1, p / 0.08);
      const gone = Math.max(0, (p - 0.08) / 0.92) * long;
      const y = FEED.y + (1 - lay) * 0.35;
      const left = Math.max(0.01, long - gone);
      const c = canes.current[k];
      if (c) {
        c.position.set(FEED.to - left / 2, y, PRESS.z + z);
        c.scale.set(0.13 * lay + TINY, left, 0.13 * lay + TINY);
      }
      for (let i = 0; i < JOINTS; i++) {
        const x = FEED.from + 0.2 + i * JOINT_GAP + gone;
        dummy.position.set(x, y, PRESS.z + z);
        dummy.rotation.set(0, 0, Math.PI / 2);
        dummy.scale.set(x < FEED.to - 0.05 ? 0.15 * lay + TINY : TINY, 0.055, x < FEED.to - 0.05 ? 0.15 * lay + TINY : TINY);
        dummy.updateMatrix();
        m?.setMatrixAt(k * JOINTS + i, dummy.matrix);
      }
    });
    if (m) m.instanceMatrix.needsUpdate = true;
    // rings spreading where the juice lands
    if (ring.current) ring.current.scale.setScalar(0.12 + ((t * 0.9) % 1) * 0.36);
  });
  const level = MUG.y + 0.08 + MUG.full;
  const tray = (FEED.from + PRESS.x - 0.55) / 2;
  const wide = PRESS.x - 0.55 - FEED.from + 0.1;
  return (
    <group rotation={[0, FACING, 0]}>
      <Static>
        <Cyl r={2.7} h={0.16} color="#c9bda9" />
        <Cyl r={2.45} h={0.12} at={[0, 0.16, 0]} color="#e6dccb" />
        {/* the cart */}
        <Box size={[3.4, 0.5, 2.3]} at={[0.05, 0.4, 0.2]} color={color} />
        <Box size={[3.6, 0.12, 2.5]} at={[0.05, 0.88, 0.2]} color={WOOD} />
        {[-1.1, 1.2].map((x) => (
          <group key={x} position={[x, 0.8, 1.46]}>
            <Cyl r={0.56} h={0.12} rot={[Math.PI / 2, 0, 0]} color={WOOD_DARK} center />
            <Cyl r={0.42} h={0.14} rot={[Math.PI / 2, 0, 0]} color="#e9c877" center shadow={false} />
            {[0, 1, 2].map((i) => (
              <group key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
                <Box size={[0.86, 0.09, 0.04]} at={[0, -0.045, 0.07]} color={WOOD_DARK} shadow={false} />
              </group>
            ))}
            <Cyl r={0.12} h={0.2} rot={[Math.PI / 2, 0, 0]} color={WOOD_DARK} center shadow={false} />
          </group>
        ))}
        {/* the frame: a post on each side of the rollers, a cap over them, and the juice tray under them */}
        {[-0.68, 0.68].map((dx) => [-0.85, 0.4].map((z) => <Box key={`${dx}${z}`} size={[0.18, dx < 0 ? 1.75 : 1.65, 0.18]} at={[PRESS.x + dx, 1.0, z]} color={STEEL_DARK} />))}
        <Box size={[0.3, 3.35, 0.2]} at={[PRESS.x, 1.0, -0.98]} color={STEEL_DARK} />
        <Box size={[1.6, 0.14, 1.5]} at={[PRESS.x, 1.9, -0.2]} color={STEEL} />
        <Box size={[1.4, 0.03, 1.3]} at={[PRESS.x, 2.03, -0.2]} color={JUICE_COLOR} glow={0.1} shadow={false} />
        <Box size={[0.42, 0.12, 0.62]} at={[MUG.x, 1.88, 0.78]} color={STEEL} />
        <Box size={[0.3, 0.04, 0.62]} at={[MUG.x, 1.99, 0.79]} color={JUICE_COLOR} glow={0.1} shadow={false} />
        {/* the tray the cane lies in, on its legs */}
        <Box size={[wide, 0.08, 1.05]} at={[tray, FEED.y - 0.23, PRESS.z]} color={WOOD} />
        {[-0.52, 0.52].map((z) => (
          <Box key={z} size={[wide, 0.24, 0.07]} at={[tray, FEED.y - 0.23, PRESS.z + z]} color={WOOD_DARK} />
        ))}
        {[-2.35, -1.4].flatMap((x) => [-0.42, 0.42].map((z) => <Box key={`${x}${z}`} size={[0.12, FEED.y - 0.23 - (x < -2 ? 0.2 : 1.0), 0.12]} at={[x, x < -2 ? 0.2 : 1.0, PRESS.z + z]} color={WOOD_DARK} />))}
        {/* out the other side: a chute of crushed cane into a basket */}
        <Box size={[1.05, 0.07, 1.0]} at={[0.55, 2.62, PRESS.z]} rot={[0, 0, -0.5]} color={STEEL} />
        {CANES.map(([z], i) => (
          <Box key={z} size={[1.35, 0.05, 0.22]} at={[0.45 + i * 0.03, 2.72, PRESS.z + z]} rot={[0, 0, -0.5]} color={i % 2 ? '#dcc38c' : '#ead7a6'} />
        ))}
        <Cyl r={0.55} h={0.85} at={[1.25, 1.0, PRESS.z]} color="#b9824c" />
        {[0.12, 0.62].map((y) => (
          <Cyl key={y} r={0.575} h={0.12} at={[1.25, 1.0 + y, PRESS.z]} color={WOOD_DARK} shadow={false} />
        ))}
        <Blob size={[0.55, 0.34, 0.55]} at={[1.25, 1.88, PRESS.z]} color="#e6d09c" />
        {/* lemons */}
        {([[0.75, 1.2, 1.05], [1.12, 1.2, 1.2], [0.98, 1.2, 0.82], [0.94, 1.48, 1.03]] as Vec3[]).map((at, i) => (
          <Ball key={i} r={0.2} at={at} color="#f4d63c" />
        ))}
        {/* the mug: base, juice, froth, rim, handle, a slice of lemon and a straw */}
        <Cyl r={MUG.foot + 0.02} h={0.08} at={[MUG.x, MUG.y, MUG.z]} color="#eef6f8" />
        <mesh geometry={JUICE} material={mat(JUICE_COLOR, 0.12)} position={[MUG.x, MUG.y + 0.08 + MUG.full / 2, MUG.z]} castShadow />
        <Cyl r={0.565} h={0.05} at={[MUG.x, level - 0.03, MUG.z]} color="#d5e58c" shadow={false} />
        <mesh geometry={MUG_RIM} material={mat('#f4fbfd')} position={[MUG.x, MUG.y + MUG.h, MUG.z]} castShadow />
        <mesh geometry={MUG_HANDLE} material={mat('#e3f1f6')} position={[MUG.x + 0.6, MUG.y + 0.72, MUG.z]} scale={[1, 1.15, 1]} castShadow />
        <Cyl r={0.27} h={0.07} at={[MUG.x - 0.5, MUG.y + MUG.h + 0.06, MUG.z + 0.42]} rot={[Math.PI / 2, 0, 0.4]} color="#f4d63c" center />
        <Cyl r={0.2} h={0.08} at={[MUG.x - 0.5, MUG.y + MUG.h + 0.06, MUG.z + 0.42]} rot={[Math.PI / 2, 0, 0.4]} color="#fbf0a8" center shadow={false} />
        <Rope from={[MUG.x + 0.05, level - 0.1, MUG.z + 0.25]} to={[MUG.x + 0.5, level + 0.95, MUG.z + 0.35]} r={0.05} color="#e8463a" shadow />
        {/* the juice falling into it */}
        <Cyl r={0.075} h={2.0 - level + 0.05} at={[MUG.x, level - 0.02, MUG.z + 0.02]} color={JUICE_COLOR} glow={0.12} low shadow={false} />
      </Static>
      {[PRESS.upper, PRESS.lower].map((y, i) => (
        <group key={y} ref={i ? lower : upper} position={[PRESS.x, y, PRESS.z]}>
          <Static moving>
            <Cyl r={PRESS.r - 0.05} h={1.25} rot={[Math.PI / 2, 0, 0]} color="#8f9aa1" center />
            {Array.from({ length: 12 }, (_, k) => (
              <group key={k} rotation={[0, 0, (k * Math.PI) / 6]}>
                <Box size={[0.11, 0.08, 1.25]} at={[0, PRESS.r - 0.08, 0]} color="#dde3e6" shadow={false} />
              </group>
            ))}
            <Cyl r={0.2} h={1.36} rot={[Math.PI / 2, 0, 0]} color={GOLD} center />
            {i === 0 && (
              // the big wheel, behind the rollers so it hides nothing
              <group position={[0, 0, -1.05]}>
                <Cyl r={0.11} h={0.9} at={[0, 0, 0.4]} rot={[Math.PI / 2, 0, 0]} color={STEEL} center />
                <mesh geometry={WHEEL} material={mat('#e8463a')} castShadow />
                {[0, 1, 2].map((k) => (
                  <group key={k} rotation={[0, 0, (k * Math.PI) / 3]}>
                    <Box size={[0.13, 2.45, 0.1]} at={[0, -1.225, 0]} color="#e8463a" />
                  </group>
                ))}
              </group>
            )}
          </Static>
        </group>
      ))}
      {CANES.map(([z, paint], k) => (
        <mesh
          key={z}
          ref={(el) => {
            canes.current[k] = el;
          }}
          geometry={GEO.cylLow}
          material={mat(paint)}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        />
      ))}
      <Many ref={joints} args={[GEO.cylLow, mat('#d9dfa2'), JOINTS * CANES.length]} frustumCulled={false} />
      <mesh ref={ring} geometry={RING} material={mat('#eef5c0')} position={[MUG.x, level + 0.02, MUG.z]} />
      <mesh geometry={TUMBLER} material={GLASS} position={[MUG.x, MUG.y + MUG.h / 2, MUG.z]} />
    </group>
  );
}

// ── the jalebi ───────────────────────────────────────────────────────────────

const PAN = new CylinderGeometry(2.15, 1.35, 0.85, 30, 1, true);
const PAN_RIM = new TorusGeometry(2.13, 0.09, 8, 36).rotateX(Math.PI / 2);
const IRON = new MeshStandardMaterial({ color: '#40444a', flatShading: true, roughness: 0.6, side: 2 });
const OIL_Y = 1.42;
const TURNS = 3.25;
/** The spiral, from its middle out, wobbly as a hand draws it, with a last stroke back across. */
const SPIRAL = new CatmullRomCurve3([
  ...Array.from({ length: 60 }, (_, i) => {
    const f = i / 59;
    const a = f * TURNS * Math.PI * 2;
    const r = 0.12 + f * 1.12 + Math.sin(a * 2.3) * 0.045;
    return new Vector3(Math.cos(a) * r, Math.sin(a * 1.7) * 0.03, Math.sin(a) * r);
  }),
  new Vector3(-0.45, 0.17, 1.0),
  new Vector3(-0.2, 0.2, 0.35),
  new Vector3(0.05, 0.16, -0.35),
]);
const STEPS = 220;
const SIDES = 7;
const drawJalebi = () => new TubeGeometry(SPIRAL, STEPS, 0.125, SIDES);
const BATTER = '#f6b637';
const FRIED = '#f0821f';
const FRYING = 22;
const PLATE: Vec3 = [1.75, 0.3, 1.7];

/** A sweet-maker's iron pan of hot oil: a jalebi is drawn into it in one long spiral, fries, and hops onto the plate. */
function Jalebi({ color }: { color: string }) {
  const motion = useMotion();
  const drawn = useRef<Mesh>(null);
  const nozzle = useRef<Group>(null);
  const bubbles = useRef<InstancedMesh>(null);
  const [growing, whole] = useMemo(() => [drawJalebi(), drawJalebi()], []);
  const tip = useMemo(() => new Vector3(), []);
  const paint = useMemo(() => new MeshStandardMaterial({ color: BATTER, flatShading: true, roughness: 0.35 }), []);
  const [raw, done] = useMemo(() => [mat(BATTER).color.clone(), mat(FRIED).color.clone()], []);
  useFrame(() => {
    const t = motion.t;
    const p = (t * 0.075) % 1;
    const drawing = Math.min(1, p / 0.55);
    const hop = smooth(0.78, 0.95, p);
    const m = drawn.current;
    if (m) {
      growing.setDrawRange(0, Math.floor(drawing * STEPS) * SIDES * 6);
      paint.color.lerpColors(raw, done, smooth(0.45, 0.74, p));
      m.position.set(PLATE[0] * hop, OIL_Y + 0.08 + hop * (PLATE[1] + 0.45 - OIL_Y) + Math.sin(Math.PI * hop) * 2.0, PLATE[2] * hop);
      m.rotation.set(Math.sin(Math.PI * hop) * 0.9, hop * 2, 0);
      m.scale.setScalar(1 - hop * 0.38);
    }
    if (nozzle.current) {
      SPIRAL.getPointAt(drawing, tip);
      const away = smooth(0.55, 0.62, p) - smooth(0.96, 1, p);
      nozzle.current.position.set(tip.x - away * 1.1, OIL_Y + 0.2 + away * 1.0, tip.z - away * 1.3);
    }
    const b = bubbles.current;
    if (b) {
      for (let i = 0; i < FRYING; i++) {
        const q = (t * 0.7 + i * 0.618) % 1;
        const a = i * 2.4;
        const r = 0.35 + ((i * 0.37) % 1) * 1.45;
        dummy.position.set(Math.cos(a) * r, OIL_Y + 0.02, Math.sin(a) * r);
        dummy.scale.setScalar(Math.max(TINY, 0.11 * Math.sin(Math.PI * q) * (0.6 + motion.intensity * 0.5)));
        dummy.updateMatrix();
        b.setMatrixAt(i, dummy.matrix);
      }
      b.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group rotation={[0, FACING, 0]}>
      <Static>
        <Cyl r={2.35} h={0.16} color="#c9bda9" />
        {/* the brick stove and its fire */}
        <Cyl r={1.55} h={0.62} at={[0, 0.16, 0]} color="#b8694c" />
        <Box size={[0.9, 0.42, 0.1]} at={[-0.25, 0.2, 1.5]} color="#3a2c28" shadow={false} />
        {[-0.5, -0.25, 0].map((x, i) => (
          <Cone key={x} r={0.13} h={0.3 + (i % 2) * 0.1} at={[x, 0.2, 1.58]} color={i % 2 ? '#ffd23f' : '#ff8a2a'} />
        ))}
        <mesh geometry={PAN} material={IRON} position={[0, 1.16, 0]} castShadow receiveShadow />
        <mesh geometry={PAN_RIM} material={IRON} position={[0, 1.58, 0]} castShadow />
        <Cyl r={1.95} h={0.04} at={[0, OIL_Y - 0.04, 0]} color="#e8b64a" shadow={false} />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 2.2, 1.6, 0]} rotation={[0, 0, s * 0.3]}>
            <Rope from={[0, 0, -0.35]} to={[s * 0.3, 0.05, -0.3]} r={0.07} color="#40444a" shadow />
            <Rope from={[s * 0.3, 0.05, -0.3]} to={[s * 0.3, 0.05, 0.3]} r={0.07} color="#40444a" shadow />
            <Rope from={[s * 0.3, 0.05, 0.3]} to={[0, 0, 0.35]} r={0.07} color="#40444a" shadow />
          </group>
        ))}
        {/* the plate with the finished ones */}
        <Cyl r={1.0} h={0.08} at={[PLATE[0], 0.08, PLATE[2]]} color={color} />
        <Cyl r={0.92} h={0.05} at={[PLATE[0], 0.14, PLATE[2]]} color="#fdfaf2" shadow={false} />
        {[0, 1, 2].map((i) => (
          <mesh key={i} geometry={whole} material={mat(FRIED)} position={[PLATE[0] + (i - 1) * 0.07, 0.3 + i * 0.19, PLATE[2]]} rotation={[0.05 * (i - 1), i * 2.1, 0.06]} scale={0.62} castShadow receiveShadow />
        ))}
      </Static>
      <mesh ref={drawn} geometry={growing} material={paint} castShadow />
      {/* the cloth bag the batter is squeezed from */}
      <group ref={nozzle}>
        <Static moving>
          <group rotation={[-0.25, 0, -0.25]}>
            <Cone r={0.12} h={0.34} at={[0, -0.05, 0]} rot={[Math.PI, 0, 0]} color={STEEL} />
            <Cone r={0.52} h={1.15} at={[0, 0.2, 0]} rot={[Math.PI, 0, 0]} color="#fbf6e8" />
            <Cyl r={0.2} h={0.16} at={[0, 1.33, 0]} color={color} low />
            <Blob size={[0.52, 0.24, 0.52]} at={[0, 1.32, 0]} color="#fbf6e8" />
            <Cone r={0.26} h={0.4} at={[0, 1.44, 0]} rot={[Math.PI, 0, 0]} color="#efe5cd" />
          </group>
        </Static>
      </group>
      <Many ref={bubbles} args={[GEO.blob, mat('#ffe3a0'), FRYING]} frustumCulled={false} />
    </group>
  );
}

// ── the tractor and its trolley ──────────────────────────────────────────────

const TRACK_R = 2.6;
/** How far behind the tractor the trolley comes, as an angle round the track. */
const BEHIND = 0.92;
const CANE_COLORS = ['#9cbb4c', '#b3cb62', '#7f9f3c', '#8d6a86'];
const LAYERS = [7, 8, 9, 9, 8, 6, 4];
const TYRE = '#2c2c34';
/** [along, radius, half the axle] of each pair of wheels: the tractor's, then the trolley's. */
const AXLES: [number, number, number][][] = [
  [
    [-0.42, 0.56, 0.5],
    [0.68, 0.33, 0.42],
  ],
  [
    [-0.55, 0.34, 0.52],
    [0.45, 0.34, 0.52],
  ],
];
const PUFFS = 6;

function Wheels({ axles, turning }: { axles: [number, number, number][]; turning: (g: Group | null, r: number, key: string) => void }) {
  return (
    <>
      {axles.flatMap(([x, r, half]) =>
        [-1, 1].map((side) => (
          <group key={`${x}${side}`} position={[x, r, side * half]} ref={(g) => turning(g, r, `${x}${side}`)}>
            <Static moving>
              <Cyl r={r} h={0.24} rot={[Math.PI / 2, 0, 0]} color={TYRE} center />
              <Cyl r={r * 0.58} h={0.27} rot={[Math.PI / 2, 0, 0]} color={GOLD} center shadow={false} />
              <Cyl r={r * 0.2} h={0.31} rot={[Math.PI / 2, 0, 0]} color="#ffffff" center shadow={false} />
              {/* the treads and spokes that show it rolling */}
              {Array.from({ length: 8 }, (_, i) => (
                <group key={i} rotation={[0, 0, (i * Math.PI) / 4]}>
                  <Box size={[0.09, 0.07, 0.25]} at={[0, r - 0.03, 0]} color="#454550" shadow={false} />
                </group>
              ))}
              {[0, 1].map((i) => (
                <Box key={i} size={[r * 1.05, 0.07, 0.29]} rot={[0, 0, (i * Math.PI) / 2]} color="#e8463a" shadow={false} />
              ))}
            </Static>
          </group>
        )),
      )}
    </>
  );
}

/** A tractor hauls a trolley of cane, loaded as high as they really are, round a dirt track with a patch of cane in the middle. */
function TractorTrolley({ color }: { color: string }) {
  const motion = useMotion();
  const tractor = useRef<Group>(null);
  const trolley = useRef<Group>(null);
  const load = useRef<Group>(null);
  const wheels = useRef(new Map<string, { g: Group; r: number }>());
  const smoke = useRef<InstancedMesh>(null);
  const keep = (who: string) => (g: Group | null, r: number, key: string) => {
    if (g) wheels.current.set(who + key, { g, r });
    else wheels.current.delete(who + key);
  };
  useFrame(() => {
    const t = motion.t;
    const a = t * 0.24;
    const place = (g: Group | null, angle: number, bounce: number) => {
      if (!g) return;
      g.position.set(Math.cos(angle) * TRACK_R, 0.22 + Math.abs(wobble(bounce)) * 0.03, Math.sin(angle) * TRACK_R);
      g.rotation.set(0, -angle - Math.PI / 2, 0);
    };
    place(tractor.current, a, Math.sin(t * 5));
    place(trolley.current, a - BEHIND, Math.sin(t * 4 + 1));
    // the load leans from side to side, never quite falling
    if (load.current) load.current.rotation.x = wobble(Math.sin(t * 2.1)) * 0.045;
    wheels.current.forEach(({ g, r }) => {
      g.rotation.z = (-a * TRACK_R) / r;
    });
    const m = smoke.current;
    if (m) {
      for (let i = 0; i < PUFFS; i++) {
        const q = (t * 0.45 + i / PUFFS) % 1;
        // each puff stays where the tractor was when it left the pipe
        const then = a - (q / 0.45) * 0.24 + 0.2;
        dummy.position.set(Math.cos(then) * TRACK_R, 1.75 + q * 1.1, Math.sin(then) * TRACK_R);
        dummy.rotation.set(i, q * 2, 0);
        dummy.scale.setScalar(Math.max(TINY, (0.07 + q * 0.16) * Math.sin(Math.PI * Math.min(1, q + 0.1))));
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group rotation={[0, FACING, 0]}>
      <Static>
        <Cyl r={3.45} h={0.14} color="#b99462" />
        <Cyl r={3.35} h={0.04} at={[0, 0.14, 0]} color="#cda873" shadow={false} />
        {[TRACK_R + 0.5, TRACK_R - 0.5].flatMap((r) =>
          Array.from({ length: 28 }, (_, i) => {
            const a = (i / 28) * Math.PI * 2;
            return <Box key={`${r}${i}`} size={[0.17, 0.015, r * 0.235]} at={[Math.cos(a) * r, 0.178, Math.sin(a) * r]} rot={[0, -a, 0]} color="#b08a5a" shadow={false} />;
          }),
        )}
        {/* the patch of cane it goes round */}
        <Cyl r={1.5} h={0.1} at={[0, 0.14, 0]} color="#8f6438" />
        {Array.from({ length: 19 }, (_, i) => {
          const [a, r] = [i * 2.4, 0.29 * Math.sqrt(i)];
          const h = 0.95 + (i % 4) * 0.1;
          return (
            <group key={i} position={[Math.cos(a) * r, 0.22, Math.sin(a) * r]} rotation={[0, i, 0]}>
              <Cyl r={0.06} h={h} color={CANE_COLORS[i % 4]} low />
              {[0, 1, 2, 3].map((k) => (
                <group key={k} position={[0, h * (k < 2 ? 0.6 : 0.95), 0]} rotation={[0, k * 1.9, 0]}>
                  <Box size={[0.13, 0.34, 0.03]} at={[0.06, 0, 0]} rot={[0, 0, -0.42]} color={k % 2 ? '#5fa83c' : '#7cc04c'} shadow={false} />
                  <Box size={[0.27, 0.03, 0.12]} at={[0.3, 0.26, 0]} rot={[0, 0, -0.35]} color={k % 2 ? '#5fa83c' : '#7cc04c'} />
                </group>
              ))}
            </group>
          );
        })}
      </Static>
      <group ref={tractor}>
        <Static moving>
          <Box size={[1.15, 0.42, 0.44]} at={[0.42, 0.56, 0]} color={color} rounded={0.06} />
          <Box size={[0.06, 0.34, 0.36]} at={[1.01, 0.58, 0]} color={TYRE} shadow={false} />
          {[-0.15, 0.15].map((z) => (
            <Ball key={z} r={0.07} at={[1.03, 0.86, z]} color="#fff3c4" glow={0.4} shadow={false} />
          ))}
          <Box size={[0.75, 0.3, 0.5]} at={[-0.42, 0.44, 0]} color="#454e56" />
          {[-1, 1].map((z) => (
            <Box key={z} size={[0.95, 0.08, 0.32]} at={[-0.42, 1.14, z * 0.5]} color={color} />
          ))}
          <Box size={[0.34, 0.1, 0.4]} at={[-0.5, 0.84, 0]} color={TYRE} />
          <Rope from={[0.0, 0.95, 0]} to={[-0.18, 1.25, 0]} r={0.03} color={TYRE} />
          <Cyl r={0.17} h={0.04} at={[-0.18, 1.25, 0]} rot={[0, 0, 0.55]} color={TYRE} center low />
          <Cyl r={0.055} h={0.72} at={[0.62, 0.96, 0]} color="#454e56" low />
          {/* the sunshade every village tractor has */}
          {[-0.36, 0.36].map((z) => (
            <Box key={z} size={[0.05, 0.95, 0.05]} at={[-0.82, 1.1, z]} color={TYRE} />
          ))}
          <Box size={[0.95, 0.07, 1.0]} at={[-0.48, 2.03, 0]} color={GOLD} />
          <Box size={[0.97, 0.03, 0.3]} at={[-0.48, 2.09, 0]} color={color} shadow={false} />
          {/* the drawbar */}
          <Box size={[0.55, 0.08, 0.1]} at={[-1.05, 0.42, 0]} color="#454e56" />
        </Static>
        <group position={[-0.42, 0.78, 0]} rotation={[0, Math.PI / 2, 0]} scale={1.25}>
          <Worker helmet="#ffffff" />
        </group>
        <Wheels axles={AXLES[0]} turning={keep('tractor')} />
      </group>
      <group ref={trolley}>
        <Static moving>
          <Box size={[1.95, 0.14, 0.92]} at={[0, 0.66, 0]} color={WOOD_DARK} />
          {/* painted boards */}
          {[-1, 1].map((z) => (
            <group key={z}>
              <Box size={[1.95, 0.36, 0.07]} at={[0, 0.8, z * 0.46]} color={color} />
              {[-0.72, -0.24, 0.24, 0.72].map((x, i) => (
                <group key={x} position={[x, 0.98, z * 0.5]} rotation={[0, 0, Math.PI / 4]}>
                  <Box size={[0.2, 0.2, 0.02]} at={[0, -0.1, 0]} color={['#ffd23f', '#35b3ad', '#ffffff', '#7cc04c'][i]} shadow={false} />
                </group>
              ))}
              {[-0.9, -0.3, 0.3, 0.9].map((x) => (
                <Box key={x} size={[0.07, 1.25, 0.07]} at={[x, 0.8, z * 0.52]} color={GOLD} />
              ))}
            </group>
          ))}
          <Box size={[0.75, 0.08, 0.1]} at={[1.2, 0.42, 0]} rot={[0, 0, 0.12]} color="#454e56" />
        </Static>
        <group ref={load} position={[0, 0.8, 0]}>
          <Static moving>
            {LAYERS.flatMap((n, y) =>
              Array.from({ length: n }, (_, i) => {
                const k = i * 7 + y * 5;
                return <Cyl key={`${y}${i}`} r={0.088} h={2.15 + (k % 5) * 0.12} at={[((k % 4) - 1.5) * 0.09, 0.1 + y * 0.155, (i - (n - 1) / 2) * (y < 2 ? 0.115 : 0.168)]} rot={[0, 0, Math.PI / 2]} color={CANE_COLORS[k % 4]} low center shadow={y === 6 || i === 0 || i === n - 1} />;
              }),
            )}
            {[-0.55, 0.55].map((x) => (
              <group key={x}>
                <Rope from={[x, 1.13, -0.34]} to={[x, 1.13, 0.34]} r={0.03} color="#e6d3a2" />
                {[-1, 1].map((z) => (
                  <Rope key={z} from={[x, 1.13, z * 0.34]} to={[x, 0.5, z * 0.78]} r={0.03} color="#e6d3a2" />
                ))}
              </group>
            ))}
          </Static>
        </group>
        <Wheels axles={AXLES[1]} turning={keep('trolley')} />
      </group>
      <Many ref={smoke} args={[GEO.blob, mat('#8d8a86'), PUFFS]} frustumCulled={false} />
    </group>
  );
}

// ── the gur maker ────────────────────────────────────────────────────────────

const GUR_PAN = new CylinderGeometry(1.95, 1.6, 0.42, 32, 1, true);
const GUR_RIM = new TorusGeometry(1.95, 0.075, 8, 36).rotateX(Math.PI / 2);
const GUR_Y = 1.3;
const GUR = '#d08a2c';
const GUR_DARK = '#b87322';
const GUR_BUBBLES = 24;
const GUR_STEAM = 8;
const SKIN = '#a8714a';
const SHIRT = '#f6f1e4';
/** Where the man stands, and the height of his hips, which his body turns on. */
const MAN: Vec3 = [0.15, 0.5, -2.85];
const HIPS = 0.95;
const FLAMES = 7;
const SPARKS = 9;
/** A tongue of flame, one unit tall from its foot: round low down, drawn to a point. */
const FLAME = new LatheGeometry(
  [[0, 0], [0.7, 0.06], [1, 0.24], [0.82, 0.46], [0.42, 0.74], [0, 1]].map(([x, y]) => new Vector2(x, y)),
  8,
);

/** A gur maker: a man in a turban stirs cane juice in a wide iron pan until it thickens to gur, which is cut into blocks and stacked beside it. */
function GurMaker({ color }: { color: string }) {
  const motion = useMotion();
  const body = useRef<Group>(null);
  const flames = useRef<InstancedMesh>(null);
  const hearts = useRef<InstancedMesh>(null);
  const sparks = useRef<InstancedMesh>(null);
  const bubbles = useRef<InstancedMesh>(null);
  const steam = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    // he sweeps the paddle from side to side, leaning into it and back, so its end goes round
    if (body.current) body.current.rotation.set(0.05 + Math.cos(t * 1.1) * 0.035, Math.sin(t * 1.1) * 0.32, 0);
    [flames.current, hearts.current].forEach((f, layer) => {
      if (!f) return;
      for (let i = 0; i < FLAMES; i++) {
        const across = i / (FLAMES - 1) - 0.5;
        // tallest in the middle, each licking up and swaying in its own time
        const lick = wobble(Math.sin(t * (6 + (i % 3)) + i * 2.1)) * 0.16 + wobble(Math.sin(t * 11 + i * 1.3)) * 0.07;
        const tall = (0.88 - Math.abs(across) * 0.55 + lick) * (layer ? 0.58 : 1);
        dummy.position.set(across * 1.3, 0.3, 2.05 + (i % 2) * 0.12 + layer * 0.13);
        dummy.rotation.set(0.12, i, wobble(Math.sin(t * 4 + i * 1.7)) * 0.16);
        dummy.scale.set(layer ? 0.13 : 0.21, tall, layer ? 0.1 : 0.17);
        dummy.updateMatrix();
        f.setMatrixAt(i, dummy.matrix);
      }
      f.instanceMatrix.needsUpdate = true;
    });
    const sp = sparks.current;
    if (sp) {
      for (let i = 0; i < SPARKS; i++) {
        const q = (t * 0.55 + i * 0.618) % 1;
        dummy.position.set(Math.sin(i * 2.7) * 0.6 + Math.sin(q * 5 + i) * 0.12, 0.7 + q * 1.1, 2.3 + q * 0.35);
        dummy.rotation.set(i, q * 4, 0);
        dummy.scale.setScalar(Math.max(TINY, 0.045 * Math.sin(Math.PI * q)));
        dummy.updateMatrix();
        sp.setMatrixAt(i, dummy.matrix);
      }
      sp.instanceMatrix.needsUpdate = true;
    }
    const b = bubbles.current;
    if (b) {
      for (let i = 0; i < GUR_BUBBLES; i++) {
        const q = (t * 0.4 + i * 0.618) % 1;
        const a = i * 2.4;
        const r = 1.7 * Math.sqrt((i + 0.5) / GUR_BUBBLES);
        dummy.position.set(Math.cos(a) * r, GUR_Y, Math.sin(a) * r);
        dummy.rotation.set(0, 0, 0);
        const size = Math.max(TINY, 0.17 * Math.sin(Math.PI * q) * (0.6 + motion.intensity * 0.5));
        dummy.scale.set(size, size * 0.6, size);
        dummy.updateMatrix();
        b.setMatrixAt(i, dummy.matrix);
      }
      b.instanceMatrix.needsUpdate = true;
    }
    const m = steam.current;
    if (m) {
      const amount = 0.5 + motion.intensity * 0.6;
      for (let i = 0; i < GUR_STEAM; i++) {
        const q = (t * 0.12 + i / GUR_STEAM) % 1;
        dummy.position.set(Math.sin(i * 2.4) * 1.2 + q * 0.3, GUR_Y + 0.2 + q * 1.9 * amount, Math.cos(i * 2.4) * 0.9 - q * 0.3);
        dummy.rotation.set(i, q * 2, 0);
        dummy.scale.setScalar(Math.max(TINY, (0.11 + q * 0.22) * amount * Math.sin(Math.PI * Math.min(1, 0.08 + q * 0.92))));
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group rotation={[0, FACING, 0]} scale={0.84}>
      <Static>
        <Cyl r={3.85} h={0.14} color="#cdb892" />
        {/* the clay furnace, burning crushed cane */}
        <Cyl r={1.72} h={0.92} at={[0, 0.14, 0]} color="#b98255" />
        <Cyl r={1.78} h={0.12} at={[0, 0.96, 0]} color="#a8714a" />
        {[-0.92, 0.92].map((x) => (
          <Box key={x} size={[0.24, 0.86, 0.7]} at={[x, 0.14, 1.75]} color="#8f5c3a" />
        ))}
        <Box size={[2.08, 0.16, 0.5]} at={[0, 0.96, 1.65]} color="#8f5c3a" />
        <Box size={[1.62, 0.82, 0.3]} at={[0, 0.14, 1.62]} color="#3a1a10" shadow={false} />
        <Box size={[1.6, 0.12, 0.85]} at={[0, 0.14, 1.95]} color="#5b4a42" />
        {Array.from({ length: 11 }, (_, i) => (
          <Blob key={i} size={[0.13, 0.09, 0.12]} at={[-0.66 + i * 0.132, 0.29, 1.95 + (i % 3) * 0.13]} color={i % 2 ? '#ff5a1c' : '#ffb02e'} glow={0.9} shadow={false} />
        ))}
        {[-0.45, 0.02, 0.48].map((x, i) => (
          <Rope key={x} from={[x, 0.4, 1.85]} to={[x + (i - 1) * 0.22, 0.24, 2.72]} r={0.09} color={i % 2 ? WOOD : WOOD_DARK} shadow />
        ))}
        <mesh geometry={GUR_PAN} material={IRON} position={[0, 1.24, 0]} castShadow receiveShadow />
        <mesh geometry={GUR_RIM} material={IRON} position={[0, 1.45, 0]} castShadow />
        <Cyl r={1.84} h={0.04} at={[0, GUR_Y - 0.04, 0]} color={GUR} glow={0.08} shadow={false} />
        {/* crushed cane for the fire */}
        <Blob size={[0.55, 0.42, 0.45]} at={[-2.6, 0.32, 1.5]} color="#dcc38c" />
        {[0, 1, 2, 3, 4].map((i) => (
          <Box key={i} size={[0.5, 0.05, 0.08]} at={[-2.5 + (i % 3) * 0.16, 0.18 + i * 0.1, 1.75 + (i % 2) * 0.1]} rot={[0, i * 0.9, 0.2]} color={i % 2 ? '#efdcae' : '#c9ae72'} shadow={false} />
        ))}
        {/* blocks of gur on a low table of their own, clear of the stove */}
        <group position={[2.68, 0.14, 1.15]}>
          <Box size={[1.45, 0.1, 1.15]} at={[0, 0.36, 0]} color={WOOD} />
          {[-0.6, 0.6].flatMap((x) => [-0.45, 0.45].map((z) => <Box key={`${x}${z}`} size={[0.13, 0.36, 0.13]} at={[x, 0, z]} color={WOOD_DARK} />))}
          <Box size={[1.3, 0.03, 1.19]} at={[0, 0.46, 0]} color={color} shadow={false} />
          <Box size={[1.16, 0.035, 1.21]} at={[0, 0.46, 0]} color="#fdfaf2" shadow={false} />
          {[0, 1, 2].flatMap((y) =>
            Array.from({ length: 3 - y }, (_, i) =>
              Array.from({ length: y < 2 ? 2 : 1 }, (_, k) => (
                <Box key={`${y}${i}${k}`} size={[0.35, 0.29, 0.35]} at={[(i - (2 - y) / 2) * 0.39, 0.495 + y * 0.29, (y < 2 ? k - 0.5 : 0) * 0.4]} rot={[0, ((i * 3 + k + y) % 3) * 0.08 - 0.08, 0]} color={(i + k + y) % 2 ? GUR : GUR_DARK} rounded={0.05} />
              )),
            ),
          )}
        </group>
        {/* the step he stands on, and his legs */}
        <Box size={[1.1, MAN[1] - 0.14, 0.8]} at={[MAN[0], 0.14, MAN[2]]} color="#b98255" />
        {[-0.2, 0.2].map((x) => (
          <group key={x} position={[MAN[0] + x, MAN[1], MAN[2]]}>
            <Cyl r={0.18} h={HIPS} at={[0, 0.06, 0]} color={SHIRT} low />
            <Box size={[0.24, 0.12, 0.42]} at={[0, 0, 0.08]} color="#7e4f28" />
          </group>
        ))}
      </Static>
      <group position={[MAN[0], MAN[1] + HIPS, MAN[2]]}>
        <group ref={body}>
          <Static moving>
            <Cyl r={0.42} h={0.5} at={[0, -0.32, 0]} color={SHIRT} />
            <Cyl r={0.38} h={0.85} at={[0, 0.1, 0]} color={SHIRT} />
            <Box size={[0.56, 0.6, 0.12]} at={[0, 0.28, 0.32]} color={color} rounded={0.05} />
            {/* the head, a big moustache and a turban */}
            <Ball r={0.33} at={[0, 1.28, 0.03]} color={SKIN} />
            <Ball r={0.07} at={[0, 1.25, 0.36]} color={SKIN} shadow={false} />
            {[-1, 1].map((x) => (
              <group key={x}>
                <Box size={[0.2, 0.08, 0.08]} at={[x * 0.1, 1.12, 0.33]} rot={[0, 0, x * 0.35]} color="#3a2c28" shadow={false} />
                <Ball r={0.04} at={[x * 0.12, 1.35, 0.32]} color="#26262c" shadow={false} />
                {/* arms down to the paddle */}
                <Rope from={[x * 0.38, 0.8, 0.05]} to={[x * 0.42, 0.5, 0.5]} r={0.12} color={SHIRT} shadow />
                <Rope from={[x * 0.42, 0.5, 0.5]} to={[x * 0.05, x > 0 ? 0.55 : 0.73, x > 0 ? 1.0 : 0.72]} r={0.09} color={SKIN} shadow />
                <Ball r={0.13} at={[x * 0.04, x > 0 ? 0.55 : 0.73, x > 0 ? 1.0 : 0.72]} color={SKIN} />
              </group>
            ))}
            <Cyl r={0.37} h={0.15} at={[0, 1.42, 0]} rot={[0.1, 0, 0.12]} color="#e8a02a" />
            <Cyl r={0.34} h={0.14} at={[0, 1.54, 0]} rot={[0.05, 0, -0.14]} color="#f2b844" />
            <Blob size={[0.24, 0.15, 0.24]} at={[0, 1.7, 0]} color="#e8a02a" />
            {/* the paddle, its blade in the gur */}
            <Rope from={[0, 0.84, 0.6]} to={[0, -0.02, 2.02]} r={0.06} color={WOOD} shadow />
            <group position={[0, 0.02, 2.02]} rotation={[-0.6, 0, 0]}>
              <Box size={[0.5, 0.42, 0.08]} at={[0, -0.24, 0]} color={WOOD_DARK} />
            </group>
          </Static>
        </group>
      </group>
      <Many ref={flames} args={[FLAME, mat('#ff6a1f', 0.85), FLAMES]} frustumCulled={false} />
      <Many ref={hearts} args={[FLAME, mat('#ffd23f', 0.95), FLAMES]} frustumCulled={false} />
      <Many ref={sparks} args={[GEO.blob, mat('#ffc23a', 1), SPARKS]} frustumCulled={false} />
      <Many ref={bubbles} args={[GEO.blob, mat('#f0b558'), GUR_BUBBLES]} frustumCulled={false} />
      <Many ref={steam} args={[GEO.blob, mat('#ffffff'), GUR_STEAM]} frustumCulled={false} />
    </group>
  );
}
