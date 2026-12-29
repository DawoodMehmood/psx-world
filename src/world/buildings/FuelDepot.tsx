import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, DoubleSide, MeshStandardMaterial, Object3D, type Group, type InstancedMesh } from 'three';
import { SITE_TIERS, type Fuel } from '../../config/companies';
import { HEALTH, type SlotState } from '../../engine/types';
import { crewMax, movingVehicles } from '../../engine/visual';
import { FuelTruck, OfficeWorker, Workers, type Lane } from '../agents';
import { UpgradeSite } from '../construction/UpgradeSite';
import { Ball, Box, Cone, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { agentCount, useMotion } from '../motion';
import { Static } from '../Static';
import { newCars, roadAt, stepCars } from './forecourt';
import { FuelGoods } from './fuels';
import { GasGauge, GasHomes, Tandoor } from './GasNetwork';
import { Fleet, paints, Product } from './products';
import { BAY_Z, BayLines, BayVehicles, ClosedBay, DOCK_X, isBuilt, openBays, runningCount, Slots, TIER_BAYS, upgradeDone, Weeds, type SlotDesign } from './shared';
import { FUEL } from './siteFootprints';
import { fuelTankHeight } from './sitePlan';
import type { ArchetypeProps } from './types';
import { Many } from '../movers';

/*
 * Fuel depot and petrol station on the shared plan (see shared.tsx): origin at
 * the lot's back corner, rows growing toward the camera.
 *
 *   back edge    the main tank, a second one, and the pump house with the
 *                pipes to the trucks
 *   truck bays   an arm swings over each tanker while it loads
 *   front row    a yard of goods and the petrol station: cars come in from the
 *                side street, fill up and leave again (forecourt.ts)
 *
 * Behind it come a car wash and more tanks (tier 2), then a shop with a tea
 * garden, more tanks and a second yard (tier 3).
 *
 * What the company sells changes the tanks, the goods in the yard and the
 * trucks. A gas network sells to homes and not to drivers, so it has a street
 * of kitchens, a pressure gauge and a tandoor bakery in place of the station,
 * the price sign and the car wash (GasNetwork.tsx).
 *
 * Activity sets the cars at the pumps, how fast the main tank empties and
 * fills, the car wash and how many trucks load. Decline drains the newest tanks
 * and closes bays; a struggling station has its lights off, bags over all pumps
 * but one, and rusting tanks.
 */

/** The upgrades, in ladder order (levels 3, 6 and 10), as they show on a fuel site. */
const TALL_TANK = 0;
const SOLAR_ROOF = 1;
const BIG_SIGN = 2;

const TANK_SLOT = [0, 2, 3];
const SHELL = '#f7f8f6';
const STEEL = '#8b959c';
const DARK = '#4c555d';
const PIPE = '#d9b23a';
const INTAKE = '#e8ebe9';
const CONCRETE = '#b9bab6';
const TARMAC = '#8a8c90';
const IDLE = '#a5a6a5';
const RUST = '#a8835e';

const LANES: Lane[][] = [
  [
    [11.15, 0.8, 11.15, 4.6],
    [4.0, 3.5, 9.6, 3.5],
  ],
  [
    [11.15, 6.9, 11.15, 9.6],
    [5.0, 6.62, 10.6, 6.62],
  ],
  [
    [11.15, 10.4, 11.15, 13.6],
    [6.2, 10.4, 6.2, 13.5],
  ],
];

const dummy = new Object3D();
/** A tank's wall with no lid, seen from both sides: its floating roof goes up and down inside. */
const WALL = new CylinderGeometry(1, 1, 1, 26, 1, true);
const WALL_PAINT = new MeshStandardMaterial({ color: SHELL, roughness: 0.85, flatShading: true, side: DoubleSide });

const pad = (p: { at: readonly [number, number]; w: number; d: number }, children?: React.ReactNode) => (
  <group position={[p.at[0], 0, p.at[1]]}>
    <Static>
      <Box size={[p.w, 0.06, p.d]} color={CONCRETE} shadow={false} />
      {children}
    </Static>
  </group>
);

const tankSlot = (index: number, h: number, crane: [number, number]): SlotDesign => {
  const p = FUEL.tanks[index];
  return {
    at: [p.at[0], p.at[1]],
    w: p.w,
    d: p.d,
    h,
    crane,
    built: (props) => <Tanks index={index} {...props} />,
    partial: () => pad(p, (index === 0 ? [0] : [-1, 1]).map((x) => <Cyl key={x} r={index === 0 ? 0.95 : 0.8} h={0.6} at={[x, 0.06, 0]} color={STEEL} />)),
  };
};

const SLOTS: SlotDesign[] = [
  tankSlot(0, 2.4, [6.75, 2.35]),
  {
    at: [FUEL.wash.at[0], FUEL.wash.at[1]],
    w: FUEL.wash.w,
    d: FUEL.wash.d,
    h: 1.5,
    crane: [5.1, 9.7],
    built: (p) => <CarWash {...p} />,
    partial: () => pad(FUEL.wash, [-1.3, 0, 1.3].flatMap((x) => [-0.95, 0.05].map((z) => <Box key={`${x}${z}`} size={[0.12, 0.8, 0.12]} at={[x, 0.06, z]} color={STEEL} />))),
  },
  tankSlot(1, 1.6, [4.95, 7.2]),
  tankSlot(2, 1.5, [6.4, 10.3]),
  {
    at: [FUEL.shop.at[0], FUEL.shop.at[1]],
    w: FUEL.shop.w,
    d: FUEL.shop.d,
    h: 1.5,
    crane: [5.95, 13.6],
    built: (p) => <Shop {...p} />,
    partial: () => pad(FUEL.shop, <Box size={[2.6, 0.5, 0.14]} at={[-0.7, 0.06, -1.3]} color="#e6d9c2" />),
  },
  {
    at: [FUEL.yards[1].at[0], FUEL.yards[1].at[1]],
    w: FUEL.yards[1].w,
    d: FUEL.yards[1].d,
    h: 0.7,
    crane: [11.0, 12.5],
    built: (p) => <Yard index={1} {...p} />,
    partial: () => pad(FUEL.yards[1]),
  },
];

const GAS_SLOTS: SlotDesign[] = SLOTS.map((s, i) =>
  i === 1 ? { ...s, built: (p) => <Tandoor {...p} />, partial: () => pad(FUEL.wash, [-1.65, -0.1, 1.45].map((x) => <Cyl key={x} r={0.52} h={0.3} at={[x, 0.06, -0.45]} color="#c97b4b" />)) } : s,
);

export function FuelDepot(props: ArchetypeProps) {
  const { scale, accent, seed, health, tier, fuel = 'petrol' } = props;
  const h = HEALTH.indexOf(health);
  const bays = BAY_Z.slice(0, TIER_BAYS[tier - 1]);
  const open = openBays(h, bays);
  const working = h > 0;
  const top = fuelTankHeight(scale, upgradeDone(props, TALL_TANK));
  const { tank, canopy, sign, gas } = FUEL;
  const network = fuel === 'gas';
  const solar = upgradeDone(props, SOLAR_ROOF);
  const big = upgradeDone(props, BIG_SIGN);
  return (
    <group>
      <MainTank top={top} accent={accent} fuel={fuel} working={working} />
      <PumpHouse accent={accent} working={working} fuel={fuel} />
      {network ? (
        <>
          <GasHomes accent={accent} working={working} solar={solar} />
          <GasGauge accent={accent} working={working} big={big} />
        </>
      ) : (
        <>
          <Station accent={accent} working={working} solar={solar} />
          <Cars accent={accent} seed={seed} working={working} />
          <Sign accent={accent} working={working} big={big} />
        </>
      )}
      <Yard index={0} {...props} />

      <UpgradeSite state={props.upgrades[TALL_TANK]} at={[tank.at[0], tank.at[1]]} w={3.2} d={3.2} h={fuelTankHeight(scale, true)} />
      <UpgradeSite state={props.upgrades[SOLAR_ROOF]} at={[canopy.at[0], network ? gas.homeZ : canopy.at[1]]} w={canopy.w} d={network ? 1.2 : canopy.d} h={1.6} />
      <UpgradeSite state={props.upgrades[BIG_SIGN]} at={[sign.at[0], sign.at[1]]} w={1.0} d={0.7} h={3.4} />

      {bays.map((z) => (
        <Static key={z}>
          <BayLines z={z} />
          {!open.includes(z) && <ClosedBay z={z} />}
        </Static>
      ))}
      {fuel === 'petrol' && <LoadingArms bays={bays} open={open.length} />}
      <BayVehicles bays={open} speed={TRIP.speed} stagger={TRIP.stagger} arriveEnd={TRIP.arrive} departStart={TRIP.depart} vehicle={(i) => <FuelTruck cab={i % 2 === 0 ? accent : '#f3f1ea'} accent={accent} fuel={fuel} />} />

      <Slots designs={network ? GAS_SLOTS : SLOTS} props={props} />

      <Workers lanes={LANES.slice(0, tier).flat()} max={crewMax(3 + tier * 2, h)} />
      {h <= 0 && <Weeds depth={SITE_TIERS.fuel[tier - 1].depth} seed={seed} />}
    </group>
  );
}

// ── storage ──────────────────────────────────────────────────────────────────

const [TX, TZ] = FUEL.tank.at;
const TANK_R = 1.4;
const COLUMNS = 8;

/** How full the main tank is, from 0 to 1: trucks draw it down, the pipeline fills it up again. */
const level = (t: number) => 0.55 + 0.4 * Math.sin(t * 0.22) * Math.cos(t * 0.05);

/**
 * The sector's signature. Petrol and engine oil: an open tank whose roof floats
 * on the fuel, so you see it sink and rise. A gas network: a gasholder, a bell
 * that rises inside a ring of columns as it fills. Bottled gas: a ball on legs.
 */
function MainTank({ top, accent, fuel, working }: { top: number; accent: string; fuel: Fuel; working: boolean }) {
  const motion = useMotion();
  const roof = useRef<Group>(null);
  const holder = fuel === 'gas';
  useFrame(() => {
    if (!roof.current) return;
    const full = working ? level(motion.t) : 0.06;
    roof.current.position.y = holder ? 0.95 + full * (top - 1.15) : top - 1.75 + full * 1.55;
  });
  const paint = working ? accent : RUST;
  if (fuel === 'cylinders') {
    const y = top - 1.25;
    return (
      <group position={[TX, 0, TZ]}>
        <Static>
          <Cyl r={FUEL.tank.r} h={0.08} color={CONCRETE} shadow={false} />
          <Ball r={1.25} at={[0, y, 0]} color={SHELL} />
          <Cyl r={1.29} h={0.16} at={[0, y - 0.08, 0]} color={paint} shadow={false} />
          {Array.from({ length: 6 }, (_, i) => {
            const a = (i * Math.PI) / 3 + 0.26;
            return <Cyl key={i} r={0.09} h={y} at={[Math.cos(a) * 1.2, 0.08, Math.sin(a) * 1.2]} color={STEEL} low />;
          })}
          <Cyl r={0.3} h={0.16} at={[0, top - 0.04, 0]} color={DARK} low />
          {/* a ladder up to the band */}
          <Box size={[0.24, y + 0.08, 0.04]} at={[Math.SQRT1_2 * 1.31, 0.04, Math.SQRT1_2 * 1.31]} rot={[0, Math.PI / 4, 0]} color="#f2c230" />
        </Static>
      </group>
    );
  }
  return (
    <group position={[TX, 0, TZ]}>
      <Static>
        <Cyl r={FUEL.tank.r} h={0.08} color={CONCRETE} shadow={false} />
        {holder ? (
          <>
            <Cyl r={TANK_R} h={0.9} at={[0, 0.08, 0]} color={SHELL} />
            <Cyl r={TANK_R + 0.03} h={0.16} at={[0, 0.74, 0]} color={paint} shadow={false} />
            {Array.from({ length: COLUMNS }, (_, i) => {
              const a = ((i + 0.5) / COLUMNS) * Math.PI * 2;
              const b = ((i + 1.5) / COLUMNS) * Math.PI * 2;
              const at = (angle: number, y: number): Vec3 => [Math.cos(angle) * 1.47, y, Math.sin(angle) * 1.47];
              return (
                <group key={i}>
                  <Cyl r={0.07} h={top + 0.15} at={at(a, 0.08)} color={paint} low />
                  <Ball r={0.1} at={at(a, top + 0.26)} color="#f3f1ea" shadow={false} />
                  {[0.99, 0.6].map((f) => (
                    <Rope key={f} from={at(a, 0.08 + top * f)} to={at(b, 0.08 + top * f)} color={paint} r={0.05} shadow />
                  ))}
                </group>
              );
            })}
          </>
        ) : (
          <>
            <mesh geometry={WALL} material={WALL_PAINT} position={[0, 0.08 + top / 2, 0]} scale={[TANK_R, top, TANK_R]} castShadow receiveShadow />
            <mesh geometry={WALL} material={mat(paint)} position={[0, top - 0.75, 0]} scale={[TANK_R + 0.03, 0.9, TANK_R + 0.03]} />
            {/* a white drop on the band, toward the camera */}
            <group position={[Math.SQRT1_2 * (TANK_R + 0.02), top - 0.9, Math.SQRT1_2 * (TANK_R + 0.02)]} rotation={[0, Math.PI / 4, 0]} scale={[1, 1, 0.25]}>
              <Ball r={0.22} color="#ffffff" shadow={false} />
              <Cone r={0.19} h={0.38} at={[0, 0.1, 0]} color="#ffffff" />
            </group>
            {[0.2, 0.45].map((f) => (
              <mesh key={f} geometry={WALL} material={mat('#cfd3d1')} position={[0, top * f, 0]} scale={[TANK_R + 0.02, 0.05, TANK_R + 0.02]} />
            ))}
            {/* the rim, with a rail round it */}
            {Array.from({ length: 26 }, (_, i) => {
              const a = ((i + 0.5) / 26) * Math.PI * 2;
              return <Box key={i} size={[0.1, 0.07, 0.36]} at={[Math.cos(a) * TANK_R, 0.06 + top, Math.sin(a) * TANK_R]} rot={[0, -a, 0]} color={STEEL} />;
            })}
            <Steps r={TANK_R + 0.12} top={top} from={1.15} to={2.75} />
            {!working &&
              [0.9, 1.25, 0.15].map((a, i) => (
                <Box key={a} size={[0.2, 0.5 + i * 0.25, 0.04]} at={[Math.sin(a) * (TANK_R + 0.01), top - 1.3 - i * 0.12, Math.cos(a) * (TANK_R + 0.01)]} rot={[0, a, 0]} color={RUST} shadow={false} />
              ))}
          </>
        )}
      </Static>
      <group ref={roof}>
        <Static moving>
          {holder ? (
            <>
              {/* as long as its whole climb, so it never leaves the base; what isn't out yet is inside it and under the ground */}
              <Cyl r={1.26} h={top} at={[0, -top, 0]} color="#dfe5e6" />
              {[0.12, 0.92, 1.72].filter((y) => y < top).map((y) => (
                <Cyl key={y} r={1.28} h={0.1} at={[0, -y, 0]} color={paint} shadow={false} />
              ))}
              <Cone r={1.26} h={0.3} color="#cfd6d8" />
              <Cyl r={0.12} h={0.2} at={[0, 0.25, 0]} color={DARK} low />
            </>
          ) : (
            <>
              <Cyl r={TANK_R - 0.05} h={0.1} color="#7f8b93" />
              <Cyl r={TANK_R - 0.34} h={0.05} at={[0, 0.09, 0]} color="#c4cbcf" shadow={false} />
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <Cyl key={i} r={0.07} h={0.16} at={[Math.cos(i * 1.047) * 0.8, 0.1, Math.sin(i * 1.047) * 0.8]} color={DARK} low shadow={false} />
              ))}
              <Cyl r={0.16} h={0.16} at={[0, 0.1, 0]} color={paint} low shadow={false} />
            </>
          )}
        </Static>
      </group>
    </group>
  );
}

