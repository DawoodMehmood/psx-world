import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, ExtrudeGeometry, LatheGeometry, MeshBasicMaterial, MeshStandardMaterial, Shape, SphereGeometry, SplineCurve, TorusGeometry, TubeGeometry, Vector2, Vector3, type Group } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import { Ball, Bend, Box, Cyl, mat, Rope, type Vec3 } from '../kit';
import { wobble } from '../calm';
import { dropMark } from '../dropMark';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { GroundShadow } from './GroundShadow';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;

const RED = '#d23b2e';
const RED_DARK = '#a92c23';
const TIN = '#c3cace';
const DARK = '#3c454b';

const lathe = (points: [number, number][], sides = 80) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), sides);
/** The same points with a smooth curve drawn through them. */
const curve = (points: [number, number][], steps: number) => new SplineCurve(points.map(([x, y]) => new Vector2(x, y))).getPoints(steps).map((p): [number, number] => [Math.max(0, p.x), p.y]);
/** The tank that holds the kerosene: about as wide as the globe, rounded over at the shoulder. */
const TANK = lathe([[0, 0], [1.27, 0], [1.34, 0.12], ...curve([[1.34, 0.6], [1.31, 0.78], [1.19, 0.96], [0.95, 1.1], [0.68, 1.18]], 14), [0, 1.18]]);
/** The band round it, and the darker rim it stands on. */
const BAND = lathe([[1.355, 0.3], [1.355, 0.5]]);
const FOOT = lathe([[1.32, 0], [1.38, 0.02], [1.4, 0.06], [1.4, 0.14], [1.38, 0.18], [1.33, 0.2]]);
/** A round plate with eased edges: the rims of the burner and the cap. */
const plate = (r: number, h: number) => lathe([[0, 0], [r - 0.03, 0], [r, 0.03], [r, h - 0.03], [r - 0.03, h], [0, h]]);
const COLLAR = plate(0.92, 0.12);
const RIM = plate(0.98, 0.16);
const DOME = new SphereGeometry(0.86, 64, 18, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1);
const HUB = new SphereGeometry(0.17, 24, 16);
/** Which way the wick's wheel and the kerosene's cap point, as turns from the camera. */
const WICK = 0.62;
const FILLER = -0.67;
/** Where the matchbox lies, how far it is turned, and its size. */
const MATCHES = { at: [0.98, 0.14, 1.64] as Vec3, turn: 0.47, scale: 0.8 };
/** The wheel, its rod and collar, the cap, and the matchbox with its tray, as one shape turned to the camera, for their shadow: they are so close to what they stand on that they would lose part or all of it. */
const FITTINGS = mergeBufferGeometries([
  ...([[0.15, 0.12, 0.94], [0.05, 0.36, 1.12], [0.19, 0.09, 1.32]] as const).map(([r, long, out]) =>
    new CylinderGeometry(r, r, long, 32).rotateX(Math.PI / 2).translate(0, 1.55, out).rotateY(FACING + WICK),
  ),
  new CylinderGeometry(0.22, 0.17, 0.35, 32).translate(0, 0.175, 0).rotateX(0.2).translate(0, 1.09, 1.05).rotateY(FACING + FILLER),
  ...([[1.15, 0.36, 0.74, 0], [0.46, 0.28, 0.66, 0.79]] as const).map(([w, h, d, x]) =>
    new BoxGeometry(w, h, d).translate(x, h / 2, 0).scale(MATCHES.scale, MATCHES.scale, MATCHES.scale).rotateY(MATCHES.turn).translate(...MATCHES.at).rotateY(FACING),
  ),
])!;
/** The globe: narrow at both ends and round in the middle. */
const GLOBE_SHAPE = curve([[0.78, 0], [1.05, 0.3], [1.28, 0.8], [1.32, 1.2], [1.18, 1.7], [0.92, 2.1], [0.74, 2.35]], 30);
const GLOBE = lathe(GLOBE_SHAPE);
/** Light caught on the glass: a broad streak and a thin one down its left side, and a short one low on the right. Where it starts round the globe, how wide it is, and its lowest and highest point. */
const SHINE = ([[-0.98, 0.26, 0.3, 2.1], [-0.6, 0.08, 0.8, 2.1], [0.72, 0.16, 0.3, 1.2]] as const).map(
  ([from, wide, low, high]) => new LatheGeometry(GLOBE_SHAPE.filter(([, y]) => y >= low && y <= high).map(([x, y]) => new Vector2(x + 0.02, y)), 8, from, wide),
);
const GLOBE_Y = 1.75;
const GLASS = new MeshStandardMaterial({ color: '#cfeaf7', transparent: true, opacity: 0.34, depthWrite: false, roughness: 0.25 });
const SHINE_PAINT = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false, side: DoubleSide });
/** A tongue of flame, one unit tall from its foot: round low down, drawn to a point. */
const FLAME = lathe(curve([[0, 0], [0.62, 0.05], [1, 0.26], [0.84, 0.5], [0.4, 0.77], [0, 1]], 22), 36);
/** The flame's layers from the outside in: how wide, how tall, its color. */
const LAYERS: [number, number, string, number][] = [
  [0.5, 1.72, '#f0590a', 0.45],
  [0.36, 1.24, '#ff9d14', 0.6],
  [0.2, 0.74, '#ffe36a', 0.75],
];
/** The drop of kerosene on the tin's label. */
const TIN_MARK = dropMark(0.1, 0.3);
/** The label, a band of paper right round the tin and its rounded corners. */
const TIN_LABEL = (() => {
  const [x, z, r] = [0.482, 0.317, 0.066];
  const s = new Shape();
  s.absarc(x - r, z - r, r, 0, Math.PI / 2, false);
  s.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI, false);
  s.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5, false);
  s.absarc(x - r, -z + r, r, Math.PI * 1.5, Math.PI * 2, false);
  return new ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false, curveSegments: 6 }).rotateX(-Math.PI / 2);
})();
/** The tin's handle: one bent tube. */
const TIN_HANDLE = new TubeGeometry(
  new CatmullRomCurve3([[-0.36, 1.0], [-0.33, 1.17], [-0.22, 1.27], [-0.09, 1.285], [0.04, 1.27], [0.15, 1.17], [0.18, 1.0]].map(([x, y]) => new Vector3(x, y, 0))),
  32,
  0.05,
  16,
);
/** Half of the wire handle: a tall hoop standing over the cap. */
const HANDLE = new TorusGeometry(1.42, 0.065, 16, 64, Math.PI).scale(1, 1.18, 1);
const WIRE = new TorusGeometry(1.36, 0.035, 10, 96).rotateX(Math.PI / 2);

