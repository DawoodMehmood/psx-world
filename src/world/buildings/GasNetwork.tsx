import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Object3D, type Group, type InstancedMesh } from 'three';
import { HEALTH } from '../../engine/types';
import { OfficeWorker } from '../agents';
import { Ball, Box, Cone, Cyl, GEO, mat, type Vec3 } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { FUEL } from './siteFootprints';
import type { ArchetypeProps } from './types';

/*
 * What a gas network has where the other fuel companies have a petrol station
 * (see FuelDepot.tsx, which places these): a street of homes with open fronts,
 * so you see each kitchen. Lumps of gas squeeze along the yellow main, turn off
 * at a home and its stove flares up. A pressure gauge stands in for the price
 * sign, and a tandoor bakery for the car wash.
 *
 * Activity sets how many lumps are on the way, the needle and the baking. At a
 * struggling company only the first home still has gas.
 */

const MAIN = '#e3b52e';
const DARK = '#4c555d';
const IDLE = '#a5a6a5';
const FLAME = '#1668f0';
const dummy = new Object3D();

const { x: MX, z: MZ, homes: HOMES, homeZ: HZ } = FUEL.gas;
const PIPE_Y = 0.3;
const HOME = { w: 1.08, d: 1.1, h: 1.08 };
/** The stove, from the middle of its home. */
const STOVE = { x: -0.18, z: 0.24, top: 0.42 };
const WALLS = ['#f3c9a5', '#bfe0d2', '#f5e2a0', '#d9cdee'];

const START = FUEL.pipes.front;
const OUTLET = FUEL.pipes.pumps[1];
/** From the pump along the back to the corner, then down to the front. */
const BACK = OUTLET - MX;
const DOWN = MZ - START;
const BRANCH = MZ - (HZ + STOVE.z + 0.2);
/** How far a lump of gas goes to reach each home's stove. */
const REACH = HOMES.map((x) => BACK + DOWN + x + STOVE.x - MX + BRANCH);
const LUMPS = 11;
const ROUND = 15;
const RINGS = 5;
const STEAM = 3;

/** Where a lump bound for home `h` is after going `s` along the main. */
function alongMain(o: Object3D, h: number, s: number) {
  const turn = REACH[h] - BRANCH;
  if (s < BACK) o.position.set(OUTLET - s, PIPE_Y, START);
  else if (s < BACK + DOWN) o.position.set(MX, PIPE_Y, START + s - BACK);
  else if (s < turn) o.position.set(MX + s - BACK - DOWN, PIPE_Y, MZ);
  else o.position.set(HOMES[h] + STOVE.x, PIPE_Y, MZ - (s - turn));
}

