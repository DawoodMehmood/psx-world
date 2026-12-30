import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CatmullRomCurve3, DoubleSide, LatheGeometry, MeshBasicMaterial, MeshStandardMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3, type Group } from 'three';
import { Ball, Box, Cyl, Dome, mat, Rope, type Vec3 } from '../kit';
import { wobble } from '../calm';
import { dropMark } from '../dropMark';
import { useMotion } from '../motion';
import { Static } from '../Static';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;

const RED = '#d23b2e';
const RED_DARK = '#a92c23';
const TIN = '#c3cace';
const DARK = '#3c454b';

const lathe = (points: [number, number][], sides: number) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), sides);
/** The tank that holds the kerosene: about as wide as the globe, rounded over at the shoulder. */
const TANK = lathe([[0, 0], [1.27, 0], [1.34, 0.12], [1.34, 0.66], [1.22, 0.93], [0.95, 1.1], [0.68, 1.18], [0, 1.18]], 28);
/** The band round it, and the darker rim it stands on. */
const BAND = lathe([[1.36, 0.3], [1.36, 0.5]], 28);
const FOOT = lathe([[1.32, 0], [1.4, 0.04], [1.4, 0.16], [1.34, 0.2]], 28);
/** The globe: narrow at both ends and round in the middle. */
const GLOBE_SHAPE: [number, number][] = [[0.78, 0], [1.05, 0.3], [1.28, 0.8], [1.32, 1.2], [1.18, 1.7], [0.92, 2.1], [0.74, 2.35]];
const GLOBE = lathe(GLOBE_SHAPE, 28);
/** Light caught on the glass: a broad streak and a thin one down its left side, and a short one low on the right. Where it starts round the globe, how wide it is, and the first and last ring of the shape. */
const SHINE = ([[-0.98, 0.26, 1, 5], [-0.6, 0.08, 2, 5], [0.72, 0.16, 1, 3]] as const).map(
  ([from, wide, a, b]) => new LatheGeometry(GLOBE_SHAPE.slice(a, b + 1).map(([x, y]) => new Vector2(x + 0.02, y)), 4, from, wide),
);
const GLOBE_Y = 1.75;
const GLASS = new MeshStandardMaterial({ color: '#cfeaf7', transparent: true, opacity: 0.34, depthWrite: false, roughness: 0.25, flatShading: true });
const SHINE_PAINT = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false, side: DoubleSide });
/** A tongue of flame, one unit tall from its foot: round low down, drawn to a point. */
const FLAME = lathe([[0, 0], [0.62, 0.05], [1, 0.26], [0.86, 0.48], [0.44, 0.76], [0, 1]], 12);
/** The flame's layers from the outside in: how wide, how tall, its color. */
const LAYERS: [number, number, string, number][] = [
  [0.5, 1.72, '#f0590a', 0.45],
  [0.36, 1.24, '#ff9d14', 0.6],
  [0.2, 0.74, '#ffe36a', 0.75],
];
/** The drop of kerosene on the tin's label. */
const TIN_MARK = dropMark(0.1, 0.3);
/** The tin's handle: one bent tube. */
const TIN_HANDLE = new TubeGeometry(
  new CatmullRomCurve3([[-0.36, 1.0], [-0.33, 1.17], [-0.22, 1.27], [-0.09, 1.285], [0.04, 1.27], [0.15, 1.17], [0.18, 1.0]].map(([x, y]) => new Vector3(x, y, 0))),
  32,
  0.05,
  10,
);
/** Half of the wire handle: a tall hoop standing over the cap. */
const HANDLE = new TorusGeometry(1.42, 0.065, 8, 30, Math.PI).scale(1, 1.18, 1);
const WIRE = new TorusGeometry(1.36, 0.035, 6, 36).rotateX(Math.PI / 2);

/** A match, the same in the box and out of it: its head at `at`, its stick running off along +x. */
function Match({ at, head, turn = 0 }: { at: Vec3; head: string; turn?: number }) {
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <Rope from={[0, 0, 0]} to={[1, 0, 0]} r={0.04} color="#e3c48f" />
      <Ball r={0.065} color={head} shadow={false} />
    </group>
  );
}

