import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, Color, MeshBasicMaterial, MeshStandardMaterial, Object3D, type BufferGeometry, type Group, type InstancedMesh } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { OfficeWorker } from '../agents';
import { wobble } from '../calm';
import { Box, Cyl, GEO, type Vec3 } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { PACK_PAINT } from './packs';
import { Many } from '../movers';

/*
 * The see-through rooms of a tech site: a glass hall, and what stands in it.
 * Their roofs are glass as well, because the camera looks down into them.
 */

const FRAME = '#f3f6f7';
const FLOOR = '#d9cbb2';
const DARK = '#26313b';
const SHUT_CASE = '#a7a196';

/** Clear enough to see people through. Shared, so all panes of a site are one mesh. */
export const GLASS = new MeshStandardMaterial({ color: '#a9def5', transparent: true, opacity: 0.25, roughness: 0.4, depthWrite: false });
const DULL_GLASS = new MeshStandardMaterial({ color: '#7d8a90', transparent: true, opacity: 0.55, roughness: 0.8, depthWrite: false });

export function Pane({ size, at, dull = false }: { size: Vec3; at: Vec3; dull?: boolean }) {
  return <mesh geometry={GEO.box} material={dull ? DULL_GLASS : GLASS} position={[at[0], at[1] + size[1] / 2, at[2]]} scale={size} />;
}

/** A low hall with glass walls and roof in a white frame, and a solid wall along its back. Its middle is at `at`. Children go inside the `Static`. */
export function GlassHall({ at, w, d, h, accent, dull = false, children }: { at: readonly [number, number]; w: number; d: number; h: number; accent: string; dull?: boolean; children?: ReactNode }) {
  const posts = Math.max(2, Math.round(w / 1.25));
  const xs = Array.from({ length: posts + 1 }, (_, i) => -w / 2 + 0.05 + (i * (w - 0.1)) / posts);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.08, d]} color={dull ? '#a9a294' : FLOOR} shadow={false} />
        <Box size={[w, h, 0.08]} at={[0, 0, -d / 2 + 0.04]} color={dull ? '#b9b5aa' : '#eef1ee'} />
        {xs.map((x) => (
          <group key={x}>
            <Box size={[0.07, h, 0.07]} at={[x, 0, d / 2 - 0.04]} color={FRAME} shadow={false} />
            <Box size={[0.05, 0.06, d]} at={[x, h - 0.06, 0]} color={FRAME} />
          </group>
        ))}
        <Box size={[w + 0.06, 0.14, 0.09]} at={[0, h - 0.08, d / 2 - 0.02]} color={dull ? '#a7a196' : accent} />
        <Box size={[w + 0.06, 0.14, 0.09]} at={[0, h - 0.08, -d / 2 + 0.03]} color={dull ? '#a7a196' : accent} />
        {[-1, 1].map((s) => (
          <Box key={s} size={[0.09, 0.14, d]} at={[s * (w / 2 - 0.01), h - 0.08, 0]} color={dull ? '#a7a196' : accent} />
        ))}
        <Pane size={[w - 0.1, h - 0.1, 0.02]} at={[0, 0.05, d / 2 - 0.04]} dull={dull} />
        <Pane size={[0.02, h - 0.1, d - 0.1]} at={[w / 2 - 0.03, 0.05, 0]} dull={dull} />
        <Pane size={[w - 0.1, 0.02, d - 0.1]} at={[0, h - 0.03, 0]} dull={dull} />
        {children}
      </Static>
    </group>
  );
}

type Part = [unit: BufferGeometry, size: Vec3, at: Vec3, color: string];

/** Simple shapes in their own colors as one shape, to draw many of with `PACK_PAINT`. `at` is each one's middle. */
export function painted(parts: Part[]): BufferGeometry {
  const c = new Color();
  return mergeBufferGeometries(
    parts.map(([unit, size, at, color]) => {
      const g = unit.index ? unit.toNonIndexed() : unit.clone();
      g.deleteAttribute('uv');
      g.scale(...size).translate(...at);
      c.set(color);
      g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat()), 3));
      return g;
    }),
  )!;
}