/** A match, the same in the box and out of it: its head at `at`, its stick running off along +x. */
function Match({ at, head, turn = 0 }: { at: Vec3; head: string; turn?: number }) {
  return (
    <group position={at} rotation={[0, turn, 0]}>
      <Rope from={[0, 0, 0]} to={[1, 0, 0]} r={0.04} color="#e3c48f" />
      <Ball r={0.065} color={head} shadow={false} />
    </group>
  );
}

/** How a match is burnt, from its head on: up to where along it, its color, and how thick it is left there. It is shorter than a fresh one. */
const CHAR: [number, string, number][] = [
  [0.12, '#2b2826', 0.026],
  [0.16, '#57504b', 0.028],
  [0.32, '#1f1b19', 0.031],
  [0.38, '#4a2d1b', 0.036],
  [0.44, '#96683c', 0.039],
  [0.74, '#e3c48f', 0.04],
];
/** The burnt half curls up and to one side as it goes. */
const curl = (x: number): Vec3 => {
  const c = Math.max(0, 1 - x / 0.42) ** 2;
  return [x, c * 0.08, c * 0.1];
};
const BURNT = CHAR.map(([to, , r], i) => {
  const from = i ? CHAR[i - 1][0] : 0;
  return new TubeGeometry(new CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((k) => new Vector3(...curl(from + (to - from) * k)))), 6, r, 10);
});

