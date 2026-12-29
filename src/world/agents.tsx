import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Vector2, type Group, type InstancedMesh } from 'three';
import type { Fuel, Makes, Packs, Steel } from '../config/companies';
import { Product } from './buildings/products';
import { Ball, Blob, Box, Cyl, Dome, GEO, mat, Rope, type Vec3 } from './kit';
import { Static } from './Static';
import { agentCount, useMotion } from './motion';
import { wobble } from './calm';
import { useDraft } from './editDraft';
import { CROSS_GREEN, Pack } from './buildings/packs';
import { FuelGoods } from './buildings/fuels';
import { SteelPile } from './buildings/steel';
import { RollPrint, SPOOL_R } from './buildings/prints';
import { Many } from './movers';

const HELMETS = ['#ffcf3a', '#ffffff', '#ff8a2a'];

/** Legs: how far each sits from the middle, how thick and long it is, and how far it swings (radians) in a stride. */
const LEG = { x: 0.065, r: 0.045, h: 0.28, swing: 0.5 };
const WORKER_LEGS = '#3c4a66';
const OFFICE_LEGS = '#2f3440';

/** Two legs side by side, standing still, with a gap between them that shows from the front. */
function Legs({ color }: { color: string }) {
  return (
    <>
      {[-LEG.x, LEG.x].map((x) => (
        <Cyl key={x} r={LEG.r} h={LEG.h} at={[x, 0, 0]} color={color} low shadow={false} />
      ))}
    </>
  );
}

/** A little worker in a hi-vis vest and hard hat, about 0.8 units tall. */
export function Worker({ helmet = '#ffcf3a', legs = true }: { helmet?: string; legs?: boolean }) {
  return (
    <Static moving single cast={false}>
      {legs && <Legs color={WORKER_LEGS} />}
      <Cyl r={0.13} h={0.3} at={[0, 0.26, 0]} color="#ff7a1a" low />
      <Ball r={0.11} at={[0, 0.68, 0]} color="#c98d62" shadow={false} />
      <Dome r={0.12} at={[0, 0.72, 0]} color={helmet} />
    </Static>
  );
}

const SHIRTS = ['#4f7fd1', '#e8e3d6', '#d65a5a', '#3f9a7a', '#f0b84a', '#8a6ad1'];

/** Someone in office clothes, about 0.8 units tall. */
export function OfficeWorker({ shirt = '#4f7fd1', hair = '#3a2a20', legs = true }: { shirt?: string; hair?: string; legs?: boolean }) {
  return (
    <Static moving single cast={false}>
      {legs && <Legs color={OFFICE_LEGS} />}
      <Cyl r={0.13} h={0.3} at={[0, 0.26, 0]} color={shirt} low />
      <Ball r={0.11} at={[0, 0.68, 0]} color="#c98d62" shadow={false} />
      <Dome r={0.115} at={[0, 0.7, 0]} color={hair} />
    </Static>
  );
}

/** A lane people walk back and forth along: [x1, z1, x2, z2] in plot coordinates. */
export type Lane = [number, number, number, number];

const BODY = new Matrix4();
const HIP = new Matrix4();
const SHIN = new Matrix4();

/**
 * Up to `max` workers pacing along lanes. How many are out follows Activity;
 * how fast they walk follows the plot's motion clock. Their legs swing from the
 * hip as they go: all the legs of one group are a single instanced mesh, so
 * walking costs one draw call per group, not two per person.
 */