/** Someone sitting on an office chair with their hands on a keyboard, facing -z. */
const coder = (shirt: string, hair: string) =>
  painted([
    [GEO.box, [0.26, 0.04, 0.26], [0, 0.24, 0], DARK],
    [GEO.box, [0.05, 0.22, 0.05], [0, 0.12, 0], DARK],
    [GEO.box, [0.24, 0.26, 0.04], [0, 0.42, 0.15], DARK],
    [GEO.box, [0.2, 0.09, 0.24], [0, 0.3, -0.1], '#39475c'],
    [GEO.cylLow, [0.12, 0.28, 0.12], [0, 0.42, 0.02], shirt],
    [GEO.box, [0.05, 0.05, 0.2], [-0.12, 0.44, -0.12], shirt],
    [GEO.box, [0.05, 0.05, 0.2], [0.12, 0.44, -0.12], shirt],
    [GEO.ball, [0.11, 0.11, 0.11], [0, 0.66, 0], '#c98d62'],
    [GEO.dome, [0.12, 0.12, 0.12], [0, 0.67, 0.01], hair],
  ]);
const CODERS = [coder('#4f7fd1', '#2a201a'), coder('#e8e3d6', '#1f1a18'), coder('#d65a5a', '#4a3424'), coder('#f0b84a', '#241c18')];

/** Lines of code, as bright as a screen. */
const CODE = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
const CODE_COLORS = ['#7ef0a8', '#ffd76a', '#8fd0ff', '#ff9ec4', '#ffffff'].map((c) => new Color(c));
const LINES = 4;
const dummy = new Object3D();

const COLUMNS = [-1.84, -0.92, 0, 0.92, 1.84];
/** Where the two rows of desks stand, from the middle of the hall. */
const ROWS = [-0.52, 0.4];
const SCREEN = { w: 0.46, h: 0.3, y: 0.5, z: -0.13 };