/** Steps up round a tank, on the side the camera sees: angles from +x toward +z. */
function Steps({ r, top, from, to }: { r: number; top: number; from: number; to: number }) {
  const n = Math.round(top / 0.14);
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const a = to - ((to - from) * i) / (n - 1);
        return <Box key={i} size={[0.24, 0.05, 0.16]} at={[Math.cos(a) * r, ((i + 1) / n) * top, Math.sin(a) * r]} rot={[0, -a, 0]} color="#f2c230" shadow={false} />;
      })}
    </>
  );
}

/** Smaller tanks: upright for petrol and oil, lying down for gas. The newest are drained first when health falls; the main tank counts first and is never closed. */
function Tanks({ index, accent, health, slots, fuel = 'petrol' }: ArchetypeProps & { index: number }) {
  const { at, w, d } = FUEL.tanks[index];
  const h = HEALTH.indexOf(health);
  const built = 1 + TANK_SLOT.filter((s) => isBuilt(slots as SlotState[], s)).length;
  const running = index + 1 < runningCount(h, built);
  const band = !running ? '#7d8083' : h <= 0 ? RUST : accent;
  const shell = running ? SHELL : IDLE;
  const single = index === 0;
  const high = single ? 1.75 : index === 1 ? 1.15 : 1.05;
  const r = single ? 1.0 : 0.82;
  const lying = fuel === 'gas' || fuel === 'cylinders';
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.06, d]} color={CONCRETE} shadow={false} />
        {/* a low wall round it, to hold a leak */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <Box size={[w, 0.16, 0.07]} at={[0, 0.06, s * (d / 2 - 0.035)]} color="#d3d3cd" shadow={false} />
            <Box size={[0.07, 0.16, d]} at={[s * (w / 2 - 0.035), 0.06, 0]} color="#d3d3cd" shadow={false} />
          </group>
        ))}
        {lying
          ? (single ? [-0.5, 0.5] : [-0.42, 0.42]).map((z) => {
              const long = w - 0.95;
              const y = single ? 0.8 : 0.62;
              const fat = single ? 0.42 : 0.34;
              return (
                <group key={z} position={[0, y, z]}>
                  <Cyl r={fat} h={long} rot={[0, 0, Math.PI / 2]} color={shell} center />
                  {[-1, 1].map((s) => (
                    <group key={s}>
                      <Ball r={fat} at={[(s * long) / 2, 0, 0]} color={shell} />
                      <Cyl r={fat + 0.02} h={0.14} at={[s * long * 0.32, 0, 0]} rot={[0, 0, Math.PI / 2]} color={band} center shadow={false} />
                      <Box size={[0.16, y - 0.06, fat * 1.5]} at={[s * long * 0.32, 0.06 - y, 0]} color={DARK} />
                    </group>
                  ))}
                  <Cyl r={0.09} h={0.16} at={[0, fat - 0.02, 0]} color={DARK} low shadow={false} />
                </group>
              );
            })
          : (single ? [0] : [-1, 1]).map((x) => (
              <group key={x} position={[x, 0.06, 0]}>
                <Cyl r={r} h={high} color={shell} />
                <Cyl r={r + 0.02} h={0.26} at={[0, high - 0.42, 0]} color={band} shadow={false} />
                <Cone r={r + 0.02} h={0.3} at={[0, high, 0]} color={running ? '#d5d9d8' : '#939594'} />
                <Cyl r={0.07} h={0.2} at={[0, high + 0.24, 0]} color={DARK} low shadow={false} />
                <Box size={[0.2, high, 0.03]} at={[r * 0.72, 0, r * 0.72]} rot={[0, Math.PI / 4, 0]} color="#f2c230" shadow={false} />
              </group>
            ))}
        {!running && <RedTag at={[-w / 2 + 0.35, d / 2 + 0.1]} />}
      </Static>
    </group>
  );
}

