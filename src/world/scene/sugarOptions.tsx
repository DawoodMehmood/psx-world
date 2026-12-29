import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, ConeGeometry, CylinderGeometry, MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type Group, type InstancedMesh, type Mesh } from 'three';
import { Ball, Blob, Box, Cone, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { Many } from '../movers';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { ChaiCup } from './ChaiCup';

/*
 * Try-outs for the sugar park, to be compared on screen and then deleted but for the one chosen:
 * ?sugar=juice, ?sugar=heap, ?sugar=sacks, ?sugar=jalebi, or ?sugar=all (all of them and the chai cup in a row).
 * Rough on purpose. Without the parameter the park has its chai cup.
 */

const FACING = Math.PI / 4;
const dummy = new Object3D();
const TINY = 0.0001;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const OPTIONS = { chai: ChaiCup, juice: JuicePress, heap: SugarHeap, sacks: SackLoader, jalebi: Jalebi };
const chosen = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('sugar');

/** The five in a row need the park's lamps out of the way. */
export const COMPARING = chosen === 'all';

export function SugarLandmark({ color }: { color: string }) {
  if (chosen === 'all')
    return (
      <group rotation={[0, FACING, 0]}>
        {Object.values(OPTIONS).map((Option, i) => (
          <group key={i} position={[(i - 2) * 3.55, 0, 1.4]} rotation={[0, -FACING, 0]} scale={0.62}>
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

// ── the sacks ────────────────────────────────────────────────────────────────

const RIDERS = 5;
const BELT = { from: [2.55, 0.85, 0.55] as Vec3, to: [-0.15, 3.05, 0.55] as Vec3 };

/** One full sack lying down: its tied ears, seams and a band in the sector's color. */
function Sack({ color, at = [0, 0, 0], turn = 0 }: { color: string; at?: Vec3; turn?: number }) {
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <Box size={[1.12, 0.5, 0.76]} color="#f3e9cf" rounded={0.2} />
      <Box size={[0.4, 0.52, 0.78]} at={[0, -0.01, 0]} color={color} rounded={0.18} />
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Cone key={`${x}${z}`} r={0.1} h={0.2} at={[x * 0.52, 0.15, z * 0.28]} rot={[0, 0, -x * 1.3]} color="#e2d3ac" />))}
    </group>
  );
}

/** Sacks of sugar ride up a belt and drop into a heaped wooden cart. */
function SackLoader({ color }: { color: string }) {
  const motion = useMotion();
  const riders = useRef<(Group | null)[]>([]);
  const { from, to } = BELT;
  const slope = Math.atan2(to[1] - from[1], from[0] - to[0]);
  const long = Math.hypot(to[1] - from[1], from[0] - to[0]);
  useFrame(() => {
    riders.current.forEach((g, i) => {
      if (!g) return;
      const p = (motion.t * 0.09 + i / RIDERS) % 1;
      const up = Math.min(1, p / 0.84);
      const fall = Math.max(0, (p - 0.84) / 0.16);
      g.position.set(from[0] + (to[0] - from[0]) * up - fall * 0.75, from[1] + (to[1] - from[1]) * up + 0.12 - fall * fall * 1.1, from[2] - fall * 0.25);
      g.rotation.set(0, 0, -slope * (1 - fall) + fall * 0.35);
      g.scale.setScalar(Math.max(TINY, Math.min(1, p * 14)) * 0.86);
    });
  });
  return (
    <group rotation={[0, FACING, 0]}>
      <Static>
        <Plinth />
        {/* the cart */}
        <Box size={[2.7, 0.16, 1.9]} at={[-0.85, 0.95, 0]} color={WOOD_DARK} />
        {[-0.92, 0.92].map((z) => [0, 1, 2].map((k) => <Box key={`${z}${k}`} size={[2.7, 0.22, 0.1]} at={[-0.85, 1.11 + k * 0.26, z]} color={k % 2 ? WOOD : '#b9824c'} />))}
        {[-2.16, 0.46].map((x) => (
          <Box key={x} size={[0.1, 0.74, 1.9]} at={[x, 1.11, 0]} color={WOOD} />
        ))}
        {[-1.7, 0].map((x) => (
          <group key={x} position={[x, 0.84, 1.06]}>
            <Cyl r={0.56} h={0.14} rot={[Math.PI / 2, 0, 0]} color={WOOD_DARK} center />
            <Cyl r={0.42} h={0.16} rot={[Math.PI / 2, 0, 0]} color={color} center shadow={false} />
            <Cyl r={0.14} h={0.22} rot={[Math.PI / 2, 0, 0]} color={GOLD} center shadow={false} />
          </group>
        ))}
        {/* what is loaded already */}
        {([[-1.5, 1.55, 0.42, 0.1], [-0.25, 1.55, 0.42, -0.08], [-1.5, 1.55, -0.42, 0], [-0.25, 1.55, -0.42, 0.1], [-1.35, 2.02, 0.05, 0.4], [-0.35, 2.02, -0.25, -0.15], [-1.0, 2.48, -0.3, 0.1]] as [number, number, number, number][]).map(([x, y, z, turn], i) => (
          <Sack key={i} color={color} at={[x, y, z]} turn={turn} />
        ))}
        {/* the belt on its legs */}
        <group position={[(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, from[2]]} rotation={[0, 0, -slope]}>
          <Box size={[long, 0.1, 0.8]} at={[0, 0, 0]} color="#454e56" />
          {[-0.45, 0.45].map((z) => (
            <Box key={z} size={[long + 0.1, 0.24, 0.1]} at={[0, -0.06, z]} color={GOLD} />
          ))}
        </group>
        {[0.9, 0.12].flatMap((f) => [-0.42, 0.42].map((z) => <Box key={`${f}${z}`} size={[0.12, from[1] + (to[1] - from[1]) * (1 - f), 0.12]} at={[to[0] + (from[0] - to[0]) * f, 0.2, from[2] + z]} color={STEEL_DARK} />))}
        {/* an open sack, so it is plain what they hold */}
        <Cyl r={0.52} h={0.75} at={[1.05, 0.28, 1.55]} color="#f3e9cf" />
        <Cyl r={0.55} h={0.2} at={[1.05, 0.5, 1.55]} color={color} shadow={false} />
        <Cyl r={0.57} h={0.14} at={[1.05, 0.98, 1.55]} color="#e2d3ac" />
        <Blob size={[0.5, 0.32, 0.5]} at={[1.05, 1.12, 1.55]} color={SUGAR} />
      </Static>
      {Array.from({ length: RIDERS }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            riders.current[i] = el;
          }}
        >
          <Static moving>
            <Sack color={color} />
          </Static>
        </group>
      ))}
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