/** An open office behind glass: two rows of desks, someone typing at each, and the code growing line by line on their screens. More people come in the busier it is. */
export function CodingStudio({ at, accent, seed, dull = false }: { at: readonly [number, number]; accent: string; seed: number; dull?: boolean }) {
  const motion = useMotion();
  const people = useRef<(InstancedMesh | null)[]>([]);
  const code = useRef<InstancedMesh>(null);
  // the seats fill in a mixed order, not from one end
  const desks = useMemo(() => ROWS.flatMap((z) => COLUMNS.map((x) => [x, z] as const)).map((p, i) => ({ p, turn: (i * 7 + seed) % 10 })), [seed]);
  useLayoutEffect(() => {
    for (let i = 0; i < desks.length * LINES; i++) code.current?.setColorAt(i, CODE_COLORS[(i * 3 + Math.floor(i / 4) + seed) % CODE_COLORS.length]);
    if (code.current?.instanceColor) code.current.instanceColor.needsUpdate = true;
  }, [desks, seed]);
  useFrame(() => {
    const seated = dull ? 0 : agentCount(motion, desks.length, 2);
    const drawn = CODERS.map(() => 0);
    desks.forEach(({ p: [x, z], turn }, i) => {
      const here = turn < seated;
      if (here) {
        const k = i % CODERS.length;
        dummy.position.set(at[0] + x, 0.08, at[1] + z + 0.3);
        // a head bobbing over the keys, and now and then a look aside
        dummy.rotation.set(wobble(Math.sin(motion.t * 5 + i * 2)) * 0.025, wobble(Math.sin(motion.t * 0.7 + i * 1.9) ** 5) * 0.4, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        people.current[k]?.setMatrixAt(drawn[k]++, dummy.matrix);
      }
      // a screenful is typed line by line, stays a moment and starts again
      const typed = ((motion.t * 0.16 + i * 0.37) % 1) * (LINES + 1);
      for (let l = 0; l < LINES; l++) {
        const full = 0.16 + (((i * 5 + l * 3) % 7) / 7) * 0.2;
        const len = here ? Math.min(1, Math.max(0, typed - l)) * full : 0;
        dummy.position.set(at[0] + x - SCREEN.w / 2 + 0.05 + (l % 2) * 0.04 + len / 2, 0.08 + SCREEN.y + SCREEN.h - 0.06 - l * 0.062, at[1] + z + SCREEN.z + 0.03);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(Math.max(len, 0.0001), 0.032, 0.01);
        dummy.updateMatrix();
        code.current?.setMatrixAt(i * LINES + l, dummy.matrix);
      }
    });
    people.current.forEach((m, k) => {
      if (!m) return;
      m.count = drawn[k];
      m.instanceMatrix.needsUpdate = true;
    });
    if (code.current) code.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <GlassHall at={at} w={5.0} d={1.9} h={1.2} accent={accent} dull={dull}>
        {desks.map(({ p: [x, z] }, i) => (
          <group key={i} position={[x, 0.08, z]}>
            <Box size={[0.8, 0.04, 0.38]} at={[0, 0.38, -0.05]} color="#fbfbf8" shadow={false} />
            {[-0.36, 0.36].map((o) => (
              <Box key={o} size={[0.04, 0.38, 0.34]} at={[o, 0, -0.05]} color="#b9c2c8" shadow={false} />
            ))}
            <Box size={[0.08, 0.1, 0.05]} at={[0, 0.42, SCREEN.z - 0.02]} color={DARK} shadow={false} />
            <Box size={[SCREEN.w + 0.04, SCREEN.h + 0.04, 0.03]} at={[0, SCREEN.y - 0.02, SCREEN.z]} color="#dfe4e7" shadow={false} />
            <Box size={[SCREEN.w, SCREEN.h, 0.02]} at={[0, SCREEN.y, SCREEN.z + 0.012]} color={dull ? '#4a535a' : '#1d3b57'} glow={dull ? 0 : 0.35} shadow={false} />
            <Box size={[0.3, 0.02, 0.1]} at={[0, 0.42, 0.06]} color="#8a959c" shadow={false} />
          </group>
        ))}
        {/* a whiteboard with notes stuck on it */}
        <Box size={[1.5, 0.46, 0.03]} at={[-1.2, 0.62, -0.86]} color="#ffffff" shadow={false} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Box key={i} size={[0.13, 0.12, 0.02]} at={[-1.75 + i * 0.22, 0.72 + (i % 2) * 0.16, -0.835]} color={['#ffd25a', '#8fe0a8', '#ff9ec4'][i % 3]} shadow={false} />
        ))}
      </GlassHall>
      {CODERS.map((shape, k) => (
        <Many
          key={k}
          ref={(el) => {
            people.current[k] = el;
          }}
          args={[shape, PACK_PAINT, 3]}
          frustumCulled={false}
        />
      ))}
      <Many ref={code} args={[GEO.box, CODE, desks.length * LINES]} frustumCulled={false} />
    </>
  );
}

const POSTERS = ['#5bc0ff', '#ff8fb8', '#ffcf5a', '#8fe08a', '#b79bff'];
const SHOPPERS: [number, number, number][] = [
  [-1.35, -0.05, 0],
  [0.45, 0.72, 0],
  [1.75, -0.05, 0.3],
  [-0.5, 0.72, -0.3],
  [0.75, -0.05, 0],
  [-1.7, 0.72, 0.2],
];

