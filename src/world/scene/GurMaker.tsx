import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, LatheGeometry, MeshStandardMaterial, Object3D, SphereGeometry, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { Bend, Blob, Box, Cone, Cyl, GEO, mat, type Vec3 } from '../kit';
import { Many } from '../movers';
import { wobble } from '../calm';
import { useMotion } from '../motion';
import { Static } from '../Static';
import { firewood, FLAME } from './CampFire';
import { GroundShadow } from './GroundShadow';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;
const dummy = new Object3D();
const TINY = 0.0001;

const WOOD = '#a8713f';
const WOOD_DARK = '#7e4f28';
const IRON = new MeshStandardMaterial({ color: '#40444a', flatShading: true, roughness: 0.6, side: DoubleSide });

const lathe = (list: [number, number][], around: number, from = 0, turn = Math.PI * 2) => new LatheGeometry(list.map(([r, y]) => new Vector2(r, y)), around, from, turn);
/** The clay furnace, a little wider at its foot and at its lip. */
const FURNACE = lathe([[1.8, 0], [1.76, 0.06], [1.71, 0.3], [1.71, 0.72], [1.8, 0.84], [1.8, 0.92], [1.74, 0.97], [0, 0.97]], 80);
/** The pan's rim, as wide as it can be without touching the man. */
const PAN_R = 2.25;
const GUR_PAN = lathe([[1.55, 0], [1.82, 0.08], [2.1, 0.24], [PAN_R, 0.42]], 88);
const GUR_RIM = new TorusGeometry(PAN_R, 0.075, 12, 96).rotateX(Math.PI / 2);
const GUR_Y = 1.3;
const GUR = '#d08a2c';
const GUR_DARK = '#b87322';
const GUR_BUBBLES = 32;
const GUR_STEAM = 8;
const SKIN = '#a8714a';
const SHIRT = '#f6f1e4';
/** Where the man stands, and the height of his hips, which his body turns on. */
const MAN: Vec3 = [0.15, 0.5, -2.85];
const HIPS = 0.95;
const FLAMES = 15;
const SPARKS = 9;
/** Half a bubble, sitting on the juice. */
const BUBBLE = new SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2);
/** The firewood in the furnace's mouth: how far across it lies, which way it points, and its wood, which runs along x. */
const LOGS = [
  { x: -0.42, turn: -0.2, wood: { from: 0, to: 1.2, r: 0.12, seed: 1, burnt: 0.45 } },
  { x: 0.02, turn: 0.05, wood: { from: 0, to: 1.26, r: 0.14, seed: 2.3, split: true, burnt: 0.45 } },
  { x: 0.44, turn: 0.22, wood: { from: 0, to: 1.18, r: 0.13, seed: 4.1, burnt: 0.45 } },
].map((log) => ({ ...log, parts: firewood(log.wood) }));

/** The man, each part turned about his middle: his long shirt, the waistcoat over it with a gap down the front, and a roll of his turban. */
const KURTA = lathe([[0, -0.34], [0.46, -0.34], [0.43, -0.05], [0.38, 0.2], [0.39, 0.6], [0.35, 0.8], [0.24, 0.93], [0.13, 0.98], [0, 0.98]], 32);
const WAISTCOAT = lathe([[0.4, 0.16], [0.425, 0.17], [0.415, 0.3], [0.425, 0.6], [0.385, 0.8], [0.28, 0.91]], 32, 0.2, Math.PI * 2 - 0.4);
const ORB = new SphereGeometry(1, 24, 16);
const roll = (r: number, tube: number) => new TorusGeometry(r, tube, 10, 28).rotateX(Math.PI / 2);
const TURBAN: { geo: TorusGeometry; y: number; tilt: Vec3; color: string }[] = [
  { geo: roll(0.27, 0.11), y: 1.5, tilt: [0.1, 0, 0.14], color: '#e8a02a' },
  { geo: roll(0.24, 0.11), y: 1.61, tilt: [0.04, 0, -0.16], color: '#f2b844' },
  { geo: roll(0.15, 0.11), y: 1.71, tilt: [0.02, 0, 0.12], color: '#e8a02a' },
];

/** A smooth ball, or an egg if `size` has three radii. */
function Orb({ size, at, color, rot, shadow = false }: { size: number | Vec3; at: Vec3; color: string; rot?: Vec3; shadow?: boolean }) {
  return <mesh geometry={ORB} material={mat(color)} position={at} rotation={rot} scale={size} castShadow={shadow} />;
}