/** A giant laltain, the kerosene lantern that lit homes before electricity. The busier the sector, the higher its flame. */
export function Lantern({ color }: { color: string }) {
  const motion = useMotion();
  const flame = useRef<Group>(null);
  useFrame(() => {
    const t = motion.t;
    const high = 0.62 + motion.intensity * 0.5;
    if (flame.current) {
      flame.current.children.forEach((m, i) => {
        const [w, h] = LAYERS[i];
        const lick = 1 + wobble(Math.sin(t * (5 + i * 1.7) + i)) * 0.05 + wobble(Math.sin(t * 11.3 + i * 2)) * 0.025;
        m.scale.set(w * (0.8 + high * 0.22), h * high * lick, w * (0.8 + high * 0.22));
        m.rotation.z = wobble(Math.sin(t * 2.3 + i * 0.6)) * 0.05;
      });
    }
  });
  const top = GLOBE_Y + 2.35;
  return (
    <group rotation={[0, FACING, 0]} scale={0.9}>
      <Static>
        <Cyl r={3.85} h={0.14} color="#cdb892" />
        <group position={[0, 0.14, 0]}>
          <mesh geometry={TANK} material={mat(RED)} castShadow receiveShadow />
          <mesh geometry={FOOT} material={mat(RED_DARK)} receiveShadow />
          <mesh geometry={BAND} material={mat(color)} receiveShadow />
          {/* the cap the kerosene goes in by, on the slope of the shoulder, clear of the burner's rim */}
          <group rotation={[0, -0.67, 0]}>
            <group position={[0, 0.95, 1.05]} rotation={[0.2, 0, 0]}>
              <Cyl r={0.17} h={0.26} color={TIN} low />
              <Cyl r={0.22} h={0.11} at={[0, 0.24, 0]} color={DARK} low />
            </group>
          </group>
        </group>
        {/* the burner */}
        <Cyl r={0.62} h={0.24} at={[0, 1.28, 0]} color={DARK} />
        <Cyl r={0.92} h={0.12} at={[0, 1.5, 0]} color={RED} />
        <Cyl r={0.84} h={0.16} at={[0, 1.6, 0]} color={TIN} />
        <Cyl r={0.3} h={0.34} at={[0, 1.72, 0]} color={DARK} />
        {/* the little wheel that turns the wick up: a collar bolted to the burner's rim, a rod out of it, the wheel on its end */}
        <group position={[0, 1.55, 0]} rotation={[0, 0.62, 0]}>
          <Cyl r={0.15} h={0.12} at={[0, 0, 0.94]} rot={[Math.PI / 2, 0, 0]} color={TIN} center low />
          <Rope from={[0, 0, 0.94]} to={[0, 0, 1.3]} r={0.05} color={DARK} />
          <Cyl r={0.19} h={0.09} at={[0, 0, 1.32]} rot={[Math.PI / 2, 0, 0]} color={TIN} center />
        </group>
        {/* the two tubes up the sides, which carry air down from the cap */}
        {[-1, 1].map((s) => {
          const way: [number, number][] = [[1.06, 0.98], [1.49, 1.48], [1.73, 2.38], [1.68, 3.32], [1.39, 4.14], [0.86, 4.61]];
          return (
            <group key={s}>
              {way.slice(1).map(([x, y], i) => (
                <Rope key={i} from={[s * way[i][0], way[i][1], 0]} to={[s * x, y, 0]} r={0.135} color={RED} shadow />
              ))}
              {way.slice(1, -1).map(([x, y]) => (
                <Ball key={y} r={0.137} at={[s * x, y, 0]} color={RED} shadow={false} />
              ))}
            </group>
          );
        })}
        {/* wires that guard the glass */}
        <mesh geometry={WIRE} material={mat(TIN)} position={[0, GLOBE_Y + 1.1, 0]} />
        {[-1, 1].map((s) => (
          <Rope key={s} from={[s * 1.36, GLOBE_Y + 1.1, 0]} to={[s * 1.72, GLOBE_Y + 1.1, 0]} r={0.035} color={TIN} />
        ))}
        {/* the cap: a rim, a chimney with holes, a dome */}
        <Cyl r={0.98} h={0.16} at={[0, top - 0.03, 0]} color={RED} />
        <Cyl r={0.74} h={0.5} at={[0, top + 0.13, 0]} color={TIN} />
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return <Cyl key={i} r={0.085} h={0.04} at={[Math.sin(a) * 0.73, top + 0.4, Math.cos(a) * 0.73]} rot={[Math.PI / 2, 0, -a]} color={DARK} center low shadow={false} />;
        })}
        <Cyl r={0.98} h={0.13} at={[0, top + 0.6, 0]} color={RED} />
        <group position={[0, top + 0.72, 0]} scale={[1, 0.62, 1]}>
          <Dome r={0.86} color={RED} />
        </group>
        <Cyl r={0.16} h={0.16} at={[0, top + 1.22, 0]} color={TIN} low />
        {/* the wire handle */}
        <mesh geometry={HANDLE} material={mat(DARK)} position={[0, 4.16, 0]} castShadow />
        {[-1, 1].map((s) => (
          <Ball key={s} r={0.17} at={[s * 1.42, 4.12, 0]} color={DARK} />
        ))}
        {/* the tin the kerosene comes in, with its funnel */}
        <group position={[-2.3, 0.14, 1.4]} rotation={[0, 0.35, 0]}>
          <Box size={[0.95, 1.05, 0.62]} color="#4f8fc4" rounded={0.06} />
          <Box size={[0.97, 0.36, 0.64]} at={[0, 0.3, 0]} color="#f6f1e4" shadow={false} />
          <mesh geometry={TIN_MARK} material={mat('#e2a21f')} position={[0, 0.33, 0.332]} />
          <mesh geometry={TIN_HANDLE} material={mat(DARK)} castShadow />
          <Cyl r={0.11} h={0.14} at={[0.34, 1.03, 0]} color={RED} low />
        </group>
        {/* a box of matches, one of them used, clear of the lamp post in front */}
        <group position={[2.55, 0.14, -0.05]} rotation={[0, -0.35, 0]}>
          <Box size={[1.15, 0.36, 0.74]} color="#e9b83a" />
          <Box size={[1.17, 0.2, 0.76]} at={[0, 0.07, 0]} color="#7a3b24" shadow={false} />
          <Box size={[0.62, 0.02, 0.4]} at={[0, 0.36, 0]} color={RED} shadow={false} />
          {/* the tray, pulled half out: a floor, two sides and an end, with the matches lying in it */}
          <Box size={[0.46, 0.13, 0.62]} at={[-0.79, 0.02, 0]} color="#cfc4ad" shadow={false} />
          {[-1, 1].map((side) => (
            <Box key={side} size={[0.46, 0.28, 0.04]} at={[-0.79, 0.02, side * 0.31]} color="#f6f1e4" />
          ))}
          <Box size={[0.04, 0.28, 0.66]} at={[-1.01, 0.02, 0]} color="#f6f1e4" />
          {/* the dark inside of the sleeve */}
          <Box size={[0.02, 0.27, 0.58]} at={[-0.58, 0.03, 0]} color="#4a2a1c" shadow={false} />
          {/* one row, below the tray's edge; the rest of each match runs on into the sleeve */}
          {[-0.21, -0.07, 0.07, 0.21].map((z) => (
            <Match key={z} at={[-0.92, 0.2, z]} head={RED} />
          ))}
          <Match at={[0.27, 0.065, 0.985]} turn={Math.PI - 0.22} head="#2c2a28" />
        </group>
      </Static>
      <group ref={flame} position={[0, 2.02, 0]}>
        {LAYERS.map(([w, h, paint, glow], i) => (
          // each layer a little nearer the camera, so the inner ones show
          <mesh key={paint} geometry={FLAME} material={mat(paint, glow)} position={[0, i * 0.02, i * 0.3]} scale={[w, h, w]} />
        ))}
      </group>
      <mesh geometry={GLOBE} material={GLASS} position={[0, GLOBE_Y, 0]} />
      {SHINE.map((g, i) => (
        <mesh key={i} geometry={g} material={SHINE_PAINT} position={[0, GLOBE_Y, 0]} renderOrder={1} />
      ))}
    </group>
  );
}