/** A phone shop behind glass: phones on tables, posters of them on the wall, and customers trying them out. */
export function PhoneShop({ at, accent, dull = false }: { at: readonly [number, number]; accent: string; dull?: boolean }) {
  const motion = useMotion();
  const people = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const n = dull ? 0 : agentCount(motion, SHOPPERS.length, 1);
    people.current.forEach((g, i) => {
      if (!g) return;
      g.visible = i < n;
      g.rotation.y = Math.PI + SHOPPERS[i][2] + wobble(Math.sin(motion.t * 0.7 + i * 2)) * 0.3;
    });
  });
  return (
    <>
      <GlassHall at={at} w={4.8} d={2.2} h={1.35} accent={accent} dull={dull}>
        {POSTERS.map((color, i) => (
          <group key={color} position={[-1.8 + i * 0.9, 0.3, -1.0]}>
            <Box size={[0.5, 0.86, 0.05]} color={DARK} shadow={false} />
            <Box size={[0.42, 0.72, 0.03]} at={[0, 0.07, 0.025]} color={dull ? '#6a747b' : color} glow={dull ? 0 : 0.35} shadow={false} />
          </group>
        ))}
        {[-0.42, 0.35].flatMap((z, row) =>
          [-1.35, 0.45].map((x) => (
            <group key={`${x}${z}`} position={[x + row * 0.35, 0.08, z]}>
              <Box size={[1.35, 0.06, 0.4]} at={[0, 0.38, 0]} color="#c99a62" />
              {[-0.55, 0.55].map((o) => (
                <Box key={o} size={[0.06, 0.38, 0.3]} at={[o, 0, 0]} color="#a87c4c" shadow={false} />
              ))}
              {!dull &&
                [-0.45, -0.15, 0.15, 0.45].map((o, i) => (
                  <group key={o} position={[o, 0.44, 0]} rotation={[-0.5, 0, 0]}>
                    <Box size={[0.13, 0.22, 0.03]} color={DARK} shadow={false} />
                    <Box size={[0.1, 0.18, 0.02]} at={[0, 0.02, 0.012]} color={POSTERS[(i + row * 2) % 5]} glow={0.5} shadow={false} />
                  </group>
                ))}
            </group>
          )),
        )}
      </GlassHall>
      {SHOPPERS.map(([x, z], i) => (
        <group
          key={i}
          position={[at[0] + x, 0.08, at[1] + z]}
          ref={(el) => {
            people.current[i] = el;
          }}
        >
          <OfficeWorker shirt={['#4f7fd1', '#e8e3d6', '#d65a5a', '#3f9a7a', '#f0b84a', '#8a6ad1'][i]} />
        </group>
      ))}
    </>
  );
}

const RACKS = 8;
const SHELVES = 7;
const LIGHTS = 2;
const LED = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
const LED_COLORS = ['#5cf2a0', '#5cf2a0', '#63c8ff', '#ffc04d'].map((c) => new Color(c));

