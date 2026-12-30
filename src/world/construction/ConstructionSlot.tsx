import { useContext, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import type { SlotState } from '../../engine/types';
import { Workers } from '../agents';
import { Bend, Box, Cyl, Rope, Tarp, type Vec3 } from '../kit';
import { Static } from '../Static';
import { useMotion } from '../motion';
import { lanesAround, SiteGround } from '../walkways';

interface Props {
  slot: SlotState;
  /** Footprint center (plot coordinates), width along x, depth along z, finished height. */
  at: [number, number];
  w: number;
  d: number;
  h: number;
  /** Which slot of the site this is: the site knows where its crane and boards go. */
  index: number;
  /** What stands there when COMPLETE. */
  children: ReactNode;
  /** The half-built version shown inside the scaffolding. */
  partial: ReactNode;
}

export const STAKE = '#8a5a34';
const CONCRETE = '#bdb8ae';
const SCAFFOLD = '#c9b27a';

/**
 * Generic building site (SPEC §8): EMPTY → STAKED → FOUNDATION → FRAME →
 * COMPLETE. When paused the crane stops, the workers leave and a tarp goes on.
 */
export function ConstructionSlot({ slot, at, w, d, h, index, children, partial }: Props) {
  const { crane, pile } = useContext(SiteGround).spots[index] ?? { crane: null, pile: null };
  const [x, z] = at;
  if (slot.stage === 'EMPTY') return <ReservedPad at={at} w={w} d={d} />;
  if (slot.stage === 'COMPLETE') return <>{children}</>;
  const working = !slot.paused;
  const corners: [number, number][] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
  return (
    <group>
      <group position={[x, 0, z]}>
        {slot.stage === 'STAKED' && (
          <Static>
            {corners.map(([cx, cz]) => (
              <group key={`${cx}${cz}`}>
                <Box size={[0.08, 0.6, 0.08]} at={[cx, 0, cz]} color={STAKE} />
                <Box size={[0.14, 0.1, 0.14]} at={[cx, 0.55, cz]} color="#ff7a1a" shadow={false} />
              </group>
            ))}
            <Box size={[w, 0.03, 0.03]} at={[0, 0.4, d / 2]} color="#ffffff" shadow={false} />
            <Box size={[w, 0.03, 0.03]} at={[0, 0.4, -d / 2]} color="#ffffff" shadow={false} />
            <Box size={[0.03, 0.03, d]} at={[w / 2, 0.4, 0]} color="#ffffff" shadow={false} />
            <Box size={[0.03, 0.03, d]} at={[-w / 2, 0.4, 0]} color="#ffffff" shadow={false} />
          </Static>
        )}
        {slot.stage === 'FOUNDATION' && (
          <Static>
            <Box size={[w, 0.2, d]} color={CONCRETE} />
            {rebar(w).flatMap((rx) =>
              [-d / 4, d / 4].map((rz) => <Cyl key={`${rx}${rz}`} r={0.03} h={0.5} at={[rx, 0.2, rz]} color="#5b4a3a" low shadow={false} />),
            )}
          </Static>
        )}
        {slot.stage === 'FRAME' && (
          <>
            <Static>
              <Box size={[w, 0.2, d]} color={CONCRETE} />
            </Static>
            <group position={[0, 0.2, 0]}>{partial}</group>
            {/* its poles stand on the edge of the slab, all the way round */}
            <Scaffold w={w - 0.06} d={d - 0.06} h={h} foot={0.2} />
          </>
        )}
        {/* paused: the work is covered over, the tarp draped from the top and pegged to the ground */}
        {slot.paused && slot.stage === 'FOUNDATION' && <Tarp w={w + 0.1} d={d + 0.1} top={0.72} drop={0.5} />}
        {slot.paused && slot.stage === 'FRAME' && <Tarp w={w + 0.4} d={d + 0.4} top={h + 0.25} drop={h * 0.55} />}
      </group>
      {pile && <Boards at={[pile.at[0], 0, pile.at[1]]} turned={pile.turned} />}
      {working && <Workers lanes={lanesAround(at, w, d)} max={3} min={2} />}
      {crane && (slot.stage === 'FRAME' || slot.stage === 'FOUNDATION') && <TowerCrane at={[crane[0], 0, crane[1]]} height={h + 3} working={working} />}
    </group>
  );
}

/** An empty pad waiting for its building: pale gravel with corner pegs, so the room to grow is visible. */
function ReservedPad({ at, w, d }: { at: [number, number]; w: number; d: number }) {
  const pegs: [number, number][] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.03, d]} color="#e4dccb" shadow={false} />
        {pegs.map(([px, pz]) => (
          <Box key={`${px}${pz}`} size={[0.1, 0.25, 0.1]} at={[px, 0, pz]} color="#c9b27a" shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** x positions of rebar stubs across a foundation of width w. */
function rebar(w: number): number[] {
  const n = Math.max(2, Math.round(w / 0.8));
  return Array.from({ length: n }, (_, i) => -w / 2 + 0.3 + ((w - 0.6) * i) / (n - 1));
}

const WOOD = ['#d9a566', '#c28a4c', '#e3b67c', '#b57d42'];

/** A stack of boards: each one on its own, with gaps between them, laid in layers on cross-pieces, their ends not quite in line. One lies askew on top. */
export function Boards({ at, turned = false }: { at: Vec3; turned?: boolean }) {
  return (
    <group position={at} rotation={[0, turned ? Math.PI / 2 : 0, 0]}>
      <Static>
        {[0, 1, 2].map((layer) => (
          <group key={layer} position={[0, layer * 0.13, 0]}>
            {[-0.32, 0.32].map((x) => (
              <Box key={x} size={[0.07, 0.06, 0.4]} at={[x, 0, 0]} color="#7d5530" shadow={false} />
            ))}
            {[-0.15, 0, 0.15].map((z, i) => (
              <Box key={z} size={[0.9, 0.07, 0.11]} at={[((layer * 2 + i * 3) % 4) * 0.03 - 0.045, 0.06, z]} color={WOOD[(layer + i * 2 + (i > 1 ? 1 : 0)) % 4]} />
            ))}
          </group>
        ))}
        <Box size={[0.88, 0.06, 0.11]} at={[0, 0.39, 0.02]} rot={[0, 0.3, 0]} color={WOOD[2]} />
      </Static>
    </group>
  );
}

/** Poles at the corners and along the visible faces, with rails at each level. `foot` is how high the ground they stand on is. */
export function Scaffold({ w, d, h, foot = 0 }: { w: number; d: number; h: number; foot?: number }) {
  const poles: [number, number][] = [];
  const nx = Math.max(1, Math.round(w / 1.1));
  for (let i = 0; i <= nx; i++) {
    poles.push([-w / 2 + (w * i) / nx, d / 2], [-w / 2 + (w * i) / nx, -d / 2]);
  }
  poles.push([w / 2, 0], [-w / 2, 0]);
  const levels = Math.max(1, Math.round(h / 0.7));
  return (
    <group position={[0, foot, 0]}>
      <Static>
      {poles.map(([px, pz]) => (
        <Box key={`${px}${pz}`} size={[0.06, h, 0.06]} at={[px, 0, pz]} color={SCAFFOLD} shadow={false} />
      ))}
      {Array.from({ length: levels }, (_, i) => {
        const y = ((i + 1) * h) / levels - 0.03;
        return (
          <group key={i}>
            <Box size={[w, 0.05, 0.05]} at={[0, y, d / 2]} color={SCAFFOLD} shadow={false} />
            <Box size={[w, 0.05, 0.05]} at={[0, y, -d / 2]} color={SCAFFOLD} shadow={false} />
            <Box size={[0.05, 0.05, d]} at={[w / 2, y, 0]} color={SCAFFOLD} shadow={false} />
            <Box size={[0.05, 0.05, d]} at={[-w / 2, y, 0]} color={SCAFFOLD} shadow={false} />
          </group>
        );
      })}
      </Static>
    </group>
  );
}

const CRANE = '#f2b632';
const CRANE_DARK = '#c98e1f';
const CABLE = '#3a3a3a';
/** Half the width of the mast, and the height of one of its lattice frames. */
const MAST = 0.16;
const FRAME_H = 0.5;
/** How far the jib reaches, and the heights of its lower and upper bars above the turntable. */
const JIB = 3.5;
const JIB_LOW = 0.46;
const JIB_TOP = 0.7;
const HEAD: Vec3 = [0, 1.25, 0];
const HOOK: Vec3[] = [
  [0, -0.1, 0],
  [0, -0.17, 0],
  [0.05, -0.22, 0],
  [0, -0.27, 0],
  [-0.05, -0.23, 0],
];

/** The open lattice of the mast: four legs, a frame every so often and a slanting bar across each side. */
function Mast({ height }: { height: number }) {
  const n = Math.max(1, Math.round(height / FRAME_H));
  const step = height / n;
  const corners: [number, number][] = [
    [-MAST, -MAST],
    [MAST, -MAST],
    [MAST, MAST],
    [-MAST, MAST],
  ];
  return (
    <>
      {corners.map(([x, z]) => (
        <Box key={`${x}${z}`} size={[0.07, height, 0.07]} at={[x, 0, z]} color={CRANE} />
      ))}
      {Array.from({ length: n }, (_, i) =>
        corners.map(([x, z], k) => {
          const [x2, z2] = corners[(k + 1) % 4];
          const [low, high] = i % 2 ? [i * step, (i + 1) * step] : [(i + 1) * step, i * step];
          return (
            <group key={`${i}${k}`}>
              <Rope from={[x, low, z]} to={[x2, high, z2]} r={0.022} color={CRANE} />
              <Rope from={[x, (i + 1) * step, z]} to={[x2, (i + 1) * step, z2]} r={0.022} color={CRANE_DARK} />
            </group>
          );
        }),
      )}
    </>
  );
}

/** The jib: two bars below, one above, and zigzag bars between them. */
function Jib() {
  const bays = 7;
  const step = (JIB - MAST) / bays;
  return (
    <>
      {[-0.12, 0.12].map((z) => (
        <Box key={z} size={[JIB - MAST, 0.05, 0.05]} at={[(JIB + MAST) / 2, JIB_LOW - 0.025, z]} color={CRANE} />
      ))}
      <Box size={[JIB - MAST - step / 2, 0.05, 0.05]} at={[(JIB + MAST) / 2 - step / 4, JIB_TOP - 0.025, 0]} color={CRANE} />
      {Array.from({ length: bays }, (_, i) => {
        const x = MAST + i * step;
        return [-0.12, 0.12].map((z) => (
          <group key={`${i}${z}`}>
            <Rope from={[x, JIB_LOW, z]} to={[x + step / 2, JIB_TOP, 0]} r={0.018} color={CRANE} />
            <Rope from={[x + step / 2, JIB_TOP, 0]} to={[x + step, JIB_LOW, z]} r={0.018} color={CRANE} />
          </group>
        ));
      })}
      <Box size={[0.05, 0.05, 0.29]} at={[JIB, JIB_LOW - 0.025, 0]} color={CRANE_DARK} shadow={false} />
    </>
  );
}

/**
 * Yellow tower crane: a lattice mast on a concrete block, the driver's cab, a
 * long arm held up by ties and balanced by concrete weights. While work is on
 * the arm turns, the trolley runs along it and the cable lets a steel beam down
 * and up; when it stops the hook hangs empty.
 */
export function TowerCrane({ at, height, working }: { at: Vec3; height: number; working: boolean }) {
  const motion = useMotion();
  const jib = useRef<Group>(null);
  const trolley = useRef<Group>(null);
  const cable = useRef<Group>(null);
  const hook = useRef<Group>(null);
  useFrame(() => {
    if (!working || !jib.current || !trolley.current || !cable.current || !hook.current) return;
    jib.current.rotation.y = Math.sin(motion.t * 0.25) * 1.2;
    trolley.current.position.x = 2.3 + Math.sin(motion.t * 0.37) * 0.8;
    const drop = 1.1 + Math.sin(motion.t * 0.6) * 0.45;
    cable.current.scale.y = drop;
    hook.current.position.y = -drop;
  });
  return (
    <group position={at}>
      <Static>
        <Box size={[0.7, 0.16, 0.7]} color="#8d877d" />
        <Box size={[0.52, 0.12, 0.52]} at={[0, 0.16, 0]} color="#a8a298" />
        <group position={[0, 0.25, 0]}>
          <Mast height={height} />
        </group>
      </Static>
      <group ref={jib} position={[0, height + 0.25, 0]}>
        <Static moving>
          <Cyl r={0.25} h={0.1} color="#6d675f" />
          <Box size={[0.36, 0.34, 0.36]} at={[0, 0.1, 0]} color={CRANE} />
          {/* the driver's cab, hung beside the mast and looking along the arm */}
          <Box size={[0.36, 0.38, 0.28]} at={[0.12, 0.06, 0.32]} color="#fbf7ec" />
          <Box size={[0.3, 0.2, 0.3]} at={[0.17, 0.18, 0.32]} color="#4a6b7d" shadow={false} />
          <Box size={[0.42, 0.04, 0.34]} at={[0.12, 0.44, 0.32]} color={CRANE_DARK} shadow={false} />
          <Jib />
          {/* the short arm behind, with the weights that balance the long one */}
          <Box size={[1.35, 0.06, 0.34]} at={[-0.8, JIB_LOW - 0.03, 0]} color={CRANE} />
          {[-0.98, -1.16, -1.34].map((x) => (
            <Box key={x} size={[0.15, 0.46, 0.3]} at={[x, 0.08, 0]} color="#a8a298" />
          ))}
          {/* the peak, and the ties that hold both arms up */}
          {[-MAST, MAST].flatMap((x) => [-0.12, 0.12].map((z) => <Rope key={`${x}${z}`} from={[x, 0.42, z]} to={HEAD} r={0.028} color={CRANE} />))}
          <Rope from={HEAD} to={[2.55, JIB_TOP, 0]} r={0.016} color={CABLE} />
          <Rope from={HEAD} to={[1.2, JIB_TOP, 0]} r={0.016} color={CABLE} />
          <Rope from={HEAD} to={[-1.3, JIB_LOW + 0.04, 0]} r={0.016} color={CABLE} />
          <Box size={[0.09, 0.09, 0.09]} at={[0, HEAD[1] - 0.02, 0]} color="#d94b3d" shadow={false} />
        </Static>
        <group ref={trolley} position={[2.3, JIB_LOW - 0.03, 0]}>
          <Static moving single>
            <Box size={[0.26, 0.08, 0.32]} at={[0, -0.08, 0]} color="#6d675f" />
          </Static>
          <group ref={cable} scale={[1, 1.1, 1]}>
            <Static moving single cast={false}>
              <Box size={[0.022, 1, 0.022]} at={[-0.04, -1, 0]} color={CABLE} shadow={false} />
              <Box size={[0.022, 1, 0.022]} at={[0.04, -1, 0]} color={CABLE} shadow={false} />
            </Static>
          </group>
          <group ref={hook} position={[0, -1.1, 0]}>
            <Static moving single>
              <Box size={[0.16, 0.14, 0.1]} at={[0, -0.12, 0]} color="#d94b3d" />
              <Bend path={HOOK} r={0.02} color={CABLE} sides={6} />
              {working && (
                <>
                  {[-0.38, 0.38].map((x) => (
                    <Rope key={x} from={[0, -0.26, 0]} to={[x, -0.5, 0]} r={0.014} color={CABLE} />
                  ))}
                  {/* a steel beam: two flat faces and a web between */}
                  <Box size={[1.1, 0.04, 0.16]} at={[0, -0.54, 0]} color="#b0563c" />
                  <Box size={[1.1, 0.12, 0.05]} at={[0, -0.66, 0]} color="#94452f" />
                  <Box size={[1.1, 0.04, 0.16]} at={[0, -0.7, 0]} color="#b0563c" />
                </>
              )}
            </Static>
          </group>
        </group>
      </group>
    </group>
  );
}
