import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, ConeGeometry, CylinderGeometry, MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type Group, type InstancedMesh, type Mesh } from 'three';
import { Ball, Blob, Box, Cone, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { Many } from '../movers';
import { Worker } from '../agents';
import { wobble } from '../calm';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { ChaiCup } from './ChaiCup';

/*
 * Try-outs for the sugar park, to be compared on screen and then deleted but for the one chosen:
 * ?sugar=juice, ?sugar=heap, ?sugar=jalebi, ?sugar=tractor, or ?sugar=all (four in a row with the chai cup, and the tractor behind them).
 * Rough on purpose. Without the parameter the park has its chai cup.
 */

const FACING = Math.PI / 4;
const dummy = new Object3D();
const TINY = 0.0001;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const OPTIONS = { chai: ChaiCup, juice: JuicePress, heap: SugarHeap, jalebi: Jalebi, tractor: TractorTrolley };
const chosen = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('sugar');

/** The row needs the park's lamps out of the way. */
export const COMPARING = chosen === 'all';

export function SugarLandmark({ color }: { color: string }) {
  if (chosen === 'all')
    return (
      <group rotation={[0, FACING, 0]}>
        {Object.values(OPTIONS).map((Option, i) => (
          <group key={i} position={i === 4 ? [0, 0, -3.5] : [(i - 1.5) * 4.1, 0, 1.4]} rotation={[0, -FACING, 0]} scale={0.62}>
            <Option color={color} />
          </group>
        ))}
      </group>
    );
  const Option = OPTIONS[chosen as keyof typeof OPTIONS] ?? ChaiCup;
  return <Option color={color} />;
}

const WOOD = '#a8713f';
const WOOD_DARK = '#7e4f28';
const STEEL = '#c3ccd1';
const STEEL_DARK = '#66727a';
const GOLD = '#f2c230';
const SUGAR = '#ffffff';

function Plinth() {
  return (
    <>
      <Cyl r={2.35} h={0.16} color="#c9bda9" />
      <Cyl r={2.1} h={0.12} at={[0, 0.16, 0]} color="#e6dccb" />
    </>
  );
}

// ── the cane juice press ─────────────────────────────────────────────────────

const GLASS = new MeshStandardMaterial({ color: '#e6f6fa', transparent: true, opacity: 0.32, depthWrite: false, roughness: 0.3, flatShading: true });
const TUMBLER = new CylinderGeometry(0.62, 0.48, 1, 22, 1, true);
const JUICE = new CylinderGeometry(0.58, 0.45, 1, 22);
const WHEEL = new TorusGeometry(0.95, 0.1, 8, 28);
const JUICE_COLOR = '#a9c93f';
const PRESS = { x: -0.35, upper: 3.35, lower: 2.45, r: 0.42, z: -0.35 };
const CUP = { x: PRESS.x, y: 0.98, z: 0.85, h: 1.15 };
const JOINTS = 7;
const CANES = [-0.28, 0, 0.28];

/** A giant cane press on its cart: stalks are drawn in between two rollers, the glass fills, is drunk through its straw, and fills again. */
function JuicePress({ color }: { color: string }) {
  const motion = useMotion();
  const upper = useRef<Group>(null);
  const lower = useRef<Group>(null);
  const joints = useRef<InstancedMesh>(null);
  const juice = useRef<Mesh>(null);
  const stream = useRef<Mesh>(null);
  useFrame(() => {
    const t = motion.t;
    if (upper.current) upper.current.rotation.z = t * 1.2;
    if (lower.current) lower.current.rotation.z = -t * 1.2;
    const m = joints.current;
    if (m) {
      CANES.forEach((z, k) => {
        for (let i = 0; i < JOINTS; i++) {
          const p = (t * 0.2 + i / JOINTS + k * 0.05) % 1;
          dummy.position.set(-2.75 + p * 2.4, 2.9, PRESS.z + z);
          dummy.rotation.set(0, 0, Math.PI / 2);
          dummy.scale.set(0.145, 0.06, 0.145);
          dummy.updateMatrix();
          m.setMatrixAt(k * JOINTS + i, dummy.matrix);
        }
      });
      m.instanceMatrix.needsUpdate = true;
    }
    const p = (t * 0.09) % 1;
    const level = 0.08 + 0.84 * (p < 0.72 ? p / 0.72 : 1 - smooth(0.78, 1, p));
    if (juice.current) {
      juice.current.scale.set(1, CUP.h * level, 1);
      juice.current.position.y = CUP.y + 0.03 + (CUP.h * level) / 2;
    }
    if (stream.current) {
      const top = 2.42;
      const bottom = CUP.y + CUP.h * level;
      stream.current.scale.set(p < 0.72 ? 0.07 : TINY, top - bottom, p < 0.72 ? 0.07 : TINY);
      stream.current.position.y = (top + bottom) / 2;
    }
  });
  return (
    <group rotation={[0, FACING, 0]}>
      <Static>
        <Plinth />
        {/* the cart */}
        <Box size={[3.5, 0.5, 2.1]} at={[0, 0.42, 0.1]} color={color} />
        <Box size={[3.7, 0.12, 2.3]} at={[0, 0.88, 0.1]} color={WOOD} />
        {[-1.05, 1.05].map((x) => (
          <group key={x} position={[x, 0.78, 1.24]}>
            <Cyl r={0.56} h={0.12} rot={[Math.PI / 2, 0, 0]} color={WOOD_DARK} center />
            <Cyl r={0.42} h={0.14} rot={[Math.PI / 2, 0, 0]} color="#e9c877" center shadow={false} />
            {[0, 1, 2].map((i) => (
              <Box key={i} size={[0.86, 0.09, 0.04]} at={[0, -0.045 + 0.045, 0.07]} rot={[0, 0, (i * Math.PI) / 3]} color={WOOD_DARK} shadow={false} />
            ))}
            <Cyl r={0.12} h={0.2} rot={[Math.PI / 2, 0, 0]} color={WOOD_DARK} center shadow={false} />
          </group>
        ))}
        {/* the frame that holds the rollers, behind and in front of them */}
        {[-1.05, 0.35].map((z) => (
          <group key={z}>
            {[-0.62, 0.62].map((dx) => (
              <Box key={dx} size={[0.2, 3.1, 0.16]} at={[PRESS.x + dx, 1.0, z]} color={STEEL_DARK} />
            ))}
            <Box size={[1.44, 0.2, 0.16]} at={[PRESS.x, 4.0, z]} color={STEEL_DARK} />
            {[PRESS.upper, PRESS.lower].map((y) => (
              <Box key={y} size={[1.24, 0.16, 0.12]} at={[PRESS.x, y - 0.08, z]} color={STEEL_DARK} />
            ))}
          </group>
        ))}
        {/* the tray and its spout */}
        <Box size={[1.1, 0.1, 1.2]} at={[PRESS.x, 1.8, -0.35]} color={STEEL} />
        <Box size={[0.36, 0.08, 0.95]} at={[CUP.x, 1.88, 0.45]} rot={[-0.55, 0, 0]} color={STEEL} />
        {/* the cane going in, and coming out crushed */}
        {CANES.map((z, i) => (
          <group key={z}>
            <Cyl r={0.125} h={2.4 + i * 0.16} at={[-1.65 - i * 0.08, 2.9, PRESS.z + z]} rot={[0, 0, Math.PI / 2]} color={['#9cbb4c', '#8d6a86', '#b3cb62'][i]} center />
            <Box size={[0.95, 0.05, 0.24]} at={[0.45, 2.86, PRESS.z + z]} rot={[0, 0, -0.08]} color="#e6d09c" />
            <Box size={[0.6, 0.05, 0.22]} at={[1.1, 2.62 - i * 0.04, PRESS.z + z]} rot={[0, 0, -0.75]} color="#dcc38c" />
          </group>
        ))}
        {/* lemons, and the heap of crushed cane */}
        <Blob size={[0.5, 0.3, 0.45]} at={[1.35, 1.12, -0.35]} color="#dcc38c" />
        {([[1.05, 1.17, 0.75], [1.4, 1.17, 0.85], [1.22, 1.17, 0.48], [1.22, 1.42, 0.7]] as Vec3[]).map((at, i) => (
          <Ball key={i} r={0.19} at={at} color="#f4d63c" />
        ))}
        <Cyl r={0.045} h={1.75} at={[CUP.x + 0.12, CUP.y + 0.06, CUP.z]} rot={[0, 0, -0.24]} color="#e8463a" low />
      </Static>
      {[PRESS.upper, PRESS.lower].map((y, i) => (
        <group key={y} ref={i ? lower : upper} position={[PRESS.x, y, PRESS.z]}>
          <Static moving>
            <Cyl r={PRESS.r - 0.03} h={1.2} rot={[Math.PI / 2, 0, 0]} color="#8f9aa1" center />
            {Array.from({ length: 10 }, (_, k) => (
              <group key={k} rotation={[0, 0, (k * Math.PI) / 5]}>
                <Box size={[0.1, 0.07, 1.2]} at={[0, PRESS.r - 0.05, 0]} color="#dde3e6" shadow={false} />
              </group>
            ))}
            <Cyl r={0.12} h={1.9} rot={[Math.PI / 2, 0, 0]} color={STEEL} center />
            {i === 0 && (
              <group position={[0, 0, 0.92]}>
                <mesh geometry={WHEEL} material={mat('#e8463a')} castShadow />
                {[0, 1, 2].map((k) => (
                  <group key={k} rotation={[0, 0, (k * Math.PI) / 3]}>
                    <Box size={[0.1, 1.86, 0.08]} at={[0, -0.93, 0]} color="#e8463a" />
                  </group>
                ))}
                <Cyl r={0.2} h={0.2} rot={[Math.PI / 2, 0, 0]} color={GOLD} center />
              </group>
            )}
          </Static>
        </group>
      ))}
      <Many ref={joints} args={[GEO.cylLow, mat('#d9dfa2'), JOINTS * CANES.length]} frustumCulled={false} />
      <mesh ref={juice} geometry={JUICE} material={mat(JUICE_COLOR, 0.1)} position={[CUP.x, 1.5, CUP.z]} castShadow />
      <mesh ref={stream} geometry={GEO.cylLow} material={mat(JUICE_COLOR, 0.1)} position={[CUP.x, 2, CUP.z]} />
      <mesh geometry={TUMBLER} material={GLASS} position={[CUP.x, CUP.y + CUP.h / 2 + 0.03, CUP.z]} scale={[1, CUP.h, 1]} />
    </group>
  );
}

// ── the heap of sugar ────────────────────────────────────────────────────────

const HEAP = new ConeGeometry(1, 1, 22, 4);
{
  // a poured heap: a soft top and an uneven slope
  const at = HEAP.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const a = Math.atan2(z, x);
    const k = 1 + Math.sin(a * 3 + y * 5) * 0.05 + Math.sin(a * 5 + 1) * 0.04;
    at.setXYZ(i, x * k, y > 0.45 ? 0.42 : y, z * k);
  }
  HEAP.computeVertexNormals();
}
const SCOOP = new CylinderGeometry(0.62, 0.62, 1.5, 16, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2);
const SCOOP_STEEL = new MeshStandardMaterial({ color: '#b4c0c7', flatShading: true, roughness: 0.4, side: 2 });
const GLINTS = 16;
const GRAINS = 26;