/** Racks of servers in a row, their lights blinking faster and in greater number the busier it is. The front of the racks is at `z`. */
export function ServerRacks({ at, w, dark, seed }: { at: Vec3; w: number; dark: boolean; seed: number }) {
  const motion = useMotion();
  const leds = useRef<InstancedMesh>(null);
  const frame = useRef(seed);
  const step = w / RACKS;
  const n = RACKS * SHELVES * LIGHTS;
  useLayoutEffect(() => {
    for (let i = 0; i < n; i++) leds.current?.setColorAt(i, LED_COLORS[(i * 7 + (i >> 3)) % 4]);
    if (leds.current?.instanceColor) leds.current.instanceColor.needsUpdate = true;
  }, [n]);
  useFrame(() => {
    // the lights don't need to be worked out on every frame
    if (!leds.current || frame.current++ % 5) return;
    const t = wobble(motion.t * (2 + motion.intensity * 3));
    const share = (0.5 - motion.intensity * 1.2) + motion.blackout * 1.2;
    for (let i = 0; i < n; i++) {
      const rack = Math.floor(i / (SHELVES * LIGHTS));
      const shelf = Math.floor(i / LIGHTS) % SHELVES;
      const on = !dark && Math.sin(t * (1.5 + (i % 5) * 0.6) + i * 2.4 + seed) > share;
      dummy.position.set(at[0] - w / 2 + step * (rack + 0.5) - step * 0.2 + (i % LIGHTS) * step * 0.34, at[1] + 0.13 + shelf * 0.165, at[2] + 0.012);
      dummy.rotation.set(0, 0, 0);
      if (on) dummy.scale.set(step * 0.22, 0.05, 0.02);
      else dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      leds.current.setMatrixAt(i, dummy.matrix);
    }
    leds.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Static>
        {Array.from({ length: RACKS }, (_, r) => (
          <group key={r} position={[at[0] - w / 2 + step * (r + 0.5), at[1], at[2] - 0.12]}>
            <Box size={[step * 0.88, 1.24, 0.24]} color="#2c3742" shadow={false} />
            {Array.from({ length: SHELVES }, (_, s) => (
              <Box key={s} size={[step * 0.76, 0.02, 0.01]} at={[0, 0.06 + s * 0.165, 0.122]} color="#566573" shadow={false} />
            ))}
          </group>
        ))}
      </Static>
      <Many ref={leds} args={[GEO.box, LED, n]} frustumCulled={false} />
    </>
  );
}

const APPS = ['#ff6b5e', '#ffd24a', '#4fd07a', '#ffffff', '#b46bff', '#ff9a3d', '#ff7fc0', '#2f6fe0', '#ffe27a'];

/** A sign that is a phone itself: a rounded case, a bright screen of apps, a camera hole and a row of favorites along the bottom. */
function PhoneSign({ accent, off }: { accent: string; off: boolean }) {
  const app = (x: number, y: number, color: string, size = 0.2) => <Box key={`${x}${y}`} size={[size, size, 0.03]} at={[x, y, 0.115]} color={color} glow={0.5} rounded={0.04} shadow={false} />;
  return (
    <group>
      <Box size={[0.8, 0.14, 0.4]} color="#7d8a93" />
      <Box size={[1.16, 2.06, 0.16]} at={[0, 0.1, 0]} color={off ? SHUT_CASE : accent} rounded={0.12} />
      <Box size={[1.04, 1.94, 0.06]} at={[0, 0.16, 0.07]} color="#11181f" rounded={0.09} shadow={false} />
      <Box size={[0.94, 1.8, 0.03]} at={[0, 0.23, 0.095]} color={off ? '#4a535a' : '#58b8f2'} glow={off ? 0 : 0.5} rounded={0.06} shadow={false} />
      <Box size={[0.3, 0.08, 0.03]} at={[0, 1.88, 0.11]} color="#11181f" shadow={false} />
      {!off && (
        <>
          {APPS.map((color, i) => app(((i % 3) - 1) * 0.29, 1.5 - Math.floor(i / 3) * 0.3, color))}
          <Box size={[0.84, 0.3, 0.02]} at={[0, 0.32, 0.105]} color="#cfeaff" glow={0.4} rounded={0.05} shadow={false} />
          {['#4fd07a', '#2f6fe0', '#ff6b5e'].map((color, i) => app((i - 1) * 0.27, 0.37, color))}
        </>
      )}
    </group>
  );
}

/** What a tech company does, as the sign on its roof shows it. */
export function RoofSign({ kind, accent, off = false }: { kind: 'software' | 'telecom' | 'phones'; accent: string; off?: boolean }) {
  const ink = off ? '#7d868c' : '#ffffff';
  const glow = off ? 0 : 0.6;
  const stroke = (x: number, y: number, len: number, turn: number, key: string) => (
    <group key={key} position={[x, y, 0.06]} rotation={[0, 0, turn]}>
      <Box size={[0.1, len, 0.05]} at={[0, -len / 2, 0]} color={ink} glow={glow} shadow={false} />
    </group>
  );
  if (kind === 'phones') return <PhoneSign accent={accent} off={off} />;
  return (
    <group>
      {[-0.55, 0.55].map((x) => (
        <Cyl key={x} r={0.04} h={0.3} at={[x, 0, 0]} color="#7d8a93" low />
      ))}
      <Box size={[1.7, 0.95, 0.09]} at={[0, 0.2, 0]} color={off ? '#a7a196' : accent} />
      <Box size={[1.58, 0.83, 0.02]} at={[0, 0.26, 0.045]} color="#22303c" shadow={false} />
      {kind === 'software' && (
        <group position={[0, 0.675, 0]}>
          {[-1, 1].flatMap((s) => [stroke(s * 0.48, 0.11, 0.34, s * 0.85, `a${s}`), stroke(s * 0.48, -0.11, 0.34, -s * 0.85, `b${s}`)])}
          {stroke(0, 0, 0.6, -0.35, 'slash')}
        </group>
      )}
      {kind === 'telecom' &&
        [0.16, 0.3, 0.44, 0.58].map((h, i) => <Box key={h} size={[0.18, h, 0.05]} at={[-0.42 + i * 0.28, 0.37, 0.06]} color={ink} glow={glow} shadow={false} />)}
    </group>
  );
}