export function Workers({ lanes, max, min = 0, office = false }: { lanes: Lane[]; max: number; min?: number; office?: boolean }) {
  const motion = useMotion();
  const refs = useRef<(Group | null)[]>([]);
  const legs = useRef<InstancedMesh>(null);
  useFrame(() => {
    const count = agentCount(motion, max, min);
    let drawn = 0;
    refs.current.forEach((g, i) => {
      if (!g) return;
      g.visible = i < count;
      if (!g.visible) return;
      const [x1, z1, x2, z2] = lanes[i % lanes.length];
      const raw = motion.t * (0.09 + (i % 3) * 0.025) + i * 0.37;
      const f = raw - Math.floor(raw);
      const s = f < 0.5 ? f * 2 : 2 - f * 2;
      const stride = motion.t * 7 + i;
      g.position.set(x1 + (x2 - x1) * s, Math.abs(wobble(Math.sin(stride))) * 0.04, z1 + (z2 - z1) * s);
      const dx = (x2 - x1) * (f < 0.5 ? 1 : -1);
      const dz = (z2 - z1) * (f < 0.5 ? 1 : -1);
      g.rotation.y = Math.atan2(dx, dz);
      if (!legs.current) return;
      // the body is highest with the legs together and lowest at full stride
      const swing = wobble(Math.cos(stride)) * LEG.swing;
      BODY.makeRotationY(g.rotation.y).setPosition(g.position);
      for (const side of [-1, 1]) {
        HIP.makeRotationX(swing * side).setPosition(LEG.x * side, LEG.h, 0);
        SHIN.makeScale(LEG.r, LEG.h, LEG.r).setPosition(0, -LEG.h / 2, 0);
        legs.current.setMatrixAt(drawn++, HIP.premultiply(BODY).multiply(SHIN));
      }
    });
    if (legs.current) {
      legs.current.count = drawn;
      legs.current.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      {Array.from({ length: max }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
        >
          {office ? <OfficeWorker legs={false} shirt={SHIRTS[i % SHIRTS.length]} hair={i % 3 === 0 ? '#6b4a2a' : '#2a211c'} /> : <Worker legs={false} helmet={HELMETS[i % HELMETS.length]} />}
        </group>
      ))}
      {/* never culled: the legs are spread over the whole plot, and they start out with no one drawn */}
      <Many key={max} ref={legs} args={[GEO.cylLow, mat(office ? OFFICE_LEGS : WORKER_LEGS), max * 2]} count={0} frustumCulled={false} receiveShadow />
    </>
  );
}

/** The mixer drum's outline, [radius, distance along its axis] from the cab end to the open back end. */
const DRUM_PROFILE: [number, number][] = [
  [0.28, -0.65],
  [0.47, -0.3],
  [0.47, 0.12],
  [0.22, 0.72],
];
const DRUM_SIDES = 18;

const DRUM = new LatheGeometry(
  [new Vector2(0, -0.65), ...DRUM_PROFILE.map(([r, y]) => new Vector2(r, y)), new Vector2(0, 0.72)],
  DRUM_SIDES,
);

/**
 * Thin fins wound around the drum, as on a real mixer. As the drum turns they travel along it, which is
 * what makes the turning visible. Cut at the drum's sides and profile corners, so every piece lies flat on it.
 */
function drumFins(starts: number, turns: number, width: number) {
  const [first, last] = [DRUM_PROFILE[0][1], DRUM_PROFILE[DRUM_PROFILE.length - 1][1]];
  const rise = (last - first) / (turns * DRUM_SIDES);
  const extra = Math.ceil(width / rise);
  const pos: number[] = [];
  // points are [share of the way across one drum side, distance along the axis]
  type P = [number, number];
  const cut = (poly: P[], y: number, sign: number) =>
    poly.flatMap((p, i): P[] => {
      const q = poly[(i + 1) % poly.length];
      const [dp, dq] = [(p[1] - y) * sign, (q[1] - y) * sign];
      const out: P[] = dp >= 0 ? [p] : [];
      if (dp * dq < 0) out.push([p[0] + ((q[0] - p[0]) * dp) / (dp - dq), y]);
      return out;
    });
  for (let s = 0; s < starts; s++) {
    for (let i = -extra; i < turns * DRUM_SIDES + extra; i++) {
      const y = first + i * rise;
      const a0 = ((i + Math.round((s * DRUM_SIDES) / starts)) / DRUM_SIDES) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / DRUM_SIDES;
      for (let k = 1; k < DRUM_PROFILE.length; k++) {
        const [[r0, y0], [r1, y1]] = [DRUM_PROFILE[k - 1], DRUM_PROFILE[k]];
        const piece = cut(cut([[0, y], [1, y + rise], [1, y + rise + width], [0, y + width]], y0, 1), y1, -1);
        const pts = piece.map(([f, py]) => {
          const r = r0 + ((r1 - r0) * (py - y0)) / (y1 - y0) + 0.01;
          return [r * (Math.sin(a0) * (1 - f) + Math.sin(a1) * f), py, r * (Math.cos(a0) * (1 - f) + Math.cos(a1) * f)];
        });
        for (let j = 2; j < pts.length; j++) pos.push(...pts[0], ...pts[j - 1], ...pts[j]);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

const DRUM_FINS = drumFins(2, 1, 0.09);

/** Cement mixer truck, nose along +x. The drum turns with the plot's motion clock. */
export function MixerTruck(props: { cab?: string; __src?: string }) {
  const { cab = '#f2b632', __src } = useDraft(props);
  const motion = useMotion();
  const drum = useRef<Group>(null);
  useFrame(() => {
    if (drum.current) drum.current.rotation.x = motion.t * 2.5;
  });
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.2, 0.35, 0.8]} at={[0, 0.2, 0]} color="#5a544d" />
        <Box size={[0.65, 0.75, 0.8]} at={[0.85, 0.5, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.18, 0.85, 0]} color="#cfe9f7" shadow={false} />
        <Box size={[0.14, 0.36, 0.5]} at={[-0.85, 0.53, 0]} color="#5a544d" shadow={false} />
        <Box size={[0.5, 0.06, 0.26]} at={[-1.2, 0.8, 0]} rot={[0, 0, 0.7]} color="#8f8b82" shadow={false} />
        {[-0.7, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
      <group position={[-0.35, 1.1, 0]} rotation={[0, 0, -0.25]}>
        <group ref={drum}>
          <Static moving single>
            <mesh geometry={DRUM} material={mat('#c4c1b8')} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow />
            <mesh geometry={DRUM_FINS} material={mat('#7d7a72')} rotation={[0, 0, Math.PI / 2]} />
            <Cyl r={0.17} h={0.02} at={[-0.725, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#3a3733" center shadow={false} />
          </Static>
        </group>
      </group>
    </group>
  );
}

/** Armoured cash van, nose along +x, with a stripe in the bank's color. */
export function CashVan(props: { stripe: string; __src?: string }) {
  const { stripe, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[1.7, 0.95, 0.8]} at={[-0.15, 0.18, 0]} color="#8c99a6" rounded={0.08} />
        <Box size={[1.72, 0.14, 0.82]} at={[-0.15, 0.6, 0]} color={stripe} shadow={false} />
        <Box size={[0.5, 0.7, 0.8]} at={[0.85, 0.18, 0]} color="#7a8794" rounded={0.08} />
        <Box size={[0.06, 0.28, 0.62]} at={[1.1, 0.55, 0]} color="#cfe9f7" shadow={false} />
        {[-0.6, 0.75].map((x) => (
          <Cyl key={x} r={0.18} h={0.86} at={[x, 0.18, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Small courier van, nose along +x. */
export function Van(props: { color: string; __src?: string }) {
  const { color, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[1.5, 0.8, 0.72]} at={[-0.1, 0.16, 0]} color="#f4f4f6" rounded={0.1} />
        <Box size={[1.52, 0.16, 0.74]} at={[-0.1, 0.45, 0]} color={color} shadow={false} />
        <Box size={[0.06, 0.28, 0.58]} at={[0.66, 0.6, 0]} color="#cfe9f7" shadow={false} />
        {[-0.5, 0.42].map((x) => (
          <Cyl key={x} r={0.16} h={0.78} at={[x, 0.16, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Tanker truck, nose along +x. */
export function Tanker(props: { cab: string; __src?: string }) {
  const { cab, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.2, 0.3, 0.8]} at={[0, 0.2, 0]} color="#5a544d" />
        <Box size={[0.6, 0.75, 0.8]} at={[0.85, 0.45, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.16, 0.8, 0]} color="#cfe9f7" shadow={false} />
        <Cyl r={0.4} h={1.45} at={[-0.35, 0.92, 0]} rot={[0, 0, Math.PI / 2]} color="#e8e6e1" center />
        <Cyl r={0.41} h={0.12} at={[-0.35, 0.92, 0]} rot={[0, 0, Math.PI / 2]} color={cab} center shadow={false} />
        {[-0.7, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Flatbed stacked with sacks of fertilizer, nose along +x. */
export function SackTruck(props: { cab: string; __src?: string }) {
  const { cab, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.2, 0.3, 0.8]} at={[0, 0.2, 0]} color="#5a544d" />
        <Box size={[0.6, 0.75, 0.8]} at={[0.85, 0.45, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.16, 0.8, 0]} color="#cfe9f7" shadow={false} />
        {[-0.85, -0.35, 0.15].map((x) => (
          <Box key={x} size={[0.46, 0.28, 0.8]} at={[x, 0.5, 0]} color="#f6f3e8" />
        ))}
        <Box size={[1.46, 0.06, 0.82]} at={[-0.35, 0.78, 0]} color={cab} shadow={false} />
        {[-0.6, -0.1].map((x) => (
          <Box key={x} size={[0.46, 0.26, 0.7]} at={[x, 0.84, 0]} color="#f6f3e8" />
        ))}
        {[-0.7, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Open coal truck, nose along +x, heaped full. */
export function CoalTruck(props: { cab: string; __src?: string }) {
  const { cab, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.2, 0.3, 0.8]} at={[0, 0.2, 0]} color="#5a544d" />
        <Box size={[0.6, 0.75, 0.8]} at={[0.85, 0.45, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.16, 0.8, 0]} color="#cfe9f7" shadow={false} />
        <Box size={[1.5, 0.5, 0.84]} at={[-0.35, 0.5, 0]} color="#8f979c" />
        <Blob size={[0.62, 0.32, 0.36]} at={[-0.35, 1.0, 0]} color="#33302e" />
        {[-0.7, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Two-deck transporter, nose along +x, loaded with new vehicles. */
export function Transporter(props: { cab: string; makes: Makes; paint: string[]; __src?: string }) {
  const { cab, makes, paint, __src } = useDraft(props);
  const bikes = makes === 'bikes';
  const along = bikes ? [-0.8, -0.35, 0.1] : [-0.74, 0.02];
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.2, 0.16, 0.7]} at={[0, 0.2, 0]} color="#5a544d" />
        <Box size={[0.5, 0.85, 0.78]} at={[0.88, 0.3, 0]} color={cab} rounded={0.08} />
        <Box size={[0.06, 0.3, 0.6]} at={[1.13, 0.75, 0]} color="#cfe9f7" shadow={false} />
        <Box size={[1.62, 0.07, 0.74]} at={[-0.34, 0.95, 0]} color={cab} />
        {[-1.1, 0.42].flatMap((x) => [-0.34, 0.34].map((z) => <Box key={`${x}${z}`} size={[0.07, 0.62, 0.07]} at={[x, 0.36, z]} color="#d3d9db" shadow={false} />))}
        {[0.36, 1.02].flatMap((y, deck) => along.map((x, i) => <Product key={`${deck}${i}`} kind={makes} color={paint[(deck * 2 + i) % paint.length]} at={[x, y, 0]} size={0.76} />))}
        {[-0.75, -0.4, 0.85].map((x) => (
          <Cyl key={x} r={0.18} h={0.86} at={[x, 0.18, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Where the rolls lie on a cloth truck, [z, y]: two on the bearers, the third in the dip between them. */
const BED_Y = 0.5;
const LOAD: [number, number][] = [
  [-SPOOL_R, BED_Y + 0.04 + SPOOL_R],
  [SPOOL_R, BED_Y + 0.04 + SPOOL_R],
  [0, BED_Y + 0.04 + SPOOL_R * (1 + Math.sqrt(3))],
];
/** A strap pulled tight over that load, [z, y] from one side of the bed to the other: up past the lower roll, straight to the top one and over it. */
const STRAP: [number, number][] = (() => {
  const r = SPOOL_R + 0.012;
  const on = ([z, y]: [number, number], deg: number): [number, number] => [z + Math.sin((deg * Math.PI) / 180) * r, y + Math.cos((deg * Math.PI) / 180) * r];
  const half: [number, number][] = [[2 * SPOOL_R + 0.012, BED_Y - 0.14], on(LOAD[1], 90), on(LOAD[1], 75), on(LOAD[1], 60), on(LOAD[2], 60), on(LOAD[2], 36), on(LOAD[2], 12)];
  return [...half, ...half.map(([z, y]): [number, number] => [-z, y]).reverse()];
})();

/** Flatbed truck, nose along +x, with three rolls of cloth strapped down on it. */
export function ClothTruck(props: { cab: string; rolls: string[]; __src?: string }) {
  const { cab, rolls, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.2, 0.3, 0.8]} at={[0, 0.2, 0]} color="#5a544d" />
        <Box size={[0.6, 0.75, 0.8]} at={[0.85, 0.45, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.16, 0.8, 0]} color="#cfe9f7" shadow={false} />
        {/* the board behind the cab, and the bearers under the rolls */}
        <Box size={[0.05, 0.62, 0.8]} at={[0.5, BED_Y, 0]} color="#9a6b40" shadow={false} />
        {[-0.85, -0.3, 0.25].map((x) => (
          <Box key={x} size={[0.1, 0.04, 0.78]} at={[x, BED_Y, 0]} color="#9a6b40" shadow={false} />
        ))}
        {LOAD.map(([z, y], i) => (
          <group key={i} position={[-0.32, y, z]}>
            <Cyl r={SPOOL_R} h={1.4} rot={[0, 0, Math.PI / 2]} color={rolls[i % rolls.length]} center />
            <Cyl r={SPOOL_R * 0.36} h={1.5} rot={[0, 0, Math.PI / 2]} color="#e9d9b8" low center shadow={false} />
            {/* the print on the lower two is turned to the side, where it shows */}
            <group rotation={[0, Math.PI / 2, 0]}>
              <group rotation={[0, 0, [-0.65, 0.65, 0][i]]}>
                <RollPrint kind={rolls[i % rolls.length] === '#e87fa3' ? 'diamonds' : 'flowers'} r={SPOOL_R} length={1.4} on={rolls[i % rolls.length]} accent={cab} shift={i} />
              </group>
            </group>
          </group>
        ))}
        {[-0.75, 0.1].map((x) => (
          <group key={x}>
            {STRAP.slice(1).map(([z, y], i) => {
              const [z0, y0] = STRAP[i];
              return <Box key={i} size={[0.07, 0.018, Math.hypot(z - z0, y - y0) + 0.012]} at={[x, (y + y0) / 2 - 0.009, (z + z0) / 2]} rot={[-Math.atan2(y - y0, z - z0), 0, 0]} color="#3f3a40" shadow={false} />;
            })}
            {/* the buckles that pull it tight */}
            {[-1, 1].map((side) => (
              <Box key={side} size={[0.11, 0.1, 0.04]} at={[x, BED_Y - 0.1, side * 0.42]} color="#d9dde0" shadow={false} />
            ))}
          </group>
        ))}
        {[-0.7, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Delivery truck, nose along +x, open at the sides so its cartons show, with a big model of the pack on its roof. */
export function FoodTruck(props: { cab: string; accent: string; packs: Packs; __src?: string }) {
  const { cab, accent, packs, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.2, 0.3, 0.8]} at={[0, 0.2, 0]} color="#5a544d" />
        <Box size={[0.6, 0.75, 0.8]} at={[0.85, 0.45, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.16, 0.8, 0]} color="#cfe9f7" shadow={false} />
        {/* the body: a front and a back wall, a middle post and a roof */}
        {[-1.06, 0.46].map((x) => (
          <Box key={x} size={[0.06, 0.78, 0.8]} at={[x, 0.5, 0]} color="#f7f4ea" />
        ))}
        <Box size={[0.05, 0.74, 0.82]} at={[-0.3, 0.5, 0]} color="#f7f4ea" shadow={false} />
        <Box size={[1.62, 0.08, 0.86]} at={[-0.3, 1.26, 0]} color="#f7f4ea" />
        <Box size={[1.64, 0.1, 0.88]} at={[-0.3, 1.18, 0]} color={accent} shadow={false} />
        {[-0.86, -0.52, -0.08, 0.26].flatMap((x) => [-0.2, 0.2].flatMap((z) => [0, 1].map((y) => <Pack key={`${x}${z}${y}`} kind="carton" accent={accent} at={[x, 0.5 + y * 0.25, z]} size={1.02} />)))}
        <Pack kind={packs} accent={accent} at={[-0.3, 1.33, 0]} size={1.7} rotY={0.3} />
        {[-0.7, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Delivery van of a pharmaceutical plant, nose along +x: a clean white box with a stripe in the company's color and a green cross on its sides. */
export function PharmaVan(props: { cab: string; accent: string; __src?: string }) {
  const { cab, accent, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.2, 0.3, 0.8]} at={[0, 0.2, 0]} color="#59636a" />
        <Box size={[0.6, 0.72, 0.8]} at={[0.85, 0.45, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.16, 0.78, 0]} color="#cfe9f7" shadow={false} />
        <Box size={[1.62, 0.84, 0.86]} at={[-0.3, 0.46, 0]} color="#fafcfc" rounded={0.05} />
        <Box size={[1.64, 0.13, 0.88]} at={[-0.3, 0.52, 0]} color={accent} shadow={false} />
        <Box size={[0.42, 0.14, 0.9]} at={[-0.3, 0.88, 0]} color={CROSS_GREEN} shadow={false} />
        <Box size={[0.14, 0.42, 0.9]} at={[-0.3, 0.74, 0]} color={CROSS_GREEN} shadow={false} />
        {/* it is kept cold */}
        <Box size={[0.2, 0.26, 0.56]} at={[0.56, 1.06, 0]} color="#c3ccd1" />
        {[-0.7, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Flatbed truck of a steel mill, nose along +x, loaded with what the mill makes. */
export function SteelTruck(props: { cab: string; accent: string; steel: Steel; __src?: string }) {
  const { cab, accent, steel, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.3, 0.18, 0.8]} at={[0, 0.26, 0]} color="#454e56" />
        <Box size={[0.58, 0.78, 0.8]} at={[0.88, 0.44, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.18, 0.82, 0]} color="#cfe9f7" shadow={false} />
        <Box size={[1.64, 0.07, 0.86]} at={[-0.33, 0.44, 0]} color={accent} />
        <Box size={[0.07, 0.5, 0.8]} at={[0.48, 0.5, 0]} color="#454e56" />
        <SteelPile kind={steel} accent={accent} at={[-0.38, 0.51, 0]} size={0.88} long={steel === 'coils' ? 1.1 : 1.7} />
        {[-0.85, -0.4, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Truck of a fuel company, nose along +x: a road tanker in its colors for petrol, a flatbed with its goods for the others. */
export function FuelTruck(props: { cab: string; accent: string; fuel: Fuel; __src?: string }) {
  const { cab, accent, fuel, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <Box size={[2.3, 0.18, 0.8]} at={[0, 0.26, 0]} color="#454e56" />
        <Box size={[0.58, 0.78, 0.8]} at={[0.88, 0.44, 0]} color={cab} rounded={0.08} />
        <Box size={[0.08, 0.3, 0.6]} at={[1.18, 0.82, 0]} color="#cfe9f7" shadow={false} />
        {fuel === 'petrol' ? (
          <>
            {/* a tank as wide as the truck, with a band along it and two filling lids on top */}
            <Cyl r={0.41} h={1.6} at={[-0.35, 0.86, 0]} rot={[0, 0, Math.PI / 2]} color="#f3f1ea" center />
            {[-0.78, 0.08].map((x) => (
              <Cyl key={x} r={0.42} h={0.24} at={[x, 0.86, 0]} rot={[0, 0, Math.PI / 2]} color={accent} center shadow={false} />
            ))}
            <Cyl r={0.33} h={1.68} at={[-0.35, 0.86, 0]} rot={[0, 0, Math.PI / 2]} color="#aab2b8" center shadow={false} />
            {[-0.62, -0.08].map((x) => (
              <Cyl key={x} r={0.13} h={0.08} at={[x, 1.25, 0]} color="#5b656d" low shadow={false} />
            ))}
          </>
        ) : (
          <>
            <Box size={[1.64, 0.07, 0.86]} at={[-0.33, 0.44, 0]} color={accent} />
            <Box size={[0.07, 0.5, 0.8]} at={[0.48, 0.5, 0]} color="#454e56" />
            {fuel === 'gas' ? (
              <SteelPile kind="pipes" accent={accent} at={[-0.38, 0.51, 0]} size={0.88} long={1.7} />
            ) : (
              <>
                {[-0.78, 0.03].map((x) => (
                  <FuelGoods key={x} kind={fuel} accent={accent} at={[x, 0.51, 0]} />
                ))}
                {[-0.4, 0.4].map((z) => (
                  <Box key={z} size={[1.64, 0.05, 0.04]} at={[-0.33, 0.76, z]} color="#5b656d" shadow={false} />
                ))}
              </>
            )}
          </>
        )}
        {[-0.85, -0.4, 0.85].map((x) => (
          <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
        ))}
      </Static>
    </group>
  );
}

/** Flatbed of a sugar mill, nose along +x, stacked with sacks of sugar. */
export function SugarTruck(props: { cab: string; accent: string; __src?: string }) {
  const { cab, accent, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        <FlatbedBase cab={cab} accent={accent} />
        {[-0.92, -0.6, -0.28, 0.04, 0.34].flatMap((x, i) => [-0.25, 0, 0.25].flatMap((z) => [0, 1, 2].filter((y) => y < 2 || (z === 0 && i > 0 && i < 4)).map((y) => <Pack key={`${x}${z}${y}`} kind="sack" accent={accent} at={[x, 0.51 + y * 0.215, z]} size={1.02} />)))}
      </Static>
    </group>
  );
}

const CANE_LOAD = ['#9cbb4c', '#b3cb62', '#7f9f3c', '#8d6a86'];

const TYRE = '#2c2c34';
const HUB = '#f2c230';

function Wheel({ at, r, w }: { at: Vec3; r: number; w: number }) {
  return (
    <>
      <Cyl r={r} h={w} at={at} rot={[Math.PI / 2, 0, 0]} color={TYRE} center shadow={false} />
      <Cyl r={r * 0.55} h={w + 0.02} at={at} rot={[Math.PI / 2, 0, 0]} color={HUB} low center shadow={false} />
    </>
  );
}

/** Tractor bringing sugar cane to the mill on a trolley, nose along +x, loaded far higher and longer than it should be. */
export function CaneTractor(props: { accent: string; __src?: string }) {
  const { accent, __src } = useDraft(props);
  return (
    <group userData={__src ? { src: __src } : undefined}>
      <Static moving single>
        {/* the tractor: bonnet with its exhaust, big back wheels under mudguards, a sunshade over the driver */}
        <group position={[0.68, 0, 0]}>
          <Box size={[0.58, 0.24, 0.28]} at={[0.24, 0.36, 0]} color={accent} rounded={0.04} />
          <Box size={[0.03, 0.18, 0.22]} at={[0.54, 0.38, 0]} color={TYRE} shadow={false} />
          <Cyl r={0.03} h={0.36} at={[0.34, 0.58, 0]} color="#454e56" low shadow={false} />
          <Box size={[0.44, 0.18, 0.3]} at={[-0.24, 0.28, 0]} color="#454e56" />
          <Box size={[0.2, 0.05, 0.24]} at={[-0.28, 0.46, 0]} color={TYRE} shadow={false} />
          <Cyl r={0.095} h={0.02} at={[-0.07, 0.7, 0]} rot={[0, 0, 0.55]} color={TYRE} low center shadow={false} />
          <Rope from={[0, 0.56, 0]} to={[-0.07, 0.7, 0]} r={0.015} color={TYRE} />
          {[-1, 1].map((z) => (
            <group key={z}>
              <Box size={[0.5, 0.04, 0.17]} at={[-0.24, 0.61, z * 0.3]} color={accent} />
              <Wheel at={[-0.24, 0.29, z * 0.3]} r={0.29} w={0.14} />
              <Wheel at={[0.4, 0.17, z * 0.24]} r={0.17} w={0.11} />
              <Box size={[0.03, 0.56, 0.03]} at={[-0.45, 0.6, z * 0.2]} color={TYRE} shadow={false} />
            </group>
          ))}
          <Box size={[0.52, 0.04, 0.56]} at={[-0.27, 1.16, 0]} color={HUB} />
          <Cyl r={0.11} h={0.28} at={[-0.28, 0.5, 0]} color="#f0ede2" low shadow={false} />
          <Ball r={0.095} at={[-0.28, 0.87, 0]} color="#c98d62" shadow={false} />
          <Dome r={0.1} at={[-0.28, 0.89, 0]} color="#3a2a20" />
          <Box size={[0.4, 0.05, 0.06]} at={[-0.6, 0.27, 0]} color="#454e56" shadow={false} />
        </group>
        {/* the trolley, with posts that hold the load in */}
        <group position={[-0.62, 0, 0]}>
          <Box size={[1.2, 0.07, 0.66]} at={[0, 0.36, 0]} color="#7e4f28" />
          {[-1, 1].map((z) => (
            <group key={z}>
              <Box size={[1.2, 0.18, 0.04]} at={[0, 0.42, z * 0.33]} color={accent} />
              <Wheel at={[-0.3, 0.19, z * 0.3]} r={0.19} w={0.12} />
              <Wheel at={[0.14, 0.19, z * 0.3]} r={0.19} w={0.12} />
              {[-0.5, 0, 0.5].map((x) => (
                <Box key={x} size={[0.045, 0.66, 0.045]} at={[x, 0.42, z * 0.36]} color={HUB} shadow={false} />
              ))}
            </group>
          ))}
          {[5, 5, 6, 5, 4].flatMap((n, y) =>
            Array.from({ length: n }, (_, i) => {
              const k = i * 7 + y * 3;
              return <Cyl key={`${y}${i}`} r={0.068} h={1.3 + (k % 5) * 0.07} at={[-0.04 - ((i + y) % 3) * 0.05, 0.5 + y * 0.12, (i - (n - 1) / 2) * 0.122]} rot={[0, 0, Math.PI / 2]} color={CANE_LOAD[(i * 5 + y * 2) % CANE_LOAD.length]} low center shadow={y > 2} />;
            }),
          )}
          {[-0.3, 0.3].map((x) => (
            <Box key={x} size={[0.045, 0.03, 0.52]} at={[x, 1.05, 0]} color="#d8b98a" shadow={false} />
          ))}
        </group>
      </Static>
    </group>
  );
}

function FlatbedBase({ cab, accent }: { cab: string; accent: string }) {
  return (
    <>
      <Box size={[2.3, 0.18, 0.8]} at={[0, 0.26, 0]} color="#454e56" />
      <Box size={[0.58, 0.78, 0.8]} at={[0.88, 0.44, 0]} color={cab} rounded={0.08} />
      <Box size={[0.08, 0.3, 0.6]} at={[1.18, 0.82, 0]} color="#cfe9f7" shadow={false} />
      <Box size={[1.64, 0.07, 0.86]} at={[-0.33, 0.44, 0]} color={accent} />
      <Box size={[0.07, 0.5, 0.8]} at={[0.53, 0.5, 0]} color="#454e56" />
      {[-0.85, -0.4, 0.85].map((x) => (
        <Cyl key={x} r={0.2} h={0.9} at={[x, 0.2, 0]} rot={[Math.PI / 2, 0, 0]} color="#2c2c34" low center shadow={false} />
      ))}
    </>
  );
}