export function GasHomes({ accent, working, solar }: { accent: string; working: boolean; solar: boolean }) {
  const motion = useMotion();
  const lumps = useRef<InstancedMesh>(null);
  const flames = useRef<InstancedMesh>(null);
  const steam = useRef<InstancedMesh>(null);
  useFrame(() => {
    const n = working ? agentCount(motion, LUMPS, 2) : 1;
    const flare = HOMES.map(() => 0);
    for (let i = 0; i < LUMPS; i++) {
      const h = working ? (i * 3) % HOMES.length : 0;
      const s = (motion.t * 1.3 + (i * ROUND) / LUMPS) % ROUND;
      const here = i < n && s < REACH[h];
      alongMain(dummy, h, Math.min(s, REACH[h]));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(here ? 0.16 * Math.min(1, s * 3, (REACH[h] - s) * 5 + 0.3) : 0.0001);
      dummy.updateMatrix();
      lumps.current?.setMatrixAt(i, dummy.matrix);
      if (i < n && s >= REACH[h]) flare[h] = Math.max(flare[h], 1 - (s - REACH[h]) / 1.8);
    }
    HOMES.forEach((x, h) => {
      const on = working || h === 0;
      const size = on ? 0.75 + flare[h] * 1.1 : 0;
      for (let k = 0; k < RINGS; k++) {
        const a = (k / RINGS) * Math.PI * 2;
        const flick = 1 + 0.18 * Math.sin(motion.t * 13 + k * 2.1 + h);
        dummy.position.set(x + STOVE.x + Math.cos(a) * 0.15, STOVE.top + 0.1 * size * flick, HZ + STOVE.z + Math.sin(a) * 0.12);
        dummy.scale.set(0.06 * Math.min(1, size), Math.max(0.0001, 0.2 * size * flick), 0.06 * Math.min(1, size));
        dummy.updateMatrix();
        flames.current?.setMatrixAt(h * RINGS + k, dummy.matrix);
      }
      for (let k = 0; k < STEAM; k++) {
        const p = (motion.t * 0.45 + k / STEAM + h * 0.17) % 1;
        // it rises out of the open front, clear of the roof
        dummy.position.set(x + STOVE.x + Math.sin(p * 5 + k) * 0.05, STOVE.top + 0.4 + p * 0.95, HZ + STOVE.z + 0.12 + p * 0.45);
        dummy.scale.setScalar(on ? Math.max(0.0001, (0.06 + p * 0.12) * Math.sin(Math.PI * p)) : 0.0001);
        dummy.updateMatrix();
        steam.current?.setMatrixAt(h * STEAM + k, dummy.matrix);
      }
    });
    for (const m of [lumps, flames, steam]) if (m.current) m.current.instanceMatrix.needsUpdate = true;
  });
  const end = HOMES[HOMES.length - 1] + STOVE.x;
  return (
    <>
      <Static>
        {/* the pavement, and the main along it with a branch to every stove */}
        <Box size={[HOMES[3] - HOMES[0] + HOME.w + 0.5, 0.05, 1.85]} at={[(HOMES[0] + HOMES[3]) / 2, 0, 5.05]} color="#d9d2c2" shadow={false} />
        <Cyl r={0.09} h={BACK} at={[(MX + OUTLET) / 2, PIPE_Y, START]} rot={[0, 0, Math.PI / 2]} color={MAIN} low center />
        {[4.6, 6.1, 7.6].map((x) => (
          <Box key={x} size={[0.1, PIPE_Y - 0.06, 0.2]} at={[x, 0, START]} color={DARK} shadow={false} />
        ))}
        <Cyl r={0.09} h={DOWN} at={[MX, PIPE_Y, START + DOWN / 2]} rot={[Math.PI / 2, 0, 0]} color={MAIN} low center />
        <Cyl r={0.09} h={end - MX} at={[(MX + end) / 2, PIPE_Y, MZ]} rot={[0, 0, Math.PI / 2]} color={MAIN} low center />
        {[START, MZ].map((z) => (
          <Ball key={z} r={0.12} at={[MX, PIPE_Y, z]} color={MAIN} shadow={false} />
        ))}
        {[3.9, 4.6, 5.9, 7.1, 8.3].map((x) => (
          <Box key={x} size={[0.1, PIPE_Y - 0.06, 0.2]} at={[x, 0, MZ]} color={DARK} shadow={false} />
        ))}
        {HOMES.map((x, h) => (
          <group key={x}>
            <Cyl r={0.06} h={BRANCH} at={[x + STOVE.x, PIPE_Y, MZ - BRANCH / 2]} rot={[Math.PI / 2, 0, 0]} color={MAIN} low center />
            <Home at={[x, 0.05, HZ]} wall={WALLS[h]} accent={accent} on={working || h === 0} solar={solar} />
          </group>
        ))}
      </Static>
      <instancedMesh ref={lumps} args={[GEO.ball, mat(MAIN), LUMPS]} frustumCulled={false} />
      <instancedMesh ref={flames} args={[GEO.cone, mat(FLAME, 0.6), HOMES.length * RINGS]} frustumCulled={false} />
      <instancedMesh ref={steam} args={[GEO.blob, mat('#ffffff'), HOMES.length * STEAM]} frustumCulled={false} />
    </>
  );
}