const RedTag = ({ at: [x, z] }: { at: [number, number] }) => (
  <group position={[x, 0, z]}>
    <Box size={[0.06, 0.7, 0.06]} color="#5b554d" shadow={false} />
    <Box size={[0.36, 0.24, 0.04]} at={[0, 0.5, 0.02]} color="#e8463a" shadow={false} />
    <Box size={[0.24, 0.05, 0.05]} at={[0, 0.6, 0.04]} color="#ffffff" shadow={false} />
  </group>
);

/** Where a pipe goes under the ground: an elbow, a leg down and a collar round its foot. */
const Bend = ({ at: [x, y, z], color }: { at: Vec3; color: string }) => (
  <>
    <Ball r={0.11} at={[x, y, z]} color={color} shadow={false} />
    <Cyl r={0.08} h={y} at={[x, 0, z]} color={color} low />
    <Cyl r={0.15} h={0.07} at={[x, 0, z]} color={DARK} low shadow={false} />
  </>
);

/** The front of the two pumps, where their wheels turn. */
const FACE = 2.7;

/** The pump house, two pumps with turning wheels before it, and the pipes in and out. */
function PumpHouse({ accent, working, fuel }: { accent: string; working: boolean; fuel: Fuel }) {
  const motion = useMotion();
  const wheels = useRef<(Group | null)[]>([]);
  const { at, w, d } = FUEL.pumpHouse;
  const { z, front, from, to, pumps: [intake, outlet] } = FUEL.pipes;
  const wall = at[1] + d / 2;
  const lead = fuel === 'gas' ? front : z;
  // into the wall of the main tank; a ball on legs has none, so there it comes up from the ground
  const start = fuel === 'cylinders' ? from : 3.0;
  useFrame(() => {
    if (working) wheels.current.forEach((g) => g && (g.rotation.z = -motion.t * 3));
  });
  const y = 0.3;
  return (
    <>
      <Static>
        <group position={[at[0], 0, at[1]]}>
          <Box size={[w, 0.95, d]} color="#f1e7d2" />
          <Box size={[w + 0.03, 0.16, d + 0.03]} color={STEEL} shadow={false} />
          <Box size={[w + 0.12, 0.13, d + 0.12]} at={[0, 0.95, 0]} color={accent} />
          {/* the door between the two pipes, a window over each, and a collar where each goes through the wall */}
          <Box size={[0.4, 0.66, 0.04]} at={[0, 0.05, d / 2 + 0.01]} color={DARK} shadow={false} />
          {[intake, outlet].map((x) => (
            <group key={x} position={[x - at[0], 0, d / 2 + 0.01]}>
              <Box size={[0.44, 0.24, 0.04]} at={[0, 0.6, 0]} color={working ? '#ffe27a' : '#5b6f86'} glow={working ? 0.5 : 0} shadow={false} />
              <Cyl r={0.14} h={0.08} at={[0, y, 0.03]} rot={[Math.PI / 2, 0, 0]} color={DARK} low center shadow={false} />
            </group>
          ))}
          <Box size={[0.04, 0.3, 0.8]} at={[w / 2 + 0.01, 0.42, 0]} color={working ? '#ffe27a' : '#5b6f86'} glow={working ? 0.5 : 0} shadow={false} />
          <Cyl r={0.13} h={0.4} at={[0.5, 1.08, -0.3]} color={STEEL} low />
          <Cyl r={0.18} h={0.06} at={[0.5, 1.46, -0.3]} color={DARK} low shadow={false} />
        </group>
        {/* the white pipe: out of the main tank, into the first pump */}
        <Cyl r={0.08} h={intake - start} at={[(start + intake) / 2, y, z]} rot={[0, 0, Math.PI / 2]} color={INTAKE} low center />
        <Cyl r={0.08} h={z - wall} at={[intake, y, (z + wall) / 2]} rot={[Math.PI / 2, 0, 0]} color={INTAKE} low center />
        <Ball r={0.11} at={[intake, y, z]} color={INTAKE} shadow={false} />
        {fuel === 'cylinders' ? <Bend at={[start, y, z]} color={INTAKE} /> : <Cyl r={0.13} h={0.08} at={[3.2, y, z]} rot={[0, 0, Math.PI / 2]} color={DARK} low center shadow={false} />}
        {[4.1, 5.9].map((x) => (
          <Box key={x} size={[0.12, y - 0.04, 0.24]} at={[x, 0, z]} color={DARK} shadow={false} />
        ))}
        {/* the yellow pipe: out of the second pump, and under the ground to the trucks or back to the homes of a gas network */}
        <Cyl r={0.08} h={lead - wall} at={[outlet, y, (lead + wall) / 2]} rot={[Math.PI / 2, 0, 0]} color={PIPE} low center />
        <Ball r={0.11} at={[outlet, y, lead]} color={PIPE} shadow={false} />
        {fuel !== 'gas' && (
          <>
            <Cyl r={0.08} h={to - outlet} at={[(outlet + to) / 2, y, lead]} rot={[0, 0, Math.PI / 2]} color={PIPE} low center />
            <Bend at={[to, y, lead]} color={PIPE} />
          </>
        )}
        {FUEL.pipes.pumps.map((x) => (
          <Box key={x} size={[0.42, 0.4, 0.36]} at={[x, 0, FACE - 0.21]} color={working ? accent : IDLE} />
        ))}
        {/* a valve with a red wheel */}
        <Cyl r={0.12} h={0.24} at={[4.9, y - 0.12, z]} color={DARK} low />
        <Cyl r={0.17} h={0.04} at={[4.9, y + 0.24, z]} color="#e8463a" low shadow={false} />
        <Cyl r={0.025} h={0.2} at={[4.9, y + 0.08, z]} color={DARK} low shadow={false} />
      </Static>
      {FUEL.pipes.pumps.map((x, i) => (
        <group
          key={x}
          position={[x, 0.24, FACE]}
          ref={(el) => {
            wheels.current[i] = el;
          }}
        >
          <Static moving single>
            <Cyl r={0.16} h={0.04} rot={[Math.PI / 2, 0, 0]} color="#f3f1ea" center />
            <Box size={[0.28, 0.05, 0.05]} at={[0, -0.025, 0.005]} color="#e8463a" shadow={false} />
          </Static>
        </group>
      ))}
    </>
  );
}