/** A heap of sugar crystals, glinting, and a grocer's scoop that digs in, lifts and pours it back over the top. */
function SugarHeap({ color }: { color: string }) {
  const motion = useMotion();
  const scoop = useRef<Group>(null);
  const load = useRef<Mesh>(null);
  const glints = useRef<InstancedMesh>(null);
  const grains = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    const p = (t * 0.1) % 1;
    // dig, lift, pour, go back
    const lift = smooth(0.18, 0.45, p) - smooth(0.78, 0.96, p);
    const dig = smooth(0.02, 0.12, p) - smooth(0.16, 0.26, p);
    const pour = smooth(0.48, 0.56, p) - smooth(0.72, 0.8, p);
    const g = scoop.current;
    if (g) {
      g.position.set(1.95 - dig * 0.45 - lift * 1.0, 1.5 - dig * 0.2 + lift * 2.35, 1.15 - lift * 0.75);
      g.rotation.set(0, 0.35, 0.5 - lift * 0.35 + pour * 0.95);
    }
    if (load.current) load.current.scale.setScalar(Math.max(TINY, smooth(0.08, 0.16, p) - smooth(0.52, 0.74, p)));
    const m = grains.current;
    if (m) {
      const on = p > 0.52 && p < 0.76;
      for (let i = 0; i < GRAINS; i++) {
        const q = (t * 1.1 + i / GRAINS) % 1;
        dummy.position.set(0.5 - q * 0.2 + Math.sin(i * 5) * 0.12, 3.25 - q * q * 0.6, 0.45 - q * 0.1 + Math.cos(i * 7) * 0.14);
        dummy.rotation.set(i, i * 2, 0);
        dummy.scale.setScalar(on ? 0.1 : TINY);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    const s = glints.current;
    if (s) {
      for (let i = 0; i < GLINTS; i++) {
        const f = 0.12 + ((i * 0.618) % 1) * 0.75;
        const a = 0.1 + ((i * 0.37) % 1) * 2.9;
        const r = 2.02 * f + 0.06;
        const on = Math.max(0, Math.sin(t * 1.6 + i * 2.1)) ** 6;
        dummy.position.set(Math.cos(a) * r, 0.34 + (1 - f) * 2.45, Math.sin(a) * r);
        dummy.rotation.set(-0.6, 0, i % 2 ? 0.785 : 0);
        dummy.scale.set(Math.max(TINY, 0.34 * on), Math.max(TINY, 0.055 * on), 0.03);
        dummy.updateMatrix();
        s.setMatrixAt(i * 2, dummy.matrix);
        dummy.scale.set(Math.max(TINY, 0.055 * on), Math.max(TINY, 0.34 * on), 0.03);
        dummy.updateMatrix();
        s.setMatrixAt(i * 2 + 1, dummy.matrix);
      }
      s.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group rotation={[0, FACING, 0]}>
      <Static>
        <Plinth />
        <Cyl r={2.2} h={0.06} at={[0, 0.27, 0]} color={color} shadow={false} />
        <mesh geometry={HEAP} material={mat(SUGAR)} position={[-0.1, 1.62, 0]} scale={[2.05, 2.75, 2.05]} castShadow receiveShadow />
        {/* loose lumps round its foot, on its slope */}
        {([[-1.45, 0.33, 1.35, 0.4], [-0.75, 0.33, 1.78, 0.32], [1.2, 0.33, 1.6, 0.28], [-1.9, 0.33, 0.6, 0.27], [0.4, 0.33, 1.95, 0.24]] as [number, number, number, number][]).map(([x, y, z, s], i) => (
          <Box key={i} size={[s, s, s]} at={[x, y, z]} rot={[0, i * 0.8, 0]} color="#f4f1ea" />
        ))}
      </Static>
      <group ref={scoop}>
        <Static moving>
          <mesh geometry={SCOOP} material={SCOOP_STEEL} rotation={[0, Math.PI / 2, 0]} castShadow />
          <Cyl r={0.61} h={0.06} at={[0.75, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#a3b0b8" center />
          <Cyl r={0.13} h={1.15} at={[1.35, 0, 0]} rot={[0, 0, Math.PI / 2]} color={WOOD} center />
        </Static>
        <mesh ref={load} position={[-0.05, 0.02, 0]}>
          <primitive object={LOAD} attach="geometry" />
          <primitive object={mat(SUGAR)} attach="material" />
        </mesh>
      </group>
      <Many ref={grains} args={[GEO.box, mat(SUGAR), GRAINS]} frustumCulled={false} />
      <Many ref={glints} args={[GEO.box, mat('#ffe9a0', 0.9), GLINTS * 2]} frustumCulled={false} />
    </group>
  );
}
const LOAD = new SphereGeometry(1, 12, 8).scale(0.68, 0.36, 0.54);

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