/** A flat-roofed home, open at the front: a stove with a pot on it, and a water tank on the roof. The level-6 upgrade puts a solar panel beside the tank. */
function Home({ at, wall, accent, on, solar }: { at: Vec3; wall: string; accent: string; on: boolean; solar: boolean }) {
  const { w, d, h } = HOME;
  const paint = on ? wall : '#b9b5ac';
  return (
    <group position={at}>
      <Box size={[w, 0.04, d]} color={on ? '#c98f62' : '#8e8a84'} shadow={false} />
      <Box size={[w, h, 0.07]} at={[0, 0, -d / 2 + 0.035]} color={paint} />
      <Box size={[w - 0.14, h - 0.06, 0.02]} at={[0, 0.04, -d / 2 + 0.08]} color={on ? '#ffe9b0' : '#6f7378'} glow={on ? 0.35 : 0} shadow={false} />
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.07, h, d]} at={[s * (w / 2 - 0.035), 0, 0]} color={paint} />
      ))}
      {/* a window in the side wall */}
      <Box size={[0.03, 0.34, 0.36]} at={[w / 2, 0.42, -0.1]} color={on ? '#ffe27a' : '#5b6f86'} glow={on ? 0.5 : 0} shadow={false} />
      <Box size={[w + 0.08, 0.1, d + 0.08]} at={[0, h, 0]} color={paint} />
      <Box size={[w + 0.1, 0.05, d + 0.1]} at={[0, h + 0.06, 0]} color={on ? accent : '#8f8f8c'} shadow={false} />
      <Box size={[w - 0.06, 0.02, d - 0.06]} at={[0, h + 0.1, 0]} color="#efe9dc" shadow={false} />
      <Cyl r={0.15} h={0.3} at={[-0.28, h + 0.12, -0.25]} color={on ? '#3a78b8' : '#7d8083'} low />
      <Cyl r={0.06} h={0.06} at={[-0.28, h + 0.42, -0.25]} color={DARK} low shadow={false} />
      {solar && (
        <group position={[0.2, h + 0.2, 0.05]} rotation={[0.3, 0, 0]}>
          <Box size={[0.52, 0.05, 0.72]} color="#e3e8ea" />
          <Box size={[0.46, 0.02, 0.66]} at={[0, 0.045, 0]} color="#234a80" shadow={false} />
          <Box size={[0.02, 0.01, 0.66]} at={[0, 0.062, 0]} color="#8fb4d8" shadow={false} />
        </group>
      )}
      {/* the stove, with knobs on its front, and the pot */}
      <Box size={[0.48, STOVE.top - 0.05, 0.4]} at={[STOVE.x, 0, STOVE.z]} color="#f3f1ea" />
      <Box size={[0.5, 0.03, 0.42]} at={[STOVE.x, STOVE.top - 0.07, STOVE.z]} color={DARK} shadow={false} />
      {[-0.12, 0, 0.12].map((dx) => (
        <Box key={dx} size={[0.05, 0.05, 0.03]} at={[STOVE.x + dx, 0.24, STOVE.z + 0.21]} color="#e8463a" shadow={false} />
      ))}
      <Cyl r={0.17} h={0.17} at={[STOVE.x, STOVE.top + 0.06, STOVE.z]} color={on ? '#c0c8cc' : '#8d8f8f'} />
      <Box size={[0.46, 0.035, 0.06]} at={[STOVE.x, STOVE.top + 0.16, STOVE.z]} color={DARK} shadow={false} />
      <Cyl r={0.14} h={0.02} at={[STOVE.x, STOVE.top + 0.225, STOVE.z]} color="#d9772c" low shadow={false} />
    </group>
  );
}

