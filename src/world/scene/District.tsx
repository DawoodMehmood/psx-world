import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute, LatheGeometry, MeshBasicMaterial, MeshStandardMaterial, Object3D, TubeGeometry, Vector2, Vector3, type Group, type InstancedMesh } from 'three';
import { center, districtRect, inflate, LANES_IN, LOT_SIZE, parkRect } from '../../config/layout';
import type { SectorDefinition, SectorId } from '../../config/sectors';
import type { SectorMood } from '../../engine/types';
import { useSectorVisual } from '../../store/useSimStore';
import { useWorldStore } from '../../store/useWorldStore';
import { COIN, COIN_PAINT, CoinStack, GOLD } from '../buildings/money';
import { CROSS_GREEN } from '../buildings/packs';
import { WindTurbine } from '../buildings/PowerPlant';
import { Ball, Blob, Box, Car, Cone, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { FountainWater } from '../FountainWater';
import { Static, StaticScope } from '../Static';
import { glowFor } from '../../engine/visual';
import { LightPool } from '../effects/LightPool';
import { ACTIVITY_INTENSITY, agentCount, createMotion, MotionContext, useMotion } from '../motion';
import { ambient, wobble } from '../calm';

/*
 * A district's shared life (SPEC §11), in its park: a landmark that works
 * harder when the sector is busy, lamp posts that glow bright when the sector
 * is up and dim when it's down, a sunlit or shaded patch over the park,
 * bunting when the whole sector rallies, and cars on the avenues around it.
 */

/** Lamp posts on the four diagonals of the park circle; the bunting is strung between them. */
const LAMPS: [number, number][] = [
  [-2.2, -2.2],
  [2.2, -2.2],
  [2.2, 2.2],
  [-2.2, 2.2],
];
const LAMP_H = 2.2;

export function District({ sector }: { sector: SectorDefinition }) {
  const state = useSectorVisual(sector.id);
  const motion = useMemo(createMotion, []);
  const target = useRef(state);
  target.current = state;
  useFrame((_, frameDt) => {
    const dt = Math.min(frameDt, 0.1);
    const s = target.current;
    const k = 1 - Math.exp(-dt * 2);
    motion.intensity += (ACTIVITY_INTENSITY[s.activity] - motion.intensity) * k;
    motion.pool += (s.breadth - motion.pool) * (1 - Math.exp(-dt * 1.4));
    motion.jitter = glowFor(s.breadth);
    motion.speed = 0.3 + motion.intensity * 1.2;
    motion.t += ambient(dt) * motion.speed;
  });
  const [px, pz] = center(parkRect(sector.id));
  const selected = useWorldStore((s) => s.selectedSector === sector.id);
  const selectSector = useWorldStore((s) => s.selectSector);
  return (
    <MotionContext.Provider value={motion}>
      <StaticScope>
      <group position={[px, 0, pz]}>
        {/* the whole park is the click target for the district card */}
        <mesh
          position={[0, 0.12, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={(e) => {
            e.stopPropagation();
            selectSector(sector.id);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            document.body.style.cursor = '';
          }}
        >
          <planeGeometry args={[LOT_SIZE, LOT_SIZE]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <LightPool at={[0, 0.14, 0]} w={LOT_SIZE} d={LOT_SIZE} />
        {selected && <ParkRing color={sector.color} />}
        <Landmark id={sector.id} color={sector.color} />
        {LAMPS.map(([x, z]) => (
          <Lamp key={`${x}${z}`} at={[x, 0, z]} />
        ))}
        <Bunting mood={state.mood} color={sector.color} />
      </group>
      </StaticScope>
      <DistrictTraffic id={sector.id} />
    </MotionContext.Provider>
  );
}

/** Outline around the selected district's park. */
function ParkRing({ color }: { color: string }) {
  const half = LOT_SIZE / 2 + 0.15;
  const t = 0.3;
  return (
    <group position={[0, 0.16, 0]}>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box size={[LOT_SIZE + 0.6, 0.12, t]} at={[0, 0, s * half]} color={color} glow={0.5} shadow={false} />
          <Box size={[t, 0.12, LOT_SIZE + 0.6]} at={[s * half, 0, 0]} color={color} glow={0.5} shadow={false} />
        </group>
      ))}
    </group>
  );
}

function Landmark({ id, color }: { id: SectorId; color: string }) {
  switch (id) {
    case 'banks':
      return <MoneyPot color={color} />;
    case 'oil':
      return <FlareTower color={color} />;
    case 'cement':
      return <WaterTower color={color} />;
    case 'tech':
      return <BigComputer color={color} />;
    case 'power':
      return <WindTurbine at={[0, 0]} height={6.4} blade={2.6} accent={color} />;
    case 'fertilizer':
      return <Harvest color={color} />;
    case 'autos':
      return <BigWheel color={color} />;
    case 'textiles':
      return <ThreadSpool color={color} />;
    case 'food':
      return <CookingPot color={color} />;
    case 'pharma':
      return <MortarPestle color={color} />;
    case 'steel':
      return <Anvil color={color} />;
    case 'fuel':
      return <GiantPump color={color} />;
  }
}

/** Street lamp whose globe glows bright when the district is up and dim when it is down. */
function Lamp({ at }: { at: Vec3 }) {
  const motion = useMotion();
  const glow = useMemo(() => new MeshStandardMaterial({ color: '#ffe3a0', emissive: '#ffd36b', emissiveIntensity: 0.8, flatShading: true }), []);
  // The district's motion carries its lamp glow (0–1) in `jitter`, which a district has no other use for.
  useFrame(() => {
    glow.emissiveIntensity = 0.1 + motion.jitter * 1.3;
  });
  return (
    <group position={at}>
      <Static>
        <Cyl r={0.12} h={0.15} color="#5f6a70" />
        <Cyl r={0.05} h={LAMP_H} color="#5f6a70" low />
      </Static>
      <mesh geometry={GEO.ball} material={glow} position={[0, LAMP_H + 0.12, 0]} scale={0.18} />
    </group>
  );
}

/** Pennant strings between the lamps, only while the whole sector rallies; they sway with activity. */
function Bunting({ mood, color }: { mood: SectorMood; color: string }) {
  const motion = useMotion();
  const group = useRef<Group>(null);
  const shown = useRef(0);
  const posts = LAMPS;
  const colors = [color, '#ffd23f', '#ffffff', '#e8524a'];
  useFrame((_, frameDt) => {
    const g = group.current;
    if (!g) return;
    shown.current += ((mood === 'RALLY' ? 1 : 0) - shown.current) * (1 - Math.exp(-Math.min(frameDt, 0.1) * 3));
    g.visible = shown.current > 0.02;
    g.scale.y = shown.current;
    g.children.forEach((c, i) => {
      if (c.userData.pennant) c.rotation.x = wobble(Math.sin(motion.t * 4 + i)) * 0.25;
    });
  });
  const y = LAMP_H - 0.05;
  return (
    <group ref={group} position={[0, y, 0]}>
      {posts.map(([x0, z0], i) => {
        const [x1, z1] = posts[(i + 1) % posts.length];
        return <Rope key={`r${i}`} from={[x0, 0, z0]} to={[x1, 0, z1]} color="#f4f1ea" r={0.015} />;
      })}
      {posts.flatMap(([x0, z0], i) => {
        const [x1, z1] = posts[(i + 1) % posts.length];
        const yaw = Math.atan2(x1 - x0, z1 - z0);
        return [0.2, 0.4, 0.6, 0.8].map((f, j) => (
          <group key={`p${i}-${j}`} position={[x0 + (x1 - x0) * f, -0.02, z0 + (z1 - z0) * f]} rotation={[0, yaw, 0]} userData={{ pennant: true }}>
            <Cone r={0.13} h={0.3} at={[0, -0.3, 0]} rot={[Math.PI, 0, 0]} color={colors[(i + j) % colors.length]} />
          </group>
        ));
      })}
    </group>
  );
}

/** The Exchange's square: a tiered fountain. Its water rises higher with activity. */
export function Fountain() {
  return (
    <group>
      <Static>
        <Cyl r={1.8} h={0.4} color="#d9d2c0" />
        <Cyl r={1.6} h={0.05} at={[0, 0.38, 0]} color="#7cc8f0" shadow={false} />
        <Cyl r={0.7} h={0.65} at={[0, 0.4, 0]} color="#e6dfcf" />
        <Cyl r={0.6} h={0.05} at={[0, 1.02, 0]} color="#7cc8f0" shadow={false} />
      </Static>
      <FountainWater from={1.05} to={0.43} reach={1.25} streams={8} size={0.065} rise={[0.4, 1.3]} />
    </group>
  );
}

/** Oil: a flare tower. The flame grows with district activity. */
function FlareTower({ color }: { color: string }) {
  const motion = useMotion();
  const flame = useRef<Group>(null);
  const glow = useMemo(() => new MeshStandardMaterial({ color: '#ffb340', emissive: '#ff7a1a', emissiveIntensity: 1.3, flatShading: true }), []);
  useFrame(({ clock }) => {
    if (!flame.current) return;
    const size = (0.4 + motion.intensity * 1.1) * (1 + wobble(Math.sin(clock.elapsedTime * 9)) * 0.08);
    flame.current.scale.set(size, size * 1.7, size);
  });
  return (
    <group>
      <Static>
        <Box size={[1.4, 0.3, 1.4]} color="#7b7368" />
        {[
          [0.45, 0.45],
          [-0.45, 0.45],
          [-0.45, -0.45],
          [0.45, -0.45],
        ].map(([x, z]) => (
          <Rope key={`${x}${z}`} from={[x, 0.3, z]} to={[x * 0.25, 5.6, z * 0.25]} color="#d8463b" r={0.06} />
        ))}
        {[1.6, 3.2, 4.6].map((y) => {
          const a = 0.45 - (0.45 - 0.11) * ((y - 0.3) / 5.3);
          return <Box key={y} size={[a * 2 + 0.1, 0.1, a * 2 + 0.1]} at={[0, y, 0]} color="#f4f1ea" shadow={false} />;
        })}
        <Cyl r={0.2} h={0.6} at={[0, 5.5, 0]} color="#5f584f" />
        <Cyl r={0.22} h={0.1} at={[0, 5.9, 0]} color={color} shadow={false} />
      </Static>
      <group ref={flame} position={[0, 6.1, 0]}>
        <mesh material={glow} position={[0, 0.4, 0]}>
          <coneGeometry args={[0.35, 0.8, 6]} />
        </mesh>
      </group>
    </group>
  );
}

/** Fertilizer: giant ears of wheat in a round field, and a tractor driving round it, faster with district activity. */
function Harvest({ color }: { color: string }) {
  const motion = useMotion();
  const tractor = useRef<Group>(null);
  useFrame(() => {
    if (tractor.current) tractor.current.rotation.y = -motion.t * 0.35;
  });
  const ears = [
    { x: 0, z: 0, h: 4.4, lean: 0 },
    { x: 0.55, z: -0.35, h: 3.6, lean: -0.13 },
    { x: -0.4, z: 0.5, h: 3.4, lean: 0.13 },
  ];
  return (
    <group>
      <Static>
        <Cyl r={1.75} h={0.16} color="#8a6238" />
        {Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2;
          return <Cone key={i} r={0.2} h={0.6} at={[Math.cos(a) * 1.35, 0.14, Math.sin(a) * 1.35]} color={i % 2 ? '#e3bd3c' : '#4fa83d'} />;
        })}
        {ears.map(({ x, z, h, lean }) => (
          <group key={h} position={[x, 0.1, z]} rotation={[-lean, 0, lean]}>
            <Cyl r={0.07} h={h} color="#8fae3a" low />
            {[0, 1, 2, 3].map((k) =>
              [0, 1, 2, 3].map((q) => {
                const a = (q / 4) * Math.PI * 2 + k * 0.6;
                return <Blob key={`${k}${q}`} size={[0.17, 0.3, 0.17]} at={[Math.cos(a) * 0.2, h - 1.3 + k * 0.36, Math.sin(a) * 0.2]} color={k % 2 ? '#e9b93a' : '#f2cb55'} />;
              }),
            )}
            <Cone r={0.15} h={0.6} at={[0, h, 0]} color="#f2cb55" />
          </group>
        ))}
      </Static>
      <group ref={tractor}>
        <group position={[2.3, 0.02, 0]} rotation={[0, Math.PI / 2, 0]} scale={0.85}>
          <Static moving single>
            <Box size={[0.8, 0.34, 0.36]} at={[-0.25, 0.28, 0]} color={color} />
            <Box size={[0.44, 0.62, 0.5]} at={[0.34, 0.34, 0]} color="#cfe9f7" />
            <Box size={[0.52, 0.08, 0.58]} at={[0.34, 0.96, 0]} color={color} />
            <Cyl r={0.04} h={0.4} at={[-0.4, 0.6, 0]} color="#4c4a47" low />
            <Cyl r={0.34} h={0.72} at={[0.36, 0.34, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" center />
            <Cyl r={0.15} h={0.74} at={[0.36, 0.34, 0]} rot={[Math.PI / 2, 0, 0]} color="#f2b632" center shadow={false} />
            <Cyl r={0.2} h={0.56} at={[-0.46, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" center />
          </Static>
        </group>
      </group>
    </group>
  );
}

/** Automobiles: a giant wheel standing on a plinth, face to the camera, turning faster with district activity. */
function BigWheel({ color }: { color: string }) {
  const motion = useMotion();
  const wheel = useRef<Group>(null);
  useFrame(() => {
    if (wheel.current) wheel.current.rotation.z = -motion.t * 0.5;
  });
  const flat: Vec3 = [Math.PI / 2, 0, 0];
  return (
    <group rotation={[0, Math.PI / 4, 0]}>
      <Static>
        <Cyl r={1.9} h={0.2} color="#c3c7cb" />
        <Cyl r={1.6} h={0.2} at={[0, 0.2, 0]} color={color} />
        {/* wedges that hold the tyre */}
        {[-1, 1].map((s) => (
          <Box key={s} size={[0.7, 0.5, 1.1]} at={[s * 0.95, 0.35, 0]} rot={[0, 0, s * 0.5]} color="#8d959b" />
        ))}
      </Static>
      <group ref={wheel} position={[0, 2.35, 0]}>
        <Static moving>
          <Cyl r={1.9} h={0.8} rot={flat} color="#33333b" center />
          {Array.from({ length: 20 }, (_, i) => {
            const a = (i / 20) * Math.PI * 2;
            return <Box key={i} size={[0.2, 0.26, 0.84]} at={[Math.cos(a) * 1.9, Math.sin(a) * 1.9 - 0.13, 0]} rot={[0, 0, a]} color="#26262c" shadow={false} />;
          })}
          <Cyl r={1.3} h={0.86} rot={flat} color="#e4e8ea" center />
          <Cyl r={1.12} h={0.88} rot={flat} color="#6b747b" center shadow={false} />
          {[0, 1, 2, 3, 4].map((i) => {
            const a = (i / 5) * Math.PI * 2;
            return <Box key={i} size={[1.2, 0.34, 0.96]} at={[Math.cos(a) * 0.6, Math.sin(a) * 0.6 - 0.17, 0]} rot={[0, 0, a]} color="#e4e8ea" shadow={false} />;
          })}
          <Cyl r={0.36} h={1.06} rot={flat} color={color} center shadow={false} />
        </Static>
      </group>
    </group>
  );
}

/** The thread from the needle's eye: out over the rim of the spool and back in to where it is wound, and a loose end on the other side. */
const THREAD = new CatmullRomCurve3([new Vector3(0, 4.45, 0), new Vector3(0.75, 4.65, 0.1), new Vector3(1.6, 4.15, 0.2), new Vector3(1.88, 3.4, 0.15), new Vector3(1.62, 2.65, 0.05), new Vector3(1.22, 2.3, 0)]).getPoints(16);
const LOOSE_END = new CatmullRomCurve3([new Vector3(0, 4.45, 0), new Vector3(-0.42, 4.4, -0.05), new Vector3(-0.66, 4.0, 0), new Vector3(-0.58, 3.6, 0.1)]).getPoints(8);

/** Textiles: a giant spool of thread in the middle of the park, with a needle standing in it, threaded. It turns faster with district activity. */
function ThreadSpool({ color }: { color: string }) {
  const motion = useMotion();
  const spool = useRef<Group>(null);
  useFrame(() => {
    if (spool.current) spool.current.rotation.y = motion.t * 0.4;
  });
  return (
    // low enough to leave the district's sign behind it readable
    <group scale={0.86}>
      <Static>
        <Cyl r={2.15} h={0.2} color="#c9bda9" />
        <Cyl r={1.85} h={0.2} at={[0, 0.2, 0]} color="#e6dccb" />
      </Static>
      <group ref={spool} position={[0, 0.4, 0]}>
        <Static moving>
          <Cyl r={1.6} h={0.34} color="#c99a5b" />
          <Cyl r={0.8} h={3.2} color="#b98548" />
          {Array.from({ length: 9 }, (_, i) => (
            <Cyl key={i} r={i % 2 ? 1.27 : 1.35} h={0.27} at={[0, 0.36 + i * 0.265, 0]} color={color} />
          ))}
          <Cyl r={1.6} h={0.34} at={[0, 2.78, 0]} color="#c99a5b" />
          <Cyl r={0.36} h={0.03} at={[0, 3.2, 0]} color="#5b4230" shadow={false} />
          {/* inlaid wedges, so its turning shows */}
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const a = (i / 6) * Math.PI * 2;
            return <Box key={i} size={[0.72, 0.03, 0.2]} at={[Math.cos(a) * 1.12, 3.12, Math.sin(a) * 1.12]} rot={[0, -a, 0]} color="#fff3cf" shadow={false} />;
          })}
          {/* the needle, open at the eye */}
          <Cyl r={0.1} h={1.0} at={[0, 3.1, 0]} color="#d3dadd" low />
          {[-0.12, 0.12].map((z) => (
            <Box key={z} size={[0.12, 0.62, 0.08]} at={[0, 4.08, z]} color="#d3dadd" />
          ))}
          <Box size={[0.13, 0.1, 0.32]} at={[0, 4.02, 0]} color="#d3dadd" />
          <Cyl r={0.16} h={0.13} at={[0, 4.72, 0]} rot={[0, 0, Math.PI / 2]} color="#d3dadd" low center />
          {[THREAD, LOOSE_END].flatMap((points, k) => points.slice(1).map((p, i) => <Rope key={`${k}${i}`} from={points[i].toArray()} to={p.toArray()} color={color} r={0.055} />))}
        </Static>
      </group>
    </group>
  );
}