/** The trucks' round, given to BayVehicles too, so that the arms know when a truck stands in its bay. */
const TRIP = { speed: 0.05, stagger: 0.37, arrive: 0.27, depart: 0.68 };

/** An arm at each bay: it swings over the tanker once it has stopped, and back before it leaves. */
function LoadingArms({ bays, open }: { bays: number[]; open: number }) {
  const motion = useMotion();
  const arms = useRef<(Group | null)[]>([]);
  useFrame(() => {
    const moving = movingVehicles(motion.intensity, open);
    arms.current.forEach((g, i) => {
      if (!g) return;
      const p = (motion.t * TRIP.speed + i * TRIP.stagger) % 1;
      const ease = (f: number) => {
        const c = Math.max(0, Math.min(1, f));
        return c * c * (3 - 2 * c);
      };
      // with no truck on the move one stands in the first bay
      const over = moving === 0 ? (i === 0 ? 1 : 0) : i < moving ? ease((p - TRIP.arrive) / 0.06) * (1 - ease((p - TRIP.depart + 0.07) / 0.06)) : 0;
      g.rotation.y = (-over * Math.PI) / 2;
    });
  });
  return (
    <>
      <Static>
        {bays.map((z) => (
          <group key={z} position={[ARM_X, 0, z - ARM_BACK]}>
            <Cyl r={0.07} h={1.62} color={DARK} low />
            <Cyl r={0.12} h={0.12} at={[0, 0.02, 0]} color={PIPE} low shadow={false} />
          </group>
        ))}
      </Static>
      {bays.map((z, i) => (
        <group
          key={z}
          position={[ARM_X, 1.62, z - ARM_BACK]}
          ref={(el) => {
            arms.current[i] = el;
          }}
        >
          <Static moving single>
            <Cyl r={0.11} h={0.16} at={[0, -0.02, 0]} color={DARK} low />
            <Box size={[ARM_BACK + 0.06, 0.09, 0.09]} at={[ARM_BACK / 2, 0.02, 0]} color={PIPE} />
            <Cyl r={0.05} h={0.36} at={[ARM_BACK, -0.32, 0]} color="#2f363c" low />
          </Static>
        </group>
      ))}
    </>
  );
}
const ARM_X = DOCK_X - 0.62;
const ARM_BACK = 0.74;