/** The pressure gauge by the trucks, with a gas flame on top. The level-10 upgrade raises it and sets the flame turning. */
export function GasGauge({ accent, working, big }: { accent: string; working: boolean; big: boolean }) {
  const motion = useMotion();
  const needle = useRef<Group>(null);
  const flame = useRef<Group>(null);
  useFrame(() => {
    const p = working ? 0.18 + motion.intensity * 0.68 + Math.sin(motion.t * 2.3) * 0.03 : 0;
    if (needle.current) needle.current.rotation.z = 2.1 - p * 4.2;
    if (flame.current && big) flame.current.rotation.y = motion.t * 0.8;
  });
  const [x, z] = FUEL.sign.at;
  const foot = big ? 1.5 : 0.75;
  const mid = foot + 0.52;
  return (
    <group position={[x, 0, z]} rotation={[0, Math.PI / 5, 0]}>
      <Static>
        <Box size={[0.7, 0.1, 0.34]} color="#b9bab6" />
        <Cyl r={0.09} h={foot + 0.1} at={[0, 0.05, 0]} color={MAIN} low />
        <Cyl r={0.56} h={0.2} at={[0, mid, 0]} rot={[Math.PI / 2, 0, 0]} color={working ? accent : '#8f8f8c'} center />
        <Cyl r={0.47} h={0.03} at={[0, mid, 0.1]} rot={[Math.PI / 2, 0, 0]} color="#fbfaf5" center shadow={false} />
        {Array.from({ length: 9 }, (_, i) => {
          const a = 2.1 - (i / 8) * 4.2;
          return (
            <group key={i} position={[0, mid, 0.12]} rotation={[0, 0, a]}>
              <Box size={[0.1, 0.1, 0.02]} at={[0, 0.32, 0]} color={!working ? IDLE : i < 5 ? '#4caf6a' : i < 7 ? '#f2c230' : '#e8463a'} shadow={false} />
            </group>
          );
        })}
      </Static>
      <group ref={needle} position={[0, mid, 0.15]}>
        <Static moving single>
          <Box size={[0.05, 0.38, 0.02]} at={[0, -0.06, 0]} color="#2c2c34" shadow={false} />
          <Cyl r={0.07} h={0.03} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" center shadow={false} />
        </Static>
      </group>
      <group ref={flame} position={[0, mid + 0.54, 0]} scale={big ? 1.5 : 1}>
        <Static moving>
          {/* tongues of flame round a warm heart */}
          <Ball r={0.21} at={[0, 0.17, 0]} color={working ? FLAME : '#8f8f8c'} glow={working ? 0.4 : 0} />
          <Cone r={0.17} h={0.58} at={[0, 0.2, 0]} color={working ? FLAME : '#8f8f8c'} />
          {[0, 1, 2, 3].map((i) => (
            <group key={i} rotation={[0, (i * Math.PI) / 2, 0]}>
              <Cone r={0.1} h={i % 2 ? 0.34 : 0.42} at={[0.17, 0.16, 0]} rot={[0, 0, -0.3]} color={working ? '#4f9bff' : '#a5a6a5'} />
              <Ball r={0.09} at={[0.14, 0.12, 0.14]} color={working ? '#ffb13c' : '#b9bab6'} glow={working ? 0.6 : 0} shadow={false} />
            </group>
          ))}
        </Static>
      </group>
    </group>
  );
}

const OVENS = [-1.65, -0.1, 1.45];
const NAAN = 9;
const OVEN_Z = -0.45;
const TABLE_Z = 0.62;

