import { Plinth } from './Plinth';
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, LatheGeometry, MeshStandardMaterial, Object3D, TorusGeometry, Vector2, type Group, type InstancedMesh } from 'three';
import { Ball, Blob, Box, Cone, Cyl, GEO, mat, Rope, type Vec3 } from '../kit';
import { Many } from '../movers';
import { wobble } from '../calm';
import { useMotion } from '../motion';
import { Static } from '../Static';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;
const dummy = new Object3D();
const TINY = 0.0001;

const WOOD = '#a8713f';
const WOOD_DARK = '#7e4f28';
const IRON = new MeshStandardMaterial({ color: '#40444a', flatShading: true, roughness: 0.6, side: 2 });

const GUR_PAN = new CylinderGeometry(1.95, 1.6, 0.42, 32, 1, true);
const GUR_RIM = new TorusGeometry(1.95, 0.075, 8, 36).rotateX(Math.PI / 2);
const GUR_Y = 1.3;
const GUR = '#d08a2c';
const GUR_DARK = '#b87322';
const GUR_BUBBLES = 24;
const GUR_STEAM = 8;
const SKIN = '#a8714a';
const SHIRT = '#f6f1e4';
/** Where the man stands, and the height of his hips, which his body turns on. */
const MAN: Vec3 = [0.15, 0.5, -2.85];
const HIPS = 0.95;
const FLAMES = 7;
const SPARKS = 9;
/** A tongue of flame, one unit tall from its foot: round low down, drawn to a point. */
const FLAME = new LatheGeometry(
  [[0, 0], [0.7, 0.06], [1, 0.24], [0.82, 0.46], [0.42, 0.74], [0, 1]].map(([x, y]) => new Vector2(x, y)),
  8,
);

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
        const tall = (0.88 - Math.abs(across) * 0.55 + lick) * (layer ? 0.58 : 1) * (0.72 + motion.intensity * 0.4);
        dummy.position.set(across * 1.3, 0.3, 2.05 + (i % 2) * 0.12 + layer * 0.13);
        dummy.rotation.set(0.12, i, wobble(Math.sin(t * 4 + i * 1.7)) * 0.16);
        dummy.scale.set(layer ? 0.13 : 0.21, tall, layer ? 0.1 : 0.17);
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
        const r = 1.7 * Math.sqrt((i + 0.5) / GUR_BUBBLES);
        dummy.position.set(Math.cos(a) * r, GUR_Y, Math.sin(a) * r);
        dummy.rotation.set(0, 0, 0);
        const size = Math.max(TINY, 0.17 * Math.sin(Math.PI * q) * (0.6 + motion.intensity * 0.5));
        dummy.scale.set(size, size * 0.6, size);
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
        dummy.position.set(Math.sin(i * 2.4) * 1.2 + q * 0.3, GUR_Y + 0.2 + q * 1.9 * amount, Math.cos(i * 2.4) * 0.9 - q * 0.3);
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
      <Static>
        <Plinth edge="#b9a47e" top="#cdb892" />
      </Static>
    <group position={[0, 0.28 - 0.14 * 0.75, 0]} rotation={[0, FACING, 0]} scale={0.75}>
      <Static>
        {/* the clay furnace, burning crushed cane */}
        <Cyl r={1.72} h={0.92} at={[0, 0.14, 0]} color="#b98255" />
        <Cyl r={1.78} h={0.12} at={[0, 0.96, 0]} color="#a8714a" />
        {[-0.92, 0.92].map((x) => (
          <Box key={x} size={[0.24, 0.86, 0.7]} at={[x, 0.14, 1.75]} color="#8f5c3a" />
        ))}
        <Box size={[2.08, 0.16, 0.5]} at={[0, 0.96, 1.65]} color="#8f5c3a" />
        <Box size={[1.62, 0.82, 0.3]} at={[0, 0.14, 1.62]} color="#3a1a10" shadow={false} />
        <Box size={[1.6, 0.12, 0.85]} at={[0, 0.14, 1.95]} color="#5b4a42" />
        {Array.from({ length: 11 }, (_, i) => (
          <Blob key={i} size={[0.13, 0.09, 0.12]} at={[-0.66 + i * 0.132, 0.29, 1.95 + (i % 3) * 0.13]} color={i % 2 ? '#ff5a1c' : '#ffb02e'} glow={0.9} shadow={false} />
        ))}
        {[-0.45, 0.02, 0.48].map((x, i) => (
          <Rope key={x} from={[x, 0.4, 1.85]} to={[x + (i - 1) * 0.22, 0.24, 2.72]} r={0.09} color={i % 2 ? WOOD : WOOD_DARK} shadow />
        ))}
        <mesh geometry={GUR_PAN} material={IRON} position={[0, 1.24, 0]} castShadow receiveShadow />
        <mesh geometry={GUR_RIM} material={IRON} position={[0, 1.45, 0]} castShadow />
        <Cyl r={1.84} h={0.04} at={[0, GUR_Y - 0.04, 0]} color={GUR} glow={0.08} shadow={false} />
        {/* a heap of crushed cane, which feeds the fire */}
        <group position={[-2.2, 0.14, 1.0]} scale={0.8}>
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
        <group position={[2.36, 0.14, 0.5]} scale={0.78}>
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
            <Cyl r={0.18} h={HIPS} at={[0, 0.06, 0]} color={SHIRT} low />
            <Box size={[0.24, 0.12, 0.42]} at={[0, 0, 0.08]} color="#7e4f28" />
          </group>
        ))}
      </Static>
      <group position={[MAN[0], MAN[1] + HIPS, MAN[2]]}>
        <group ref={body}>
          <Static moving>
            <Cyl r={0.42} h={0.5} at={[0, -0.32, 0]} color={SHIRT} />
            <Cyl r={0.38} h={0.85} at={[0, 0.1, 0]} color={SHIRT} />
            <Box size={[0.56, 0.6, 0.12]} at={[0, 0.28, 0.32]} color={color} rounded={0.05} />
            {/* the head, a big moustache and a turban */}
            <Ball r={0.33} at={[0, 1.28, 0.03]} color={SKIN} />
            <Ball r={0.07} at={[0, 1.25, 0.36]} color={SKIN} shadow={false} />
            {[-1, 1].map((x) => (
              <group key={x}>
                <Box size={[0.2, 0.08, 0.08]} at={[x * 0.1, 1.12, 0.33]} rot={[0, 0, x * 0.35]} color="#3a2c28" shadow={false} />
                <Ball r={0.04} at={[x * 0.12, 1.35, 0.32]} color="#26262c" shadow={false} />
                {/* arms down to the paddle */}
                <Rope from={[x * 0.38, 0.8, 0.05]} to={[x * 0.42, 0.5, 0.5]} r={0.12} color={SHIRT} shadow />
                <Rope from={[x * 0.42, 0.5, 0.5]} to={[x * 0.05, x > 0 ? 0.55 : 0.73, x > 0 ? 1.0 : 0.72]} r={0.09} color={SKIN} shadow />
                <Ball r={0.13} at={[x * 0.04, x > 0 ? 0.55 : 0.73, x > 0 ? 1.0 : 0.72]} color={SKIN} />
              </group>
            ))}
            <Cyl r={0.37} h={0.15} at={[0, 1.42, 0]} rot={[0.1, 0, 0.12]} color="#e8a02a" />
            <Cyl r={0.34} h={0.14} at={[0, 1.54, 0]} rot={[0.05, 0, -0.14]} color="#f2b844" />
            <Blob size={[0.24, 0.15, 0.24]} at={[0, 1.7, 0]} color="#e8a02a" />
            {/* the paddle, its blade in the gur */}
            <Rope from={[0, 0.84, 0.6]} to={[0, -0.02, 2.02]} r={0.06} color={WOOD} shadow />
            <group position={[0, 0.02, 2.02]} rotation={[-0.6, 0, 0]}>
              <Box size={[0.5, 0.42, 0.08]} at={[0, -0.24, 0]} color={WOOD_DARK} />
            </group>
          </Static>
        </group>
      </group>
      <Many ref={flames} args={[FLAME, mat('#ff6a1f', 0.85), FLAMES]} frustumCulled={false} />
      <Many ref={hearts} args={[FLAME, mat('#ffd23f', 0.95), FLAMES]} frustumCulled={false} />
      <Many ref={sparks} args={[GEO.blob, mat('#ffc23a', 1), SPARKS]} frustumCulled={false} />
      <Many ref={bubbles} args={[GEO.blob, mat('#f0b558'), GUR_BUBBLES]} frustumCulled={false} />
      <Many ref={steam} args={[GEO.blob, mat('#ffffff'), GUR_STEAM]} frustumCulled={false} />
    </group>
    </>
  );
}