// ── the petrol station ───────────────────────────────────────────────────────

const ROOF_Y = 1.24;
const LIT = '#fff3c4';

/** The road, the island with its pumps, and the roof over it in the company's color. */
function Station({ accent, working, solar }: { accent: string; working: boolean; solar: boolean }) {
  const { canopy, pumps, road } = FUEL;
  const [cx, cz] = canopy.at;
  const mid = (road.front + road.back) / 2;
  const wide = road.front - road.back + 0.42;
  return (
    <Static>
      {/* tarmac: round at the left end, with the way in and out on the right */}
      <Box size={[11.3 - road.turn, 0.03, wide]} at={[(11.3 + road.turn) / 2, 0, mid]} color={TARMAC} shadow={false} />
      <Cyl r={wide / 2} h={0.03} at={[road.turn, 0, mid]} color={TARMAC} shadow={false} />
      <Box size={[2.7, 0.03, 0.84]} at={[12.65, 0, 5.57]} color={TARMAC} shadow={false} />
      {[11.7, 12.5, 13.3].map((x) => (
        <Box key={x} size={[0.4, 0.01, 0.04]} at={[x, 0.03, 5.57]} color="#f4f4f0" shadow={false} />
      ))}
      {/* the island */}
      <Box size={[canopy.w - 0.2, 0.12, 0.5]} at={[cx, 0.03, cz]} color="#e4e3dd" shadow={false} />
      <Box size={[canopy.w - 0.2, 0.04, 0.52]} at={[cx, 0.06, cz]} color={accent} shadow={false} />
      {pumps.map((x, i) => (
        <Pump key={x} at={[x, 0.15, cz]} accent={accent} bagged={!working && i !== pumps.length - 1} />
      ))}
      {[-1, 1].map((s) => (
        <Box key={s} size={[0.16, ROOF_Y, 0.16]} at={[cx + s * (canopy.w / 2 - 0.45), 0.12, cz]} color="#f3f1ea" />
      ))}
      <Box size={[canopy.w, 0.2, canopy.d]} at={[cx, ROOF_Y + 0.12, cz]} color={working ? accent : '#8f8f8c'} />
      <Box size={[canopy.w + 0.04, 0.06, canopy.d + 0.04]} at={[cx, ROOF_Y + 0.1, cz]} color={working ? LIT : '#8a8d90'} glow={working ? 0.7 : 0} shadow={false} />
      <Box size={[canopy.w - 0.14, 0.03, canopy.d - 0.14]} at={[cx, ROOF_Y + 0.31, cz]} color={working ? '#f6f4ee' : '#b5b3ad'} shadow={false} />
      {/* the level-6 upgrade: solar panels on the roof */}
      {solar &&
        [-1.65, -0.55, 0.55, 1.65].map((x) => (
          <group key={x} position={[cx + x, ROOF_Y + 0.36, cz]} rotation={[0.24, 0, 0]}>
            <Box size={[0.98, 0.05, 0.74]} color="#e3e8ea" />
            <Box size={[0.9, 0.02, 0.66]} at={[0, 0.045, 0]} color="#234a80" shadow={false} />
            {[-0.15, 0.15].map((dx) => (
              <Box key={dx} size={[0.02, 0.01, 0.66]} at={[dx, 0.062, 0]} color="#8fb4d8" shadow={false} />
            ))}
          </group>
        ))}
    </Static>
  );
}

