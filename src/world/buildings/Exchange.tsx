import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshStandardMaterial, type Mesh } from 'three';
import { useMarketVisual } from '../../store/useSimStore';
import { Workers, type Lane } from '../agents';
import { Box, Cone, Cyl, Dome, GEO, Roof, Tree } from '../kit';
import { Static, StaticScope } from '../Static';
import { glowFor } from '../../engine/visual';
import { LightPool } from '../effects/LightPool';
import { ACTIVITY_INTENSITY, createMotion, MotionContext } from '../motion';
import { ambient, wobble } from '../calm';
import { Fountain } from '../scene/District';
import { Sign } from '../scene/SectorSign';
import { ChargingBull } from './Bull';

/*
 * The Exchange and its square: the middle block of the city (layout.ts). The
 * building stands in the centre on a stepped podium. A paved cross runs from it
 * to the middle of each side, with a fountain on the two sides facing the
 * camera, and a garden fills each corner. The front one has the bull.
 */

const GREEN = '#2e7d5b';
const CREAM = '#f6f1e4';
const GOLD = '#e0b040';

/** Width of the paved square; the green strip and the avenues are outside it. */
export const PAVED = 46.4;
/** Half-width of the podium's lowest step. */
const PODIUM = 10;
/** Corner gardens: distance of the middle from the axes, and width. */
const GARDEN = 16.6;
const GARDEN_W = 11.6;
const FOUNTAIN_AT = 16.5;

const CORNERS: [number, number][] = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

/** Trees in the bull's garden, from its middle; the corner facing outward is left to the sign. */
const BULL_TREES: [number, number][] = [
  [-4, -4],
  [4, -4],
  [-4, 4],
];
/** The other gardens have a tree in every corner. */
const GARDEN_TREES: [number, number][] = [...BULL_TREES, [4, 4]];
/** Flowers along the hedges, in patches. */
const BORDER = ['#e8748a', '#fff4e0', '#ffd23f', '#fff4e0', '#e8748a'];

/** Walks round the podium and out along the paved cross. Two at the front come first, so a thin crowd is still in view. */
const LANES: Lane[] = [
  [12.6, -9, 12.6, 9],
  [-9, 12.6, 9, 12.6],
  [13, 5, 22.4, 5],
  [-5, 13, -5, 22.4],
  [20.6, -8, 20.6, 8],
  [-8, 20.6, 8, 20.6],
  [13, -6.5, 22.4, -6.5],
  [6.5, 13, 6.5, 22.4],
  [-12.6, -9, -12.6, 9],
  [-9, -12.6, 9, -12.6],
  [-22, 3, -13, 3],
  [3, -22, 3, -13],
];

/** The columns along one side, two tiles apart; the last one is the corner's. */
const COLUMNS = [-6, -4, -2, 0, 2, 4, 6];
const COLUMN_AT = 7.5;

/**
 * The PSX Exchange landmark: stepped podium, colonnades, golden dome and a
 * beacon. It shows the whole market (SPEC §11): the beacon shines bright when
 * most of the market is up and dim when it's down, a sunlit or shaded patch
 * lies over the square, and the square fills with people, and its fountains
 * rise, as trading gets busier.
 */