/** A gur maker: a man in a turban stirs cane juice in a wide iron pan until it thickens to gur, which is cut into blocks and stacked beside it. The busier the sector, the faster he stirs and the higher the fire. */
export function GurMaker({ color }: { color: string }) {
  const motion = useMotion();
  const body = useRef<Group>(null);
  const flames = useRef<InstancedMesh>(null);
  const hearts = useRef<InstancedMesh>(null);
  const sparks = useRef<InstancedMesh>(null);
  const bubbles = useRef<InstancedMesh>(null);
  const steam = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    // he sweeps the paddle from side to side, leaning into it and back, so its end goes round
    if (body.current) body.current.rotation.set(0.05 + Math.cos(t * 1.1) * 0.035, Math.sin(t * 1.1) * 0.32, 0);
    [flames.current, hearts.current].forEach((f, layer) => {
      if (!f) return;
      for (let i = 0; i < FLAMES; i++) {
        const across = i / (FLAMES - 1) - 0.5;
        // tallest in the middle, each licking up and swaying in its own time
        const lick = wobble(Math.sin(t * (6 + (i % 3)) + i * 2.1)) * 0.16 + wobble(Math.sin(t * 11 + i * 1.3)) * 0.07;
        const tall = (0.74 - Math.abs(across) * 0.5 + (i % 2) * 0.14 + lick) * (layer ? 0.55 : 1) * (0.72 + motion.intensity * 0.4);
        dummy.position.set(across * 1.34, 0.27, 1.88 + (i % 3) * 0.12 + layer * 0.07);
        dummy.rotation.set(0.12 + wobble(Math.sin(t * 5 + i)) * 0.06, 0, wobble(Math.sin(t * 4 + i * 1.7)) * 0.16);
        const wide = (0.115 + ((i * 7) % 5) * 0.012) * (layer ? 0.6 : 1);
        dummy.scale.set(wide, tall, wide * 0.8);
        dummy.updateMatrix();
        f.setMatrixAt(i, dummy.matrix);
      }
      f.instanceMatrix.needsUpdate = true;
    });
    const sp = sparks.current;
    if (sp) {
      for (let i = 0; i < SPARKS; i++) {
        const q = (t * 0.55 + i * 0.618) % 1;
        dummy.position.set(Math.sin(i * 2.7) * 0.6 + Math.sin(q * 5 + i) * 0.12, 0.7 + q * 1.1, 2.3 + q * 0.35);
        dummy.rotation.set(i, q * 4, 0);
        dummy.scale.setScalar(Math.max(TINY, 0.045 * Math.sin(Math.PI * q)));
        dummy.updateMatrix();
        sp.setMatrixAt(i, dummy.matrix);
      }
      sp.instanceMatrix.needsUpdate = true;
    }
    const b = bubbles.current;
    if (b) {
      for (let i = 0; i < GUR_BUBBLES; i++) {
        const q = (t * 0.4 + i * 0.618) % 1;
        const a = i * 2.4;
        const r = (PAN_R - 0.3) * Math.sqrt((i + 0.5) / GUR_BUBBLES);
        dummy.position.set(Math.cos(a) * r, GUR_Y, Math.sin(a) * r);
        dummy.rotation.set(0, 0, 0);
        // it swells slowly, then bursts: out flat, and gone
        const burst = Math.max(0, (q - 0.86) / 0.14);
        const full = (0.12 + ((i * 5) % 4) * 0.025) * (0.6 + motion.intensity * 0.5) * Math.sqrt(Math.min(1, q / 0.86));
        const size = Math.max(TINY, burst < 1 ? full * (1 + burst * 0.35) : 0);
        dummy.scale.set(size, Math.max(TINY, size * 0.62 * (1 - burst)), size);
        dummy.updateMatrix();
        b.setMatrixAt(i, dummy.matrix);
      }
      b.instanceMatrix.needsUpdate = true;
    }
    const m = steam.current;
    if (m) {
      const amount = 0.5 + motion.intensity * 0.6;
      for (let i = 0; i < GUR_STEAM; i++) {
        const q = (t * 0.12 + i / GUR_STEAM) % 1;
        dummy.position.set(Math.sin(i * 2.4) * 1.4 + q * 0.3, GUR_Y + 0.2 + q * 1.9 * amount, Math.cos(i * 2.4) * 1.05 - q * 0.3);
        dummy.rotation.set(i, q * 2, 0);
        dummy.scale.setScalar(Math.max(TINY, (0.11 + q * 0.22) * amount * Math.sin(Math.PI * Math.min(1, 0.08 + q * 0.92))));
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      {/* the furnace, so that its shadow meets it */}
      <GroundShadow geometry={GEO.cylRound} at={[0, 0.62, 0]} scale={[1.29, 0.68, 1.29]} />
      <group position={[0, 0.28 - 0.14 * 0.75, 0]} rotation={[0, FACING, 0]} scale={0.75}>
        <Static>
          {/* the clay furnace, burning crushed cane */}
          <mesh geometry={FURNACE} material={mat('#b98255')} position={[0, 0.14, 0]} castShadow receiveShadow />
          {[-0.92, 0.92].map((x) => (
            <Box key={x} size={[0.24, 0.86, 0.7]} at={[x, 0.14, 1.75]} color="#8f5c3a" rounded={0.05} />
          ))}
          <Box size={[2.12, 0.18, 0.58]} at={[0, 0.94, 1.83]} color="#8f5c3a" rounded={0.06} />
          <Box size={[1.62, 0.82, 0.3]} at={[0, 0.14, 1.62]} color="#3a1a10" shadow={false} />
          <Box size={[1.6, 0.12, 0.85]} at={[0, 0.14, 1.95]} color="#5b4a42" />
          {Array.from({ length: 11 }, (_, i) => (
            <Blob key={i} size={[0.13, 0.09, 0.12]} at={[-0.66 + i * 0.132, 0.29, 1.95 + (i % 3) * 0.13]} color={i % 2 ? '#ff5a1c' : '#ffb02e'} glow={0.9} shadow={false} />
          ))}
          {LOGS.map(({ x, turn, parts }) => (
            <group key={x} position={[x, 0.52, 1.72]} rotation={[0, turn - Math.PI / 2, 0]}>
              <group rotation={[0, 0, -0.21]}>
                {parts.map(({ color: bark, geo }) => (
                  <mesh key={bark} geometry={geo} material={mat(bark)} castShadow receiveShadow />
                ))}
              </group>
            </group>
          ))}
          <mesh geometry={GUR_PAN} material={IRON} position={[0, 1.03, 0]} castShadow receiveShadow />
          <mesh geometry={GUR_RIM} material={IRON} position={[0, 1.45, 0]} castShadow />
          <Cyl round r={2.13} h={0.04} at={[0, GUR_Y - 0.04, 0]} color={GUR} glow={0.08} shadow={false} />
          {/* a heap of crushed cane, which feeds the fire */}
          <group position={[-2.0, 0.14, 1.5]} scale={0.8}>
            <Cone r={0.62} h={0.55} color="#dcc38c" />
            {Array.from({ length: 34 }, (_, i) => {
              const out = 0.06 + 0.64 * Math.sqrt((i + 0.5) / 34);
              return (
                <group key={i} rotation={[0, i * 2.4, 0]}>
                  <Box size={[0.42, 0.04, 0.1]} at={[out, Math.max(0.03, 0.58 - out * 0.8), 0]} rot={[0, ((i * 7) % 5) * 0.4 - 0.8, out > 0.62 ? -0.1 : -0.55]} color={['#f0dfb0', '#c9ae72', '#e2cc94', '#b7c274'][i % 4]} shadow={i % 3 === 0} />
                </group>
              );
            })}
          </group>
          {/* blocks of gur on a low table of their own, clear of the stove */}
          <group position={[1.96, 0.14, 1.34]} scale={0.78}>
            <Box size={[1.45, 0.1, 1.15]} at={[0, 0.36, 0]} color={WOOD} />
            {[-0.6, 0.6].flatMap((x) => [-0.45, 0.45].map((z) => <Box key={`${x}${z}`} size={[0.13, 0.36, 0.13]} at={[x, 0, z]} color={WOOD_DARK} />))}
            <Box size={[1.3, 0.03, 1.19]} at={[0, 0.46, 0]} color={color} shadow={false} />
            <Box size={[1.16, 0.035, 1.21]} at={[0, 0.46, 0]} color="#fdfaf2" shadow={false} />
            {[0, 1, 2].flatMap((y) =>
              Array.from({ length: 3 - y }, (_, i) =>
                Array.from({ length: y < 2 ? 2 : 1 }, (_, k) => (
                  <Box key={`${y}${i}${k}`} size={[0.35, 0.29, 0.35]} at={[(i - (2 - y) / 2) * 0.39, 0.495 + y * 0.29, (y < 2 ? k - 0.5 : 0) * 0.4]} rot={[0, ((i * 3 + k + y) % 3) * 0.08 - 0.08, 0]} color={(i + k + y) % 2 ? GUR : GUR_DARK} rounded={0.05} />
                )),
              ),
            )}
          </group>
          {/* the step he stands on, and his legs */}
          <Box size={[1, MAN[1] - 0.14, 0.6]} at={[MAN[0], 0.14, MAN[2] + 0.11]} color="#b98255" />
          {[-0.2, 0.2].map((x) => (
            <group key={x} position={[MAN[0] + x, MAN[1], MAN[2]]}>
              <Cyl r={0.18} h={HIPS} at={[0, 0.06, 0]} color={SHIRT} />
              <Box size={[0.24, 0.13, 0.42]} at={[0, 0, 0.08]} color="#7e4f28" rounded={0.05} />
            </group>
          ))}
        </Static>
        <group position={[MAN[0], MAN[1] + HIPS, MAN[2]]}>
          <group ref={body}>
            <Static moving>
              <mesh geometry={KURTA} material={mat(SHIRT)} castShadow receiveShadow />
              <mesh geometry={WAISTCOAT} material={mat(color)} castShadow receiveShadow />
              {/* the head, a big moustache and a turban */}
              <Orb size={0.33} at={[0, 1.28, 0.03]} color={SKIN} shadow />
              <Orb size={0.07} at={[0, 1.25, 0.36]} color={SKIN} />
              {[-1, 1].map((x) => (
                <group key={x}>
                  <Orb size={[0.13, 0.05, 0.05]} at={[x * 0.1, 1.14, 0.33]} rot={[0, 0, x * 0.35]} color="#3a2c28" />
                  <Orb size={0.04} at={[x * 0.12, 1.34, 0.33]} color="#26262c" />
                  <Orb size={[0.04, 0.08, 0.06]} at={[x * 0.33, 1.26, 0.03]} color={SKIN} />
                  {/* arms down to the paddle: a rolled sleeve, then a bare arm */}
                  <Bend path={[[x * 0.27, 0.8, 0.02], [x * 0.4, 0.7, 0.14], [x * 0.43, 0.52, 0.44]]} r={0.125} color={SHIRT} sides={16} shadow />
                  <Bend path={[[x * 0.43, 0.56, 0.38], [x * 0.41, 0.49, 0.54], [x * 0.05, x > 0 ? 0.55 : 0.73, x > 0 ? 1.0 : 0.72]]} r={0.09} color={SKIN} sides={14} shadow />
                  <Orb size={0.125} at={[x * 0.04, x > 0 ? 0.55 : 0.73, x > 0 ? 1.0 : 0.72]} color={SKIN} shadow />
                </group>
              ))}
              {TURBAN.map(({ geo, y, tilt, color: cloth }) => (
                <mesh key={y} geometry={geo} material={mat(cloth)} position={[0, y, 0]} rotation={tilt} castShadow receiveShadow />
              ))}
              <Orb size={[0.2, 0.12, 0.2]} at={[0, 1.76, 0]} color="#f2b844" />
              {/* the paddle, its blade in the gur */}
              <Bend path={[[0, 0.84, 0.6], [0, 0.41, 1.31], [0, -0.02, 2.02]]} r={0.06} color={WOOD} sides={14} shadow />
              <group position={[0, 0.02, 2.02]} rotation={[-0.6, 0, 0]}>
                <Box size={[0.5, 0.42, 0.08]} at={[0, -0.24, 0]} color={WOOD_DARK} rounded={0.035} />
              </group>
            </Static>
          </group>
        </group>
        <Many ref={flames} args={[FLAME, mat('#f8560f', 0.6), FLAMES]} frustumCulled={false} />
        <Many ref={hearts} args={[FLAME, mat('#ffd23f', 0.8), FLAMES]} frustumCulled={false} />
        <Many ref={sparks} args={[GEO.blob, mat('#ffc23a', 1), SPARKS]} frustumCulled={false} />
        <Many ref={bubbles} args={[BUBBLE, mat('#e9ab4c', 0.08), GUR_BUBBLES]} frustumCulled={false} />
        <Many ref={steam} args={[GEO.blob, mat('#ffffff'), GUR_STEAM]} frustumCulled={false} />
      </group>
    </>
  );
}