/** One pump, its face toward the front. A bag over it means it is out of use. */
function Pump({ at, accent, bagged }: { at: Vec3; accent: string; bagged: boolean }) {
  return (
    <group position={at}>
      {bagged ? (
        <>
          <Box size={[0.42, 0.72, 0.32]} color="#c9b98f" rounded={0.06} />
          <Box size={[0.44, 0.05, 0.34]} at={[0, 0.16, 0]} color="#8d7a55" shadow={false} />
        </>
      ) : (
        <>
          <Box size={[0.38, 0.62, 0.26]} color="#f3f1ea" />
          <Box size={[0.4, 0.22, 0.28]} color={accent} shadow={false} />
          <Box size={[0.42, 0.1, 0.3]} at={[0, 0.62, 0]} color={accent} />
          <Box size={[0.26, 0.17, 0.02]} at={[0, 0.4, 0.135]} color="#223038" shadow={false} />
          <Box size={[0.18, 0.04, 0.02]} at={[0, 0.48, 0.142]} color="#7dff9a" glow={0.6} shadow={false} />
          <Box size={[0.13, 0.04, 0.02]} at={[0.02, 0.42, 0.142]} color="#ffd45a" glow={0.6} shadow={false} />
          <Box size={[0.05, 0.2, 0.08]} at={[0.22, 0.26, 0.03]} color="#2c2c34" shadow={false} />
        </>
      )}
    </group>
  );
}

const MOST_CARS = 8;

/** The cars and motorbikes at the pumps, and the hose in each one's side while it fills up. */
function Cars({ accent, seed, working }: { accent: string; seed: number; working: boolean }) {
  const motion = useMotion();
  const hoses = useRef<(Group | null)[]>([]);
  const last = useRef<number | null>(null);
  const colors = useMemo(() => paints(accent), [accent]);
  const cars = useMemo(() => {
    const list = newCars(MOST_CARS);
    // as if it had been open for a while
    for (let t = 0; t < 30 + (seed % 7) * 3; t += 0.05) stepCars(list, 0.05, working ? 4 : 1, working ? undefined : 1);
    return list;
  }, [seed, working]);
  useFrame(() => {
    const dt = last.current === null ? 0 : Math.min(0.12, Math.max(0, motion.t - last.current));
    last.current = motion.t;
    stepCars(cars, dt, working ? agentCount(motion, MOST_CARS, 1) : 1, working ? undefined : 1);
    hoses.current.forEach((g, i) => {
      if (g) g.visible = cars.some((c) => c.state === 'fill' && c.pump === i);
    });
  });
  const place = (bikes: boolean) => (o: Object3D, i: number) => {
    const c = cars[i];
    if ((i % 4 === 2) !== bikes || c.state === 'away') return null;
    const { x, z, yaw } = roadAt(c.s);
    o.position.set(x, 0.03, z);
    o.rotation.y = yaw;
    o.scale.setScalar(0.88);
    return colors[(i * 3 + seed) % colors.length];
  };
  return (
    <>
      <Fleet kind="cars" max={MOST_CARS} place={place(false)} />
      <Fleet kind="bikeRidden" max={MOST_CARS} place={place(true)} />
      {FUEL.pumps.map((x, i) => (
        <group
          key={x}
          ref={(el) => {
            hoses.current[i] = el;
          }}
        >
          <Static moving single>
            <Rope from={[x + 0.24, 0.5, FUEL.canopy.at[1] + 0.05]} to={[x + 0.31, 0.2, 5.3]} color="#2c2c34" r={0.03} />
            <Rope from={[x + 0.31, 0.2, 5.3]} to={[x + 0.3, 0.27, 5.56]} color="#2c2c34" r={0.035} />
          </Static>
        </group>
      ))}
      {working && (
        <>
          <group position={[6.35, 0.15, 4.98]}>
            <OfficeWorker shirt={accent} />
          </group>
          <group position={[7.85, 0.15, 4.98]}>
            <OfficeWorker shirt={accent} hair="#6b4a2a" />
          </group>
        </>
      )}
    </>
  );
}