const POT_PUFFS = 7;
/**
 * Four logs pushed in under the pot from the front and the sides: [direction, how far out it reaches, radius, height of the middle].
 * No two lie opposite each other, or they would look like one long log, and none hides behind the front lamp.
 */
const LOGS: [number, number, number, number][] = [
  [2.2, 2.2, 0.23, 0.37],
  [1.34, 2.1, 0.21, 0.36],
  [0.34, 2.3, 0.25, 0.39],
  [-0.5, 2.15, 0.22, 0.36],
];
const LOG_FROM = 0.45;
/** A few stones between them: [direction, distance out, size]. */
const STONES: [number, number, number][] = [
  [0.9, 1.75, 0.2],
  [1.85, 1.65, 0.3],
  [2.95, 1.7, 0.24],
  [4.0, 1.7, 0.32],
  [5.3, 1.75, 0.24],
];
const dummy = new Object3D();

/** Food: a giant degh of rice over a wood fire, the pot every big Pakistani meal is cooked in. The ladle goes round, and more steam rises, when the district is busy. */
function CookingPot({ color }: { color: string }) {
  const motion = useMotion();
  const ladle = useRef<Group>(null);
  const steam = useRef<InstancedMesh>(null);
  useFrame(() => {
    if (ladle.current) ladle.current.rotation.y = motion.t * 0.7;
    const m = steam.current;
    if (!m) return;
    const amount = 0.5 + motion.intensity * 0.7;
    for (let i = 0; i < POT_PUFFS; i++) {
      const p = (motion.t * 0.13 + i / POT_PUFFS) % 1;
      dummy.position.set(Math.sin(i * 2.4) * 0.7 + p * 0.6, 3.0 + p * 2.6 * amount, Math.cos(i * 2.4) * 0.7 - p * 0.3);
      dummy.scale.setScalar(Math.max(0.001, (0.22 + p * 0.4) * amount * Math.sin(Math.PI * Math.min(1, 0.12 + p * 0.88))));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <Static>
        <Cyl r={2.05} h={0.14} color="#a59a8b" />
        {/* the fire: four thick logs, their pale cut ends well out past the pot, and a few odd stones */}
        {LOGS.map(([a, reach, r, y], i) => (
          <group key={i} position={[(Math.cos(a) * (reach + LOG_FROM)) / 2, y, (Math.sin(a) * (reach + LOG_FROM)) / 2]} rotation={[0, -a, 0]}>
            <Cyl r={r} h={reach - LOG_FROM} rot={[0, 0, Math.PI / 2]} color={i % 2 ? '#8a5a34' : '#744a2a'} center />
            <Cyl r={r * 0.78} h={reach - LOG_FROM + 0.04} rot={[0, 0, Math.PI / 2]} color="#d9ab72" center shadow={false} />
          </group>
        ))}
        {STONES.map(([a, r, size], i) => (
          <Blob key={i} size={[size, size * 0.7, size * 0.85]} at={[Math.cos(a) * r, 0.14 + size * 0.4, Math.sin(a) * r]} rot={[0, a * 3, 0]} color={i % 2 ? '#8f887e' : '#7b756d'} />
        ))}
        {Array.from({ length: 9 }, (_, i) => {
          const a = (i / 9) * Math.PI * 2 + 0.2;
          return (
            <group key={i} position={[Math.cos(a) * 1.05, 0.3, Math.sin(a) * 1.05]}>
              <Cone r={0.2} h={0.62} color="#ff8a24" />
              <Cone r={0.11} h={0.4} at={[Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08]} color="#ffd54a" />
            </group>
          );
        })}
        {/* the pot: round below, drawn in at the neck, with a wide rim */}
        <group position={[0, 1.42, 0]} scale={[1, 0.62, 1]}>
          <Ball r={1.62} color="#c9793a" />
        </group>
        <Cyl r={1.6} h={0.16} at={[0, 1.4, 0]} color={color} />
        <Cyl r={1.24} h={0.4} at={[0, 2.12, 0]} color="#c9793a" />
        <Cyl r={1.5} h={0.12} at={[0, 2.5, 0]} color="#dd9250" />
        {[0, 1].map((i) => (
          <Box key={i} size={[0.16, 0.34, 0.6]} at={[i ? 1.6 : -1.6, 1.72, 0]} color="#8f5122" />
        ))}
        {/* rice heaped up in it, white, saffron and orange, with peas and carrots */}
        <Cyl r={1.32} h={0.05} at={[0, 2.6, 0]} color="#fff4d6" />
        <group position={[0, 2.58, 0]} scale={[1, 0.3, 1]}>
          <Ball r={1.22} color="#fbe6a4" />
        </group>
        {Array.from({ length: 26 }, (_, i) => {
          const a = i * 2.4;
          const r = 0.22 + Math.sqrt(i / 26) * 0.92;
          return <Blob key={i} size={[0.13, 0.08, 0.1]} at={[Math.cos(a) * r, 2.6 + 0.36 * Math.sqrt(Math.max(0, 1 - (r / 1.22) ** 2)), Math.sin(a) * r]} rot={[0, a, 0]} color={['#f0a02c', '#ffffff', '#5aa545', '#f6c93a', '#e0662c'][i % 5]} shadow={false} />;
        })}
      </Static>
      <group ref={ladle} position={[0, 2.7, 0]}>
        <Static moving>
          <Cyl r={0.07} h={2.1} at={[0.95, 0.75, 0]} rot={[0, 0, -0.5]} color="#9a6b40" low center />
          <Box size={[0.42, 0.12, 0.34]} at={[0.42, -0.14, 0]} rot={[0, 0, -0.5]} color="#9a6b40" />
        </Static>
      </group>
      <instancedMesh ref={steam} args={[GEO.blob, mat('#fbfbf8', 0.12), POT_PUFFS]} frustumCulled={false} />
    </group>
  );
}

/** [angle, distance from the middle, height, size, color] of the leaves and petals in the bowl. */
const HERB_MIX: [number, number, number, number, string][] = Array.from({ length: 24 }, (_, i) => {
  const r = 0.2 + Math.sqrt(i / 24) * 0.95;
  return [i * 2.4, r, 2.5 - r * 0.1, 0.17 + (i % 3) * 0.03, ['#4fa35a', '#7cc85e', '#f3a9c4', '#3f8f56', '#f7d04a', '#8fd07a'][i % 6]];
});

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;

/** The pot's outline, [radius, height]: a narrow foot, a round belly, and shoulders that close up to a knob. */
const POT_OUTLINE: [number, number][] = [
  [0, 0],
  [0.72, 0],
  [0.78, 0.12],
  [1.22, 0.62],
  [1.42, 1.15],
  [1.36, 1.62],
  [1.06, 2.05],
  [0.62, 2.34],
  [0.4, 2.42],
  [0, 2.44],
];
const POT = new LatheGeometry(POT_OUTLINE.map(([r, y]) => new Vector2(r, y)), 20);
/** The pot's radius at a height. */
const potRadius = (y: number) => {
  const i = Math.max(2, POT_OUTLINE.findIndex(([, h]) => h >= y));
  const [[r0, y0], [r1, y1]] = [POT_OUTLINE[i - 1], POT_OUTLINE[i]];
  return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
};
const POT_BASE = 0.28;
/** Where a coin starts, on the stack in front of the pot, and the slot it drops into. */
const FLIP = { from: 1.72, up: 0.95, slot: POT_BASE + 2.44, r: 0.36 };

/** Banks: a giant gullak, the clay pot people save their coins in. A coin flips up from the stack in front of it and drops through the slot, more often when the district is busy. */
function MoneyPot({ color }: { color: string }) {
  const motion = useMotion();
  const coin = useRef<Group>(null);
  useFrame(() => {
    const g = coin.current;
    if (!g) return;
    const p = (motion.t * 0.3) % 1;
    const f = Math.min(1, Math.max(0, (p - 0.25) / 0.6));
    // up in an arc, and down through the slot until the pot hides it
    const end = FLIP.slot - FLIP.r - 0.1;
    g.position.set(0, FLIP.up + (end - FLIP.up) * f + Math.sin(f * Math.PI) * 2.3, FLIP.from * (1 - Math.min(1, f / 0.78)));
    // it turns over as it flies and is upright, edge to the slot, from there on
    g.rotation.x = (1 - Math.min(1, f / 0.78)) * -Math.PI * 4.5;
    g.visible = f < 1;
  });
  const clay = '#c4703c';
  const pale = '#f3e3c4';
  return (
    <group>
      <Static>
        <Cyl r={2.05} h={0.14} color="#c9bda4" />
        <Cyl r={1.95} h={0.14} at={[0, 0.14, 0]} color="#eee5d2" />
        <group rotation={[0, FACING, 0]}>
          <group position={[0, POT_BASE, -0.25]}>
            <mesh geometry={POT} material={mat(clay)} castShadow receiveShadow />
            {/* painted rings, and dots round the belly */}
            {[
              [0.62, 0.1, pale],
              [1.56, 0.1, pale],
              [1.72, 0.12, color],
            ].map(([y, h, c]) => (
              <Cyl key={y as number} r={Math.max(potRadius(y as number), potRadius((y as number) + (h as number))) + 0.02} h={h as number} at={[0, y as number, 0]} color={c as string} shadow={false} />
            ))}
            {Array.from({ length: 14 }, (_, i) => {
              const a = (i / 14) * Math.PI * 2;
              return <Ball key={i} r={0.1} at={[Math.sin(a) * 1.39, 1.12, Math.cos(a) * 1.39]} color={i % 2 ? pale : color} shadow={false} />;
            })}
            {/* the slot */}
            <Box size={[0.98, 0.1, 0.36]} at={[0, 2.38, 0]} color="#a8592c" />
            <Box size={[0.82, 0.02, 0.17]} at={[0, 2.475, 0]} color="#2e1a10" shadow={false} />
          </group>
          {/* the stack the coins come from, and a few beside it */}
          <CoinStack at={[0, POT_BASE, 1.47]} r={0.36} h={0.3} />
          <CoinStack at={[-0.78, POT_BASE, 1.34]} r={0.3} h={0.46} />
          <CoinStack at={[0.8, POT_BASE, 1.32]} r={0.3} h={0.2} />
          <Cyl r={0.3} h={0.07} at={[1.2, POT_BASE, 1.02]} color={GOLD.face} />
        </group>
      </Static>
      <group rotation={[0, FACING, 0]}>
        <group position={[0, 0, -0.25]}>
          <group ref={coin}>
            <mesh geometry={COIN} material={COIN_PAINT} scale={FLIP.r} castShadow />
          </group>
        </group>
      </group>
    </group>
  );
}

const CODE_LINES = [0.62, 0.9, 0.5, 0.76, 0.34, 0.84];
const CODE_INDENT = [0, 0.12, 0.24, 0.24, 0.12, 0];
const KEY_ROWS = 3;
const KEY_COLS = 9;
const CODE_INKS = ['#7ef0a8', '#ffd76a', '#8fd0ff', '#ff9ec4', '#ffffff', '#7ef0a8'];
const CODE_PAINT = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
const at3 = new Object3D();

/** Tech: a giant old desktop computer writing its own program. The keys go down one after another and the code grows on the screen, faster when the district is busy. */
function BigComputer({ color }: { color: string }) {
  const motion = useMotion();
  const code = useRef<InstancedMesh>(null);
  const keys = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const c = new Color();
    CODE_INKS.forEach((ink, i) => code.current?.setColorAt(i, c.set(ink)));
    code.current?.setColorAt(CODE_LINES.length, c.set('#ffffff'));
    if (code.current?.instanceColor) code.current.instanceColor.needsUpdate = true;
  }, []);
  useFrame(() => {
    if (!code.current || !keys.current) return;
    // six lines, a moment to read them, then a clean screen
    const typed = ((motion.t * 0.1) % 1) * (CODE_LINES.length + 1.5);
    const line = Math.min(CODE_LINES.length - 1, Math.floor(typed));
    const place = (m: InstancedMesh, i: number) => {
      at3.updateMatrix();
      m.setMatrixAt(i, at3.matrix);
    };
    at3.rotation.set(0, 0, 0);
    let end = 0;
    CODE_LINES.forEach((len, i) => {
      // letters come one at a time, so the line grows in steps
      const f = Math.floor(Math.min(1, Math.max(0, typed - i)) * 12) / 12;
      const w = len * 1.35 * f;
      if (i === line) end = w;
      at3.position.set(-0.82 + CODE_INDENT[i] * 1.2 + w / 2, 2.74 - i * 0.2, 0.93);
      at3.scale.set(Math.max(w, 0.0001), 0.09, 0.02);
      place(code.current!, i);
    });
    at3.position.set(-0.82 + CODE_INDENT[line] * 1.2 + end + 0.08, 2.74 - line * 0.2, 0.93);
    at3.scale.set(0.06, 0.13, 0.02);
    place(code.current, CODE_LINES.length);
    code.current.instanceMatrix.needsUpdate = true;
    const letter = Math.floor(typed * 12);
    const typing = typed < CODE_LINES.length;
    for (let i = 0; i < KEY_ROWS * KEY_COLS; i++) {
      const down = typing && i === (letter * 11) % (KEY_ROWS * KEY_COLS);
      at3.position.set(-0.88 + (i % KEY_COLS) * 0.22, (down ? 0.4 : 0.46) + (KEY_ROWS - 1 - Math.floor(i / KEY_COLS)) * 0.03, 1.12 + Math.floor(i / KEY_COLS) * 0.21);
      at3.scale.set(0.18, 0.08, 0.17);
      place(keys.current, i);
    }
    keys.current.instanceMatrix.needsUpdate = true;
  });
  const beige = '#eee3c9';
  const shade = '#d3c5a5';
  return (
    <group>
      <Static>
        <Cyl r={2.05} h={0.14} color="#c9bda4" />
        <Cyl r={1.95} h={0.14} at={[0, 0.14, 0]} color="#eee5d2" />
      </Static>
      <group rotation={[0, FACING, 0]}>
        <Static>
          {/* the box it stands on, with its disk drive and power light */}
          <Box size={[2.5, 0.62, 1.5]} at={[0, 0.28, -0.1]} color={beige} rounded={0.06} />
          <Box size={[0.9, 0.07, 0.03]} at={[0.6, 0.62, 0.66]} color="#3a3f44" shadow={false} />
          <Box size={[0.9, 0.05, 0.03]} at={[0.6, 0.46, 0.66]} color={shade} shadow={false} />
          <Box size={[0.12, 0.07, 0.03]} at={[-1.0, 0.6, 0.66]} color="#5cf2a0" glow={0.9} shadow={false} />
          <Box size={[2.52, 0.09, 1.52]} at={[0, 0.8, -0.1]} color={color} shadow={false} />
          {/* the screen */}
          <Box size={[0.9, 0.22, 0.8]} at={[0, 0.88, -0.05]} color={shade} />
          <Box size={[2.3, 2.0, 1.0]} at={[0, 1.1, 0.3]} color={beige} rounded={0.08} />
          <Box size={[1.7, 1.5, 0.8]} at={[0, 1.3, -0.5]} color={shade} rounded={0.08} />
          <Box size={[1.96, 1.48, 0.06]} at={[0, 1.44, 0.8]} color="#4a4f52" shadow={false} />
          <Box size={[1.8, 1.32, 0.06]} at={[0, 1.52, 0.86]} color="#14283a" glow={0.3} shadow={false} />
          <Cyl r={0.06} h={0.06} at={[0.9, 1.25, 0.82]} rot={[Math.PI / 2, 0, 0]} color={color} low center shadow={false} />
          {/* the keyboard's tray */}
          <Box size={[2.1, 0.16, 0.8]} at={[0, 0.28, 1.33]} color={shade} rounded={0.04} />
        </Static>
        <instancedMesh ref={code} args={[GEO.box, CODE_PAINT, CODE_LINES.length + 1]} frustumCulled={false} />
        <instancedMesh ref={keys} args={[GEO.box, mat('#fbf5e4'), KEY_ROWS * KEY_COLS]} frustumCulled={false} />
      </group>
    </group>
  );
}