export function Exchange() {
  const market = useMarketVisual();
  const motion = useMemo(createMotion, []);
  const beacon = useRef<Mesh>(null);
  const beaconMat = useMemo(() => new MeshStandardMaterial({ color: '#ffe9a8', emissive: '#ffe9a8', emissiveIntensity: 1.4, flatShading: true }), []);
  const target = useRef(market);
  target.current = market;

  useFrame(({ clock }, frameDt) => {
    const dt = Math.min(frameDt, 0.1);
    const m = target.current;
    const k = 1 - Math.exp(-dt * 2);
    motion.intensity += (ACTIVITY_INTENSITY[m.activity] - motion.intensity) * k;
    motion.jitter += ((m.stormy ? 0.6 : 0) - motion.jitter) * k;
    motion.pool += (m.breadth - motion.pool) * (1 - Math.exp(-dt * 1.4));
    motion.speed = 0.4 + motion.intensity;
    motion.t += ambient(dt) * motion.speed;
    if (beacon.current) {
      beacon.current.scale.setScalar(0.62 + wobble(Math.sin(clock.elapsedTime * (1.2 + motion.intensity * 2.5))) * 0.07);
      beaconMat.emissiveIntensity = 0.3 + glowFor(motion.pool) * 1.6;
    }
  });

  return (
    <MotionContext.Provider value={motion}>
      <StaticScope>
        <Static>
          <Box size={[PAVED, 0.08, PAVED]} color="#dccfb2" shadow={false} />
          {/* a darker walk round the podium */}
          <Box size={[27, 0.02, 27]} at={[0, 0.08, 0]} color="#cfc09f" shadow={false} />
        </Static>
        {CORNERS.map(([x, z]) => (
          <Garden key={`${x}${z}`} corner={[x, z]} />
        ))}
        <Building />
        <mesh ref={beacon} geometry={GEO.ball} material={beaconMat} position={[0, 18.1, 0]} />

        {/* flags either side of the two front steps */}
        {[-8.4, -5.6, 5.6, 8.4].map((o, i) => (
          <group key={o}>
            <Flag at={[11, o]} color={i % 2 ? '#ffffff' : GREEN} />
            <Flag at={[o, 11]} color={i % 2 ? '#ffffff' : GREEN} />
          </group>
        ))}
        {[
          [FOUNTAIN_AT, 0],
          [0, FOUNTAIN_AT],
        ].map(([x, z]) => (
          <group key={x} position={[x, 0.08, z]} scale={1.35}>
            <Fountain />
          </group>
        ))}
        <ChargingBull at={[GARDEN - 0.6, 0.14, GARDEN - 0.6]} />
        <Sign at={[GARDEN + 3.2, GARDEN + 3.2]} text="Pakistan Stock Exchange" color={GREEN} />

        <LightPool at={[0, 0.14, 0]} w={PAVED} d={PAVED} />
        <group position={[0, 0.08, 0]}>
          <Workers lanes={LANES} max={36} min={3} office />
        </group>
      </StaticScope>
    </MotionContext.Provider>
  );
}

function Building() {
  return (
    <Static>
      {/* stepped podium */}
      <Box size={[PODIUM * 2, 0.35, PODIUM * 2]} at={[0, 0.08, 0]} color="#d9cfb8" />
      <Box size={[18.8, 0.35, 18.8]} at={[0, 0.43, 0]} color="#e0d6be" />
      <Box size={[17.6, 0.35, 17.6]} at={[0, 0.78, 0]} color="#e6dcc4" />

      {/* main hall, with tall windows and a door on the two sides you can see */}
      <Box size={[12.6, 5, 12.6]} at={[0, 1.13, 0]} color={CREAM} />
      {COLUMNS.slice(0, -1).map((c) => {
        const o = c + 1;
        return (
          <group key={o}>
            <Box size={[0.1, 3, 0.9]} at={[6.3, 2.1, o]} color="#5b8a9c" shadow={false} />
            <Box size={[0.9, 3, 0.1]} at={[o, 2.1, 6.3]} color="#5b8a9c" shadow={false} />
          </group>
        );
      })}
      <Box size={[0.2, 3.3, 1.8]} at={[6.32, 1.13, 0]} color={GREEN} shadow={false} />
      <Box size={[1.8, 3.3, 0.2]} at={[0, 1.13, 6.32]} color={GREEN} shadow={false} />

      {/* colonnades on the two front sides; the back is never seen */}
      {COLUMNS.map((o) => (
        <group key={o}>
          <Cyl r={0.36} h={5} at={[COLUMN_AT, 1.13, o]} color="#fffaf0" low />
          <Cyl r={0.36} h={5} at={[o, 1.13, COLUMN_AT]} color="#fffaf0" low />
        </group>
      ))}
      <Cyl r={0.36} h={5} at={[COLUMN_AT, 1.13, COLUMN_AT]} color="#fffaf0" low />

      <Box size={[16.4, 0.8, 16.4]} at={[0, 6.13, 0]} color={GREEN} />
      <Box size={[15.4, 0.35, 15.4]} at={[0, 6.93, 0]} color={CREAM} />
      {/* a pediment over each front door */}
      <Roof w={8} d={1.6} h={1.9} at={[0, 6.93, 7.4]} color="#d8cba9" />
      <group rotation={[0, Math.PI / 2, 0]}>
        <Roof w={8} d={1.6} h={1.9} at={[0, 6.93, 7.4]} color="#d8cba9" />
      </group>
      <Box size={[11, 1.3, 11]} at={[0, 7.28, 0]} color="#ece4d0" />

      {/* drum, dome and lantern */}
      <Cyl r={4.7} h={2.1} at={[0, 8.58, 0]} color={CREAM} />
      {Array.from({ length: 12 }, (_, i) => {
        const a = ((i + 0.5) / 12) * Math.PI * 2;
        return <Box key={i} size={[0.8, 1.2, 0.14]} at={[Math.sin(a) * 4.68, 9, Math.cos(a) * 4.68]} rot={[0, a, 0]} color="#5b8a9c" shadow={false} />;
      })}
      <Cyl r={4.95} h={0.35} at={[0, 10.68, 0]} color={GREEN} />
      <Dome r={4.5} at={[0, 11.03, 0]} color="#f2c14e" />
      <Cyl r={0.7} h={1} at={[0, 15.3, 0]} color={CREAM} />
      <Cyl r={0.8} h={0.18} at={[0, 16.3, 0]} color={GOLD} />
      <Cyl r={0.16} h={1.2} at={[0, 16.48, 0]} color={GOLD} low />
    </Static>
  );
}