/** A used match, burnt halfway down: a shrunken black head on a thin charred curl, then a scorched patch, then clean wood. */
function BurntMatch({ at, turn }: { at: Vec3; turn: number }) {
  return (
    <group position={at} rotation={[0, turn, 0]}>
      {BURNT.map((geo, i) => (
        <mesh key={i} geometry={geo} material={mat(CHAR[i][1])} castShadow />
      ))}
      <Ball r={0.052} at={curl(0)} color="#1f1b19" shadow={false} />
      {/* the cut end of the stick */}
      <Cyl r={0.04} h={0.01} at={[0.74, 0, 0]} rot={[0, 0, Math.PI / 2]} color="#e3c48f" center shadow={false} />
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
    <>
      {/* its tank, so that its shadow meets it */}
      <GroundShadow geometry={TANK} at={[0, 0.28, 0]} scale={[0.84, 0.84, 0.84]} />
      <GroundShadow geometry={FITTINGS} at={[0, 0.28 - 0.14 * 0.84, 0]} scale={[0.84, 0.84, 0.84]} by={0.24} />
      <group position={[0, 0.28 - 0.14 * 0.84, 0]} rotation={[0, FACING, 0]} scale={0.84}>
        <Static>
          <group position={[0, 0.14, 0]}>
            <mesh geometry={TANK} material={mat(RED)} castShadow receiveShadow />
            <mesh geometry={FOOT} material={mat(RED_DARK)} receiveShadow />
            <mesh geometry={BAND} material={mat(color)} receiveShadow />
            {/* the cap the kerosene goes in by, on the slope of the shoulder, clear of the burner's rim */}
            <group rotation={[0, FILLER, 0]}>
              <group position={[0, 0.95, 1.05]} rotation={[0.2, 0, 0]}>
                <Cyl round r={0.17} h={0.26} color={TIN} shadow={false} />
                <Cyl round r={0.22} h={0.11} at={[0, 0.24, 0]} color={DARK} shadow={false} />
              </group>
            </group>
          </group>
          {/* the burner */}
          <Cyl round r={0.62} h={0.24} at={[0, 1.28, 0]} color={DARK} />
          <mesh geometry={COLLAR} material={mat(RED)} position={[0, 1.5, 0]} castShadow receiveShadow />
          <Cyl round r={0.84} h={0.16} at={[0, 1.6, 0]} color={TIN} />
          <Cyl round r={0.3} h={0.34} at={[0, 1.72, 0]} color={DARK} />
          {/* the little wheel that turns the wick up: a collar bolted to the burner's rim, a rod out of it, the wheel on its end */}
          <group position={[0, 1.55, 0]} rotation={[0, WICK, 0]}>
            <Cyl round r={0.15} h={0.12} at={[0, 0, 0.94]} rot={[Math.PI / 2, 0, 0]} color={TIN} center shadow={false} />
            <Rope from={[0, 0, 0.94]} to={[0, 0, 1.3]} r={0.05} color={DARK} />
            <Cyl round r={0.19} h={0.09} at={[0, 0, 1.32]} rot={[Math.PI / 2, 0, 0]} color={TIN} center shadow={false} />
          </group>
          {/* the two tubes up the sides, which carry air down from the cap */}
          {[-1, 1].map((s) => {
            const way: [number, number][] = [[1.06, 0.98], [1.49, 1.48], [1.73, 2.38], [1.68, 3.32], [1.39, 4.14], [0.86, 4.61]];
            return (
              <group key={s}>
                <Bend path={way.map(([x, y]) => [s * x, y, 0])} r={0.135} color={RED} sides={20} shadow />
              </group>
            );
          })}
          {/* wires that guard the glass */}
          <mesh geometry={WIRE} material={mat(TIN)} position={[0, GLOBE_Y + 1.1, 0]} />
          {[-1, 1].map((s) => (
            <Rope key={s} from={[s * 1.36, GLOBE_Y + 1.1, 0]} to={[s * 1.72, GLOBE_Y + 1.1, 0]} r={0.035} color={TIN} />
          ))}
          {/* the cap: a rim, a chimney with holes, a dome */}
          <mesh geometry={RIM} material={mat(RED)} position={[0, top - 0.03, 0]} castShadow receiveShadow />
          <Cyl round r={0.74} h={0.5} at={[0, top + 0.13, 0]} color={TIN} />
          {Array.from({ length: 10 }, (_, i) => {
            const a = (i / 10) * Math.PI * 2;
            return <Cyl key={i} r={0.085} h={0.04} at={[Math.sin(a) * 0.73, top + 0.4, Math.cos(a) * 0.73]} rot={[Math.PI / 2, 0, -a]} color={DARK} center shadow={false} />;
          })}
          <mesh geometry={RIM} material={mat(RED)} position={[0, top + 0.57, 0]} castShadow receiveShadow />
          <mesh geometry={DOME} material={mat(RED)} position={[0, top + 0.72, 0]} castShadow receiveShadow />
          <Cyl round r={0.16} h={0.16} at={[0, top + 1.22, 0]} color={TIN} />
          {/* the wire handle */}
          <mesh geometry={HANDLE} material={mat(DARK)} position={[0, 4.16, 0]} castShadow />
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={HUB} material={mat(DARK)} position={[s * 1.42, 4.12, 0]} castShadow />
          ))}
          {/* the tin the kerosene comes in, with its funnel */}
          <group position={[-1.86, 0.14, 1.14]} rotation={[0, 0.35, 0]}>
            <Box size={[0.95, 1.05, 0.62]} color="#4f8fc4" rounded={0.06} />
            <mesh geometry={TIN_LABEL} material={mat('#f6f1e4')} position={[0, 0.3, 0]} receiveShadow />
            <mesh geometry={TIN_MARK} material={mat('#e2a21f')} position={[0, 0.33, 0.325]} />
            <mesh geometry={TIN_HANDLE} material={mat(DARK)} castShadow />
            <Cyl round r={0.11} h={0.14} at={[0.34, 1.03, 0]} color={RED} />
          </group>
          {/* a box of matches, one of them used, on the paving in front of the wheel that turns the wick up */}
          <group position={MATCHES.at} rotation={[0, MATCHES.turn, 0]} scale={MATCHES.scale}>
            {/* open at the end away from the camera, which looks down into the tray */}
            <group rotation={[0, Math.PI, 0]}>
              {/* the sleeve, open at both ends: a top, a floor and two sides, each with its striking strip, and the dark inside */}
              {[0, 0.325].map((y) => (
                <Box key={y} size={[1.15, 0.035, 0.74]} at={[0, y, 0]} color="#e9b83a" />
              ))}
              {[-1, 1].map((side) => (
                <group key={side}>
                  <Box size={[1.15, 0.3, 0.035]} at={[0, 0.03, side * 0.3525]} color="#e9b83a" />
                  <Box size={[1.15, 0.2, 0.012]} at={[0, 0.07, side * 0.374]} color="#7a3b24" shadow={false} />
                </group>
              ))}
              <Box size={[1.1, 0.292, 0.672]} at={[-0.005, 0.034, 0]} color="#24150e" shadow={false} />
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
            </group>
            <BurntMatch at={[0.2, 0.045, 0.985]} turn={Math.PI - 0.22} />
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
    </>
  );
}