/** Pharmaceuticals: a giant stone mortar on a round plinth, with herbs in it. The pestle leans over and grinds round, faster when the district is busy. */
function MortarPestle({ color }: { color: string }) {
  const motion = useMotion();
  const pestle = useRef<Group>(null);
  useFrame(() => {
    if (pestle.current) pestle.current.rotation.y = 0.6 + motion.t * 0.8;
  });
  const stone = '#f1f3ef';
  return (
    <group>
      <Static>
        <Cyl r={2.05} h={0.14} color="#b9c4bd" />
        <Cyl r={1.7} h={0.14} at={[0, 0.14, 0]} color="#dfe6e1" />
        {/* a foot, a waist, a round bowl and a thick lip */}
        <Cyl r={0.98} h={0.2} at={[0, 0.28, 0]} color={stone} />
        <Cyl r={0.62} h={0.36} at={[0, 0.48, 0]} color="#dde2dd" />
        <mesh geometry={GEO.dome} material={mat(stone)} position={[0, 1.72, 0]} rotation={[Math.PI, 0, 0]} scale={[1.5, 1.08, 1.5]} castShadow receiveShadow />
        {/* the wall has 18 flat sides; turned so that one of them faces the camera, for the cross */}
        <Cyl r={1.5} h={0.7} at={[0, 1.72, 0]} rot={[0, FACING - Math.PI / 18, 0]} color={stone} />
        <Cyl r={1.62} h={0.2} at={[0, 2.32, 0]} color={color} />
        <Cyl r={1.36} h={0.03} at={[0, 2.51, 0]} color="#59803f" shadow={false} />
        {HERB_MIX.map(([a, r, y, size, c], i) => (
          <Blob key={i} size={[size, size * 0.55, size * 0.7]} at={[Math.cos(a) * r, y, Math.sin(a) * r]} rot={[i, a, 0.3]} color={c} shadow={false} />
        ))}
        {/* one green cross, a solid block standing well out from the bowl, and low enough to clear the overhanging lip but not hidden by the lamp in front */}
        <group rotation={[0, FACING, 0]}>
          <Box size={[0.22, 0.64, 0.3]} at={[0, 1.46, 1.47]} color={CROSS_GREEN} />
          <Box size={[0.64, 0.22, 0.295]} at={[0, 1.67, 1.47]} color={CROSS_GREEN} />
        </group>
        {/* two capsules and a few tablets, as if dropped: the capsules together on the right, two tablets on the left; clear of the lamp post in front */}
        {[
          [-0.1, 1.37, 1.45, 0.46, color],
          [0.46, 1.48, 0.6, 0.46, '#f0629a'],
        ].map(([a, r, turn, y, c]) => (
          <group key={a as number} position={[Math.cos(a as number) * (r as number), y as number, Math.sin(a as number) * (r as number)]} rotation={[0, turn as number, 0]}>
            <Cyl r={0.18} h={0.25} at={[0.125, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#ffffff" center />
            <Ball r={0.18} at={[0.25, 0, 0]} color="#ffffff" />
            <Cyl r={0.18} h={0.25} at={[-0.125, 0, 0]} rot={[0, 0, Math.PI / 2]} color={c as string} center />
            <Ball r={0.18} at={[-0.25, 0, 0]} color={c as string} />
          </group>
        ))}
        {[
          [1.42, 1.88, 0.14, 0.5, '#f7d04a', '#b08a1c'],
          [1.66, 1.45, 0.28, 1.5, '#9adbe4', '#5a9fab'],
          [0.12, 1.88, 0.14, 0.1, '#ffffff', '#a3aaa9'],
        ].map(([a, r, y, turn, c, line], i) => (
          <group key={a as number} position={[Math.cos(a as number) * (r as number), y as number, Math.sin(a as number) * (r as number)]} rotation={[0, turn as number, 0]}>
            <Cyl r={0.2} h={0.1} color={c as string} />
            {/* the line it is snapped in half along; the first has a cross, for quarters */}
            <Box size={[0.385, 0.012, 0.032]} at={[0, 0.094, 0]} color={line as string} shadow={false} />
            {i === 0 && <Box size={[0.032, 0.012, 0.385]} at={[0, 0.0935, 0]} color={line as string} shadow={false} />}
          </group>
        ))}
      </Static>
      <group ref={pestle} position={[0, 2.35, 0]}>
        <Static moving>
          <group position={[0.42, 0, 0]} rotation={[0, 0, -0.5]}>
            <Ball r={0.36} at={[0, 0.12, 0]} color="#e3e7e2" />
            <Cyl r={0.24} h={1.9} at={[0, 0.15, 0]} color={stone} />
            <Cyl r={0.25} h={0.16} at={[0, 1.55, 0]} color={color} shadow={false} />
            <Ball r={0.33} at={[0, 2.1, 0]} color={stone} />
          </group>
        </Static>
      </group>
    </group>
  );
}

const STRUCK = 14;
/** One blow of the hammer, as shares of it: up slowly, a moment at the top, down fast, a rest on the anvil. */
const BLOW = { up: 0.5, held: 0.6, down: 0.68 };

/** The anvil's body, from the foot up as slices: height, left end, right end, half its depth. Wide feet, a narrow waist, a heel reaching out to the right and a flat left end for the horn. */
const ANVIL_SLICES = [
  [0, -0.98, 0.98, 0.64],
  [0.17, -0.98, 0.98, 0.64],
  [0.26, -0.8, 0.8, 0.52],
  [0.42, -0.5, 0.5, 0.36],
  [0.6, -0.44, 0.42, 0.32],
  [0.78, -0.8, 0.6, 0.45],
  [1.02, -0.8, 1.35, 0.45],
  [1.3, -0.8, 1.35, 0.45],
];
const ANVIL_BODY = (() => {
  const rings = ANVIL_SLICES.map(([y, x1, x2, d]) => [[x1, y, d], [x2, y, d], [x2, y, -d], [x1, y, -d]]);
  const points: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => points.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 4; k++) quad(rings[i - 1][k], rings[i - 1][(k + 1) % 4], rings[i][(k + 1) % 4], rings[i][k]);
  const top = rings[rings.length - 1];
  quad(top[0], top[1], top[2], top[3]);
  const geo = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
  geo.computeVertexNormals();
  return geo;
})();
/** The horn: a blunt cone pointing left whose upper edge is level. Its thick end is at the origin, its upper edge at height 0. */
const HORN = { long: 1.25, thick: 0.25, tip: 0.06 };
const ANVIL_HORN = (() => {
  const { long, thick, tip } = HORN;
  const geo = new CylinderGeometry(tip, thick, long, 12, 1).rotateZ(Math.PI / 2).translate(-long / 2, 0, 0);
  const at = geo.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) - (thick + ((tip - thick) * -at.getX(i)) / long));
  geo.computeVertexNormals();
  return geo;
})();
const ANVIL_Y = 1.18;
/** Where the hammer lands: the middle of the face, and how high the face is. */
const STRIKE = { x: 0.42, y: ANVIL_Y + 1.38 };