/** A bakery with three gas-fired clay ovens: naans leap out and land on the table. */
export function Tandoor({ accent, health }: ArchetypeProps) {
  const motion = useMotion();
  const naans = useRef<InstancedMesh>(null);
  const flames = useRef<InstancedMesh>(null);
  const guests = useRef<(Group | null)[]>([]);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = FUEL.wash;
  useFrame(() => {
    const n = on ? agentCount(motion, OVENS.length, 1) : 0;
    guests.current.forEach((g, i) => g && (g.visible = i < n));
    for (let i = 0; i < NAAN; i++) {
      const o = i % OVENS.length;
      const p = (motion.t * 0.22 + Math.floor(i / OVENS.length) / 3 + o * 0.11) % 1;
      const f = Math.min(1, p / 0.32);
      dummy.position.set(OVENS[o] + f * 0.12, 0.72 + f * -0.05 + Math.sin(Math.PI * f) * 0.95, OVEN_Z + (TABLE_Z - OVEN_Z) * f);
      dummy.rotation.set(f * Math.PI * 2, 0, 0);
      const size = o < n ? Math.min(1, p * 14, (1 - p) * 8) : 0.0001;
      dummy.scale.set(0.24 * size, 0.035 * size, 0.18 * size);
      dummy.updateMatrix();
      naans.current?.setMatrixAt(i, dummy.matrix);
    }
    dummy.rotation.set(0, 0, 0);
    OVENS.forEach((x, o) => {
      const high = on ? 0.3 + 0.07 * Math.sin(motion.t * 11 + o * 2) : 0.0001;
      dummy.position.set(x, 0.62 + high / 2, OVEN_Z);
      dummy.scale.set(on ? 0.15 : 0.0001, high, on ? 0.15 : 0.0001);
      dummy.updateMatrix();
      flames.current?.setMatrixAt(o, dummy.matrix);
    });
    for (const m of [naans, flames]) if (m.current) m.current.instanceMatrix.needsUpdate = true;
  });
  const clay = on ? '#c97b4b' : '#9a918a';
  const cloth = on ? accent : '#8f8f8c';
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#d9c4a0" shadow={false} />
        {/* the gas pipe behind the ovens, and a branch into each */}
        <Cyl r={0.07} h={4.6} at={[-0.1, 0.18, -1.12]} rot={[0, 0, Math.PI / 2]} color={MAIN} low center />
        {OVENS.map((x) => (
          <group key={x} position={[x, 0.05, OVEN_Z]}>
            <Cyl r={0.05} h={0.4} at={[0, 0.13, -0.5]} rot={[Math.PI / 2, 0, 0]} color={MAIN} low center />
            <Cyl r={0.52} h={0.3} color={clay} />
            <Cyl r={0.44} h={0.24} at={[0, 0.3, 0]} color={clay} />
            <Cyl r={0.34} h={0.08} at={[0, 0.54, 0]} color={on ? '#a85f38' : '#86807a'} />
            <Cyl r={0.26} h={0.02} at={[0, 0.61, 0]} color={on ? '#ff9a3c' : '#4a4f53'} glow={on ? 0.9 : 0} shadow={false} />
          </group>
        ))}
        {/* the table, with a cloth over its front and naans in piles */}
        <Box size={[4.3, 0.44, 0.5]} at={[-0.05, 0.05, TABLE_Z]} color="#a37444" />
        {Array.from({ length: 11 }, (_, i) => (
          <Box key={i} size={[0.39, 0.24, 0.02]} at={[-2.0 + i * 0.39, 0.25, TABLE_Z + 0.26]} color={i % 2 ? '#ffffff' : cloth} shadow={false} />
        ))}
        {on &&
          OVENS.flatMap((x, o) =>
            Array.from({ length: 4 }, (_, k) => <Cyl key={`${o}${k}`} r={0.21 - (k % 2) * 0.02} h={0.035} at={[x + 0.12 + (k % 2) * 0.03, 0.49 + k * 0.038, TABLE_Z]} color={k % 2 ? '#f0c684' : '#dba258'} shadow={false} />),
          )}
        {!on && (
          <group position={[-2.3, 0, 1.05]}>
            <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
            <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
            <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
          </group>
        )}
      </Static>
      {on &&
        [-0.87, 0.68].map((x) => (
          <group key={x} position={[x, 0.05, -0.4]}>
            <OfficeWorker shirt="#f6f4ee" hair="#f6f4ee" />
          </group>
        ))}
      {OVENS.map((x, i) => (
        <group
          key={x}
          position={[x + 0.6, 0.05, 1.05]}
          ref={(el) => {
            guests.current[i] = el;
          }}
        >
          <OfficeWorker shirt={['#3f9a7a', '#d65a5a', '#4f7fd1'][i]} />
        </group>
      ))}
      <instancedMesh ref={naans} args={[GEO.ball, mat('#ecba70'), NAAN]} frustumCulled={false} />
      <instancedMesh ref={flames} args={[GEO.cone, mat(FLAME, 0.6), OVENS.length]} frustumCulled={false} />
    </group>
  );
}