/** The price sign by the way in: a drop of fuel in the company's color over rows of prices. The level-10 upgrade raises it and sets the drop turning. */
function Sign({ accent, working, big }: { accent: string; working: boolean; big: boolean }) {
  const motion = useMotion();
  const drop = useRef<Group>(null);
  useFrame(() => {
    if (drop.current && big) drop.current.rotation.y = motion.t * 0.8;
  });
  const [x, z] = FUEL.sign.at;
  const foot = big ? 1.5 : 0.75;
  const size = big ? 1.5 : 1;
  const paint = working ? accent : '#8f8f8c';
  return (
    <group position={[x, 0, z]} rotation={[0, Math.PI / 8, 0]}>
      <Static>
        <Box size={[0.7, 0.1, 0.34]} color={CONCRETE} />
        {[-0.2, 0.2].map((dx) => (
          <Box key={dx} size={[0.1, foot, 0.12]} at={[dx, 0.05, 0]} color={STEEL} />
        ))}
        <Box size={[0.82, 1.05, 0.2]} at={[0, foot, 0]} color="#f6f4ee" />
        <Box size={[0.86, 0.12, 0.24]} at={[0, foot + 1.0, 0]} color={paint} />
        {[0.7, 0.42, 0.14].map((y, i) => (
          <group key={y}>
            <Box size={[0.2, 0.17, 0.02]} at={[-0.24, foot + y, 0.11]} color={[paint, '#e8b01c', '#4a5a66'][i]} shadow={false} />
            <Box size={[0.38, 0.17, 0.02]} at={[0.14, foot + y, 0.11]} color="#223038" shadow={false} />
            {[0, 0.11, 0.22].map((dx) => (
              <Box key={dx} size={[0.07, 0.11, 0.02]} at={[0.03 + dx, foot + y + 0.03, 0.115]} color={working ? '#ff6a4a' : '#4a4f53'} glow={working ? 0.8 : 0} shadow={false} />
            ))}
          </group>
        ))}
      </Static>
      <group ref={drop} position={[0, foot + 1.16, 0]} scale={size}>
        <Static moving>
          <Ball r={0.24} at={[0, 0.24, 0]} color={paint} />
          <Cone r={0.215} h={0.4} at={[0, 0.34, 0]} color={paint} />
          <Ball r={0.07} at={[0.1, 0.3, 0.17]} color="#ffffff" shadow={false} />
        </Static>
      </group>
    </group>
  );
}

// ── the other parts ──────────────────────────────────────────────────────────

function Yard({ index, accent, health, fuel = 'petrol' }: ArchetypeProps & { index: number }) {
  const { at, w, d } = FUEL.yards[index];
  const rusty = HEALTH.indexOf(health) <= 0;
  const spots: [number, number][] = index === 0 ? [[-0.56, -0.36], [0.56, -0.36], [-0.56, 0.37], [0.56, 0.37]] : [-1.5, -0.5, 0.5, 1.5].map((x) => [x, 0]);
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.04, d]} color="#a3a49f" shadow={false} />
        {spots.map(([x, z], i) => (
          // the last place is half empty in the first yard: goods come and go
          <group key={i} position={[x, 0.04, z]} scale={index === 0 ? 0.92 : 1}>
            <Box size={[0.86, 0.07, 0.7]} color="#a37444" shadow={false} />
            {!(index === 0 && i === 3 && fuel !== 'gas') && <FuelGoods kind={fuel} accent={accent} rusty={rusty} at={[0, 0.07, 0]} />}
          </group>
        ))}
      </Static>
    </group>
  );
}

/** Pairs of brushes, one on each side of the cars. */
const BRUSHES: [number, string][] = [
  [-0.95, '#3d7fd9'],
  [0, '#e8463a'],
  [0.95, '#f2c230'],
];
const WASHED = 3;
const FOAM = 22;
/** The way round: through the wash along its back lane and home along the front one. */
const RING = { x: 1.95, back: -0.45, front: 0.8 };