/** Steel: a giant anvil. A hammer hangs in the air over it, comes down on the bare face and sparks fly, more often when the district is busy. */
function Anvil({ color }: { color: string }) {
  const motion = useMotion();
  const hammer = useRef<Group>(null);
  const sparks = useRef<InstancedMesh>(null);
  const spark = useMemo(() => new Object3D(), []);
  useFrame(() => {
    const p = (motion.t * 0.3) % 1;
    const lift = p < BLOW.up ? Math.sin((p / BLOW.up) * (Math.PI / 2)) : p < BLOW.held ? 1 : p < BLOW.down ? 1 - ((p - BLOW.held) / (BLOW.down - BLOW.held)) ** 2 : 0;
    if (hammer.current) {
      hammer.current.rotation.z = -lift * 0.75;
      hammer.current.position.y = STRIKE.y + 0.52 + lift * 0.45;
    }
    const m = sparks.current;
    if (!m) return;
    const q = (p - BLOW.down) / (1 - BLOW.down);
    m.visible = q > 0;
    if (q <= 0) return;
    for (let i = 0; i < STRUCK; i++) {
      const a = i * 2.4;
      const far = 0.9 + (i % 4) * 0.45;
      spark.position.set(STRIKE.x + Math.cos(a) * far * q, STRIKE.y + 0.06 + q * (2.6 + (i % 3) * 0.8) - q * q * 4.6, Math.sin(a) * far * q);
      spark.rotation.set(q * 6, i, 0);
      spark.scale.setScalar(0.13 * (1 - q));
      spark.updateMatrix();
      m.setMatrixAt(i, spark.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  const iron = '#58636d';
  const light = '#7b8791';
  return (
    <group>
      <Static>
        <Cyl r={2.05} h={0.14} color="#b4b9b4" />
        <Cyl r={1.75} h={0.14} at={[0, 0.14, 0]} color="#dcdfdb" />
        {/* a log for a block, with two hoops */}
        <Cyl r={1.3} h={0.9} at={[0, 0.28, 0]} color="#a37444" />
        <Cyl r={1.17} h={0.02} at={[0, 1.17, 0]} color="#c99a63" shadow={false} />
        {[0.42, 0.88].map((y) => (
          <Cyl key={y} r={1.33} h={0.11} at={[0, y, 0]} color={color} shadow={false} />
        ))}
        {/* along the screen: the body, the hard steel face on it and the horn, a step lower */}
        <group position={[0, ANVIL_Y, 0]} rotation={[0, Math.PI / 4, 0]}>
          <mesh geometry={ANVIL_BODY} material={mat(iron)} castShadow receiveShadow />
          <Box size={[1.85, 0.1, 0.92]} at={[0.44, 1.28, 0]} color={light} />
          {/* wider than it is high, and its thick end fits inside the body's flat end: any bigger and it looks loose */}
          <mesh geometry={ANVIL_HORN} material={mat(iron)} position={[-0.79, 1.29, 0]} scale={[1, 1, 1.75]} castShadow receiveShadow />
        </group>
      </Static>
      <group rotation={[0, Math.PI / 4, 0]}>
        {/* it swings round the end of its handle, as if someone held it */}
        <group ref={hammer} position={[STRIKE.x + 1.95, STRIKE.y + 0.52, 0]}>
          <Static moving>
            <Cyl r={0.11} h={2.35} at={[-0.9, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#a37444" low center />
            <Cyl r={0.14} h={0.7} at={[-0.05, 0, 0]} rot={[0, 0, Math.PI / 2]} color={color} low center />
            <Box size={[0.56, 0.62, 0.56]} at={[-1.95, -0.31, 0]} color={iron} />
            {[-0.52, 0.3].map((y) => (
              <Box key={y} size={[0.68, 0.22, 0.68]} at={[-1.95, y, 0]} color={light} />
            ))}
          </Static>
        </group>
        <instancedMesh ref={sparks} args={[GEO.box, mat('#ffc04a', 0.9), STRUCK]} frustumCulled={false} />
      </group>
    </group>
  );
}

/** The hose of the giant pump: out of its side, down in a loop beside it, and over to the nozzle, clear of the can. */
const PUMP_HOSE = new TubeGeometry(
  new CatmullRomCurve3([[0.16, 2.63, 0.1], [0.34, 2.63, 0.1], [0.5, 2.46, 0.12], [0.54, 1.6, 0.16], [0.62, 0.95, 0.2], [0.76, 0.95, 0.22], [0.84, 1.7, 0.22], [0.86, 2.6, 0.22], [1.0, 2.98, 0.22], [1.2, 3.02, 0.22]].map(([x, y, z]) => new Vector3(x, y, z))),
  40,
  0.085,
  7,
);
/** Where the drops fall, and the bottom of the spout they leave. */
const SPOUT = { x: 1.5, y: 2.5 };
/** A drop's height as it leaves the spout, its tip just inside, and once it is wholly inside the can. */
const DROP_FROM = SPOUT.y - 0.2;
const DROP_TO = 0.96;
/** The share of the time between drops that one spends falling. */
const DROP_FALL = 0.4;
const REELS = 3;

/** Fuel: an old-fashioned petrol pump as tall as a house, with a glowing globe on top. Drops fall from its nozzle into a can and the numbers roll, faster when the district is busy. */
function GiantPump({ color }: { color: string }) {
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
    reels.current.forEach((g, i) => {
      if (g) g.rotation.x = -motion.t * [2.2, 0.8, 0.25][i];
    });
  });
  const cream = '#f6f1e4';
  const red = '#cf3b30';
  return (
    <group>
      <Static>
        <Cyl r={2.05} h={0.14} color="#c2bcb0" />
        <Cyl r={1.79} h={0.1} at={[0, 0.14, 0]} color={color} shadow={false} />
        <Cyl r={1.75} h={0.14} at={[0, 0.14, 0]} color="#e2ded4" />
        <group rotation={[0, Math.PI / 4, 0]}>
          <group position={[-0.45, 0.28, 0]}>
            <Box size={[1.6, 0.22, 1.15]} color="#5b656d" />
            <Box size={[1.35, 1.35, 0.95]} at={[0, 0.22, 0]} color={red} rounded={0.08} />
            <Box size={[1.2, 1.35, 0.9]} at={[0, 1.5, 0]} color={cream} rounded={0.1} />
            <Box size={[1.42, 0.12, 1.02]} at={[0, 1.5, 0]} color="#e8b01c" />
            <Box size={[1.3, 0.14, 1.0]} at={[0, 2.8, 0]} color={red} />
            {/* the window the numbers roll in */}
            <Box size={[0.96, 0.5, 0.08]} at={[0, 1.98, 0.44]} color="#5b656d" />
            <Box size={[0.82, 0.36, 0.05]} at={[0, 2.05, 0.47]} color="#2a343a" shadow={false} />
            <Box size={[0.62, 0.1, 0.05]} at={[0, 1.76, 0.44]} color="#e8463a" shadow={false} />
            {/* a big drop on its front */}
            <Ball r={0.27} at={[0, 0.72, 0.42]} color={cream} shadow={false} />
            <mesh geometry={GEO.cone} material={mat(cream)} position={[0, 1.02, 0.42]} scale={[0.235, 0.46, 0.235]} />
            <Cyl r={0.2} h={0.16} at={[0, 2.94, 0]} color="#5b656d" low />
            <Ball r={0.5} at={[0, 3.5, 0]} color="#fff1b8" glow={0.55} />
            <Cyl r={0.52} h={0.1} at={[0, 3.45, 0]} color={red} shadow={false} />
          </group>
          <mesh geometry={PUMP_HOSE} material={mat('#2f363c')} castShadow />
          <Box size={[0.2, 0.3, 0.3]} at={[0.22, 2.48, 0.1]} color="#5b656d" />
        </group>
        {/* the nozzle, held in the air by its hose, over an open can */}
        <group rotation={[0, Math.PI / 4, 0]}>
          <Box size={[0.46, 0.22, 0.2]} at={[1.32, 2.9, 0.22]} color="#e8b01c" />
          <Box size={[0.34, 0.05, 0.08]} at={[1.28, 2.76, 0.22]} color="#5b656d" shadow={false} />
          <Cyl r={0.07} h={0.46} at={[SPOUT.x, SPOUT.y, 0.22]} color="#aab2b8" low />
          <group position={[SPOUT.x - 0.06, 0.28, 0.22]}>
            <Box size={[0.7, 0.86, 0.42]} color="#5f8a3a" rounded={0.06} />
            <Box size={[0.5, 0.05, 0.03]} at={[0, 0.4, 0.21]} rot={[0, 0, 0.7]} color="#476a2a" shadow={false} />
            <Box size={[0.5, 0.05, 0.03]} at={[0, 0.4, 0.21]} rot={[0, 0, -0.7]} color="#476a2a" shadow={false} />
            <Cyl r={0.17} h={0.12} at={[0.06, 0.86, 0]} color="#f2c230" low />
            <Cyl r={0.12} h={0.02} at={[0.06, 0.97, 0]} color="#3a2a16" low shadow={false} />
          </group>
        </group>
      </Static>
      <group rotation={[0, Math.PI / 4, 0]}>
        <group position={[-0.45, 2.51, 0.43]}>
          {Array.from({ length: REELS }, (_, i) => (
            <group
              key={i}
              position={[(1 - i) * 0.25, 0, 0]}
              ref={(el) => {
                reels.current[i] = el;
              }}
            >
              <Static moving single>
                <Cyl r={0.155} h={0.2} rot={[0, 0, Math.PI / 2]} color="#fbfaf5" low center />
                {[0, 1, 2, 3].map((k) => (
                  <Box key={k} size={[0.1, 0.09, 0.02]} at={[0, Math.sin(k * 1.571) * 0.15 - 0.045, Math.cos(k * 1.571) * 0.15]} rot={[-k * 1.571, 0, 0]} color="#2a343a" shadow={false} />
                ))}
              </Static>
            </group>
          ))}
        </group>
        <group ref={drop} position={[SPOUT.x, DROP_FROM, 0.22]}>
          <Static moving single>
            <Ball r={0.11} color="#f2a71c" />
            <Cone r={0.095} h={0.2} at={[0, 0.05, 0]} color="#f2a71c" />
          </Static>
        </group>
      </group>
    </group>
  );
}

/** Cement: a water tower on legs, with a lamp on top that turns faster when the district is busy. */
function WaterTower({ color }: { color: string }) {
  const motion = useMotion();
  const lamp = useRef<Group>(null);
  useFrame(() => {
    if (lamp.current) lamp.current.rotation.y = wobble(motion.t * 3);
  });
  return (
    <group>
      <Static>
        {[
          [0.8, 0.8],
          [-0.8, 0.8],
          [-0.8, -0.8],
          [0.8, -0.8],
        ].map(([x, z]) => (
          <Rope key={`${x}${z}`} from={[x, 0, z]} to={[x * 0.7, 3.4, z * 0.7]} color="#8a8174" r={0.08} />
        ))}
        <Box size={[1.3, 0.08, 0.08]} at={[0, 1.6, 0.68]} color="#8a8174" shadow={false} />
        <Box size={[0.08, 0.08, 1.3]} at={[0.68, 1.6, 0]} color="#8a8174" shadow={false} />
        <Cyl r={1.1} h={1.6} at={[0, 3.4, 0]} color="#e6e1d6" />
        <Cyl r={1.12} h={0.3} at={[0, 4.0, 0]} color={color} />
        <Cone r={1.2} h={0.7} at={[0, 5.0, 0]} color="#bdb39f" />
      </Static>
      <group ref={lamp} position={[0, 5.7, 0]}>
        <Cyl r={0.12} h={0.2} color="#5f584f" />
        <Box size={[0.4, 0.14, 0.08]} at={[0.2, 0.1, 0]} color="#ffb340" glow={1.2} shadow={false} />
      </group>
    </group>
  );
}

const DISTRICT_CARS = 6;
const CAR_COLORS = ['#e8524a', '#f0c94a', '#4a90e2', '#f4f4f4', '#7bc96f', '#ff9f43'];

/** Cars circling the district on its side of the avenues around it; more of them, and faster, when the sector is busy. */
function DistrictTraffic({ id }: { id: SectorId }) {
  const motion = useMotion();
  const refs = useRef<(Group | null)[]>([]);
  // one loop for each lane of the near carriageway
  const loops = useMemo(() => LANES_IN.map((d) => {
    const r = inflate(districtRect(id), d);
    return [
      [r.minX, r.minZ],
      [r.maxX, r.minZ],
      [r.maxX, r.maxZ],
      [r.minX, r.maxZ],
    ] as [number, number][];
  }), [id]);
  useFrame(() => {
    const count = agentCount(motion, DISTRICT_CARS, 1);
    refs.current.forEach((g, i) => {
      if (!g) return;
      g.visible = i < count;
      if (!g.visible) return;
      // round the loop backwards: that keeps the district on their left, as in Pakistan
      const s = (((i / DISTRICT_CARS - motion.t * 0.012) % 1) + 1) % 1;
      const side = Math.floor(s * 4);
      const f = s * 4 - side;
      const loop = loops[i % 2];
      const [x0, z0] = loop[side];
      const [x1, z1] = loop[(side + 1) % 4];
      const dx = x1 - x0;
      const dz = z1 - z0;
      g.position.set(x0 + dx * f, 0.05, z0 + dz * f);
      g.rotation.y = Math.atan2(dz, -dx);
    });
  });
  return (
    <>
      {Array.from({ length: DISTRICT_CARS }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          scale={0.8}
        >
          <Car color={CAR_COLORS[i % CAR_COLORS.length]} />
        </group>
      ))}
    </>
  );
}