/**
 * A corner garden: a hedged lawn open toward the building, with a round paved
 * middle. The front one is the bull's; the others have a big flower bed with a
 * clipped tree, benches round it, and flowers along the hedges.
 */
function Garden({ corner: [cx, cz] }: { corner: [number, number] }) {
  const edge = GARDEN_W / 2 - 0.25;
  const front = cx > 0 && cz > 0;
  return (
    <group position={[cx * GARDEN, 0, cz * GARDEN]}>
      <Static>
        <Box size={[GARDEN_W, 0.11, GARDEN_W]} color="#84c561" shadow={false} />
        <Box size={[0.5, 0.55, GARDEN_W]} at={[cx * edge, 0.05, 0]} color="#4c9e46" shadow={false} />
        <Box size={[GARDEN_W, 0.55, 0.5]} at={[0, 0.05, cz * edge]} color="#4c9e46" shadow={false} />
        <Cyl r={4.1} h={0.1} at={[0, 0.05, 0]} color="#dccfb2" shadow={false} />
        {!front && (
          <>
            <Cyl r={2.5} h={0.3} at={[0, 0.05, 0]} color="#efe7d3" />
            <Cyl r={2.3} h={0.38} at={[0, 0.05, 0]} color="#e8748a" shadow={false} />
            <Cyl r={1.7} h={0.46} at={[0, 0.05, 0]} color="#fff4e0" shadow={false} />
            <Cyl r={1.15} h={0.54} at={[0, 0.05, 0]} color="#ffd23f" shadow={false} />
            <Cone r={0.8} h={2} at={[0, 0.5, 0]} color="#3f9a3a" />
            {[0, 1, 2, 3].map((i) => {
              const a = (i * Math.PI) / 2;
              return (
                <group key={i} position={[Math.sin(a) * 3.35, 0.14, Math.cos(a) * 3.35]} rotation={[0, a, 0]}>
                  <Box size={[1.3, 0.1, 0.42]} at={[0, 0.24, 0]} color="#b9814f" />
                  <Box size={[1.1, 0.24, 0.26]} color="#efe7d3" shadow={false} />
                </group>
              );
            })}
            {BORDER.map((color, i) => {
              const along = -4.4 + i * 1.5;
              return (
                <group key={i}>
                  <Box size={[0.6, 0.3, 1.3]} at={[cx * (edge - 0.65), 0.05, cz * along]} color={color} shadow={false} />
                  <Box size={[1.3, 0.3, 0.6]} at={[cx * along, 0.05, cz * (edge - 0.65)]} color={color} shadow={false} />
                </group>
              );
            })}
          </>
        )}
      </Static>
      {(front ? BULL_TREES : GARDEN_TREES).map(([x, z]) => (
        <Tree key={`${x}${z}`} at={[x * cx, 0.1, z * cz]} size={1.05} />
      ))}
    </group>
  );
}

/** A flag on a pole, turned to face the camera. */
function Flag({ at: [x, z], color }: { at: [number, number]; color: string }) {
  return (
    <group position={[x, 0.08, z]} rotation={[0, Math.PI / 4, 0]}>
      <Static>
        <Cyl r={0.18} h={0.2} color="#d9cfb8" low />
        <Cyl r={0.05} h={4.4} color="#cfd8dc" low />
        <Box size={[1.2, 0.75, 0.05]} at={[0.65, 3.55, 0]} color={color} />
      </Static>
    </group>
  );
}