/** Cars roll through turning brushes and foam, then round to the back of the queue. No walls, so you see it happen. */
function CarWash({ accent, health, seed }: ArchetypeProps) {
  const motion = useMotion();
  const brushes = useRef<(Group | null)[]>([]);
  const foam = useRef<InstancedMesh>(null);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = FUEL.wash;
  const colors = useMemo(() => paints(accent), [accent]);
  const r = (RING.front - RING.back) / 2;
  const straight = RING.x * 2;
  const lap = straight * 2 + Math.PI * r * 2;
  useFrame(() => {
    brushes.current.forEach((g, i) => g && on && (g.rotation.y = motion.t * (i % 2 ? 4 : -4)));
    const m = foam.current;
    if (!m) return;
    m.visible = on;
    if (!on) return;
    for (let i = 0; i < FOAM; i++) {
      const p = (motion.t * 0.4 + i / FOAM + (i % 3) * 0.13) % 1;
      dummy.position.set(-1.35 + ((i * 7) % FOAM) * 0.125 + p * 0.2, 0.15 + p * 1.15, RING.back + Math.sin(i * 2.4) * 0.46);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(Math.max(0.0001, (0.05 + (i % 4) * 0.022) * Math.sin(Math.PI * p)));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const place = (o: Object3D, i: number) => {
    if (!on || i >= agentCount(motion, WASHED, 1)) return null;
    let s = (motion.t * 0.42 + (i * lap) / WASHED) % lap;
    if (s < straight) {
      o.position.set(at[0] - RING.x + s, 0.07, at[1] + RING.back);
    } else if ((s -= straight) < Math.PI * r) {
      const a = s / r;
      o.position.set(at[0] + RING.x + Math.sin(a) * r, 0.07, at[1] + RING.back + r - Math.cos(a) * r);
      o.rotation.y = -a;
    } else if ((s -= Math.PI * r) < straight) {
      o.position.set(at[0] + RING.x - s, 0.07, at[1] + RING.front);
      o.rotation.y = Math.PI;
    } else {
      const a = (s - straight) / r;
      o.position.set(at[0] - RING.x - Math.sin(a) * r, 0.07, at[1] + RING.front - r + Math.cos(a) * r);
      o.rotation.y = Math.PI - a;
    }
    o.scale.setScalar(0.88);
    return colors[(i * 2 + seed + 1) % colors.length];
  };
  const frame = on ? accent : IDLE;
  return (
    <>
      <group position={[at[0], 0, at[1]]}>
        <Static>
          <Box size={[w, 0.05, d]} color={TARMAC} shadow={false} />
          <Box size={[3.0, 0.02, 0.95]} at={[0, 0.05, RING.back]} color={on ? '#9fdcec' : '#9a9c9c'} shadow={false} />
          {[-1.45, 1.45].map((x) => (
            <group key={x} position={[x, 0, RING.back]}>
              {[-0.56, 0.56].map((z) => (
                <Box key={z} size={[0.16, 1.2, 0.14]} at={[0, 0, z]} color={frame} />
              ))}
              <Box size={[0.2, 0.18, 1.26]} at={[0, 1.2, 0]} color={frame} />
              <Box size={[0.22, 0.08, 0.9]} at={[0, 1.25, 0]} color="#ffffff" shadow={false} />
            </group>
          ))}
          <Box size={[2.8, 0.1, 0.12]} at={[0, 1.24, RING.back - 0.56]} color="#f3f1ea" />
          <Box size={[2.8, 0.1, 0.12]} at={[0, 1.24, RING.back + 0.56]} color="#f3f1ea" />
          {!on && <RedTag at={[-w / 2 + 0.5, 0.4]} />}
        </Static>
        {BRUSHES.flatMap(([x, color], i) => [-0.44, 0.44].map((side, k) => (
          <group
            key={`${x}${side}`}
            position={[x, 0.08, RING.back + side]}
            ref={(el) => {
              brushes.current[i * 2 + k] = el;
            }}
          >
            <Static moving single>
              <Cyl r={0.06} h={1.2} color={DARK} low />
              {[0, 0.55, 1.1, 1.65].map((a) => (
                <Box key={a} size={[0.42, 0.95, 0.07]} at={[0, 0.1, 0]} rot={[0, a, 0]} color={on ? color : '#8d8f8f'} />
              ))}
            </Static>
          </group>
        )))}
        <Many ref={foam} args={[GEO.ball, mat('#ffffff'), FOAM]} frustumCulled={false} />
      </group>
      <Fleet kind="cars" max={WASHED} place={place} />
    </>
  );
}

const PARASOLS: [number, number, string][] = [
  [-1.55, 0.95, '#e8463a'],
  [-0.2, 0.95, '#f2c230'],
  [1.2, 0.95, '#3d9c8f'],
];
const PUFFS = 4;

/** The shop with a big steaming cup of tea on its roof, and tables under parasols before it. */
function Shop({ accent, health, seed }: ArchetypeProps) {
  const motion = useMotion();
  const guests = useRef<(Group | null)[]>([]);
  const steam = useRef<InstancedMesh>(null);
  const on = HEALTH.indexOf(health) > 0;
  const { at, w, d } = FUEL.shop;
  useFrame(() => {
    const n = on ? agentCount(motion, PARASOLS.length * 2, 1) : 0;
    guests.current.forEach((g, i) => g && (g.visible = i < n));
    const m = steam.current;
    if (!m) return;
    m.visible = on;
    for (let i = 0; i < PUFFS; i++) {
      const p = (motion.t * 0.3 + i / PUFFS) % 1;
      dummy.position.set(-1.3 + Math.sin(p * 5 + i) * 0.1, 1.95 + p * 0.95, -0.75);
      dummy.rotation.set(0, i, 0);
      dummy.scale.setScalar(Math.max(0.0001, (0.08 + p * 0.12) * Math.sin(Math.PI * p)));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const wall = on ? '#f7ead0' : '#c3beb4';
  return (
    <group position={[at[0], 0, at[1]]}>
      <Static>
        <Box size={[w, 0.05, d]} color="#d8cdb6" shadow={false} />
        <Box size={[3.4, 0.92, 1.3]} at={[-0.55, 0.05, -0.8]} color={wall} />
        <Box size={[3.5, 0.13, 1.4]} at={[-0.55, 0.97, -0.8]} color={on ? accent : '#8f8f8c'} />
        {/* the shop window, the door and a striped awning over them */}
        <Box size={[1.9, 0.44, 0.04]} at={[-1.05, 0.26, -0.13]} color={on ? '#ffe9a8' : '#5b6f86'} glow={on ? 0.5 : 0} shadow={false} />
        <Box size={[0.46, 0.66, 0.04]} at={[0.62, 0.05, -0.13]} color={on ? '#7fc3d8' : '#54606a'} shadow={false} />
        {Array.from({ length: 9 }, (_, i) => (
          <Box key={i} size={[0.36, 0.05, 0.42]} at={[-1.99 + i * 0.36, 0.76, 0.03]} rot={[0.35, 0, 0]} color={i % 2 ? '#ffffff' : on ? accent : '#8f8f8c'} />
        ))}
        {/* the cup */}
        <group position={[-1.3, 1.1, -0.75]}>
          <Cyl r={0.46} h={0.06} color="#ffffff" />
          <Cyl r={0.32} h={0.5} at={[0, 0.06, 0]} color="#ffffff" />
          <Cyl r={0.33} h={0.14} at={[0, 0.2, 0]} color={on ? accent : '#8f8f8c'} shadow={false} />
          <Cyl r={0.27} h={0.02} at={[0, 0.56, 0]} color={on ? '#b5713a' : '#8b8178'} shadow={false} />
          <Box size={[0.2, 0.08, 0.08]} at={[0.38, 0.42, 0]} color="#ffffff" />
          <Box size={[0.2, 0.08, 0.08]} at={[0.38, 0.16, 0]} color="#ffffff" />
          <Box size={[0.08, 0.34, 0.08]} at={[0.46, 0.16, 0]} color="#ffffff" />
        </group>
        {PARASOLS.map(([x, z, color]) => (
          <group key={x} position={[x, 0.05, z]}>
            <Cyl r={0.26} h={0.05} at={[0, 0.34, 0]} color="#ffffff" low />
            <Cyl r={0.03} h={on ? 1.05 : 0.95} color="#8a5a34" low />
            {/* folded when the shop is shut */}
            {on ? <Cone r={0.56} h={0.26} at={[0, 0.95, 0]} color={color} /> : <Cone r={0.12} h={0.6} at={[0, 0.5, 0]} color="#a8a49a" />}
          </group>
        ))}
        {/* someone's car, parked by the shop */}
        {on && <Product kind="cars" color={paints(accent)[(seed + 3) % 7]} at={[1.85, 0.05, -0.75]} yaw={Math.PI / 2} size={0.88} />}
        {!on && <RedTag at={[0.62, 0.05]} />}
      </Static>
      {PARASOLS.flatMap(([x, z], t) =>
        [-1, 1].map((s, k) => (
          <group
            key={`${x}${s}`}
            position={[x + s * 0.42, 0.05, z + 0.12]}
            ref={(el) => {
              guests.current[t + k * PARASOLS.length] = el;
            }}
          >
            <OfficeWorker shirt={['#4f7fd1', '#d65a5a', '#3f9a7a', '#f0b84a', '#8a6ad1', '#e8e3d6'][t * 2 + k]} />
          </group>
        )),
      )}
      <Many ref={steam} args={[GEO.blob, mat('#ffffff'), PUFFS]} frustumCulled={false} />
    </group>
  );
}
