import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, Object3D, TorusGeometry, type Group, type InstancedMesh, type Mesh } from 'three';
import { Box, Cyl, GEO, mat } from '../kit';
import { Many } from '../movers';
import { useMotion } from '../motion';
import { Static } from '../Static';

/** The way to the camera, as a turn about the vertical. */
const FACING = Math.PI / 4;
const dummy = new Object3D();

const CHINA = '#fdfaf2';
const CHAI = '#c07a3e';
const MILKY = '#d99b5e';
/** The cup: the bottom of its bowl, its rim and its width there; the tea stands level with the rim's middle. */
const FOOT = 0.62;
const RIM = 2.75;
const R = 1.62;
const TEA = 2.78;

const DISC = new CylinderGeometry(1, 1, 1, 40);
const BOWL = new CylinderGeometry(R, 1.0, 1, 28);
/** The coloured band sits on the sloping side, so it slopes with it. */
const BAND = new CylinderGeometry(1.555, 1.335, 1, 28, 1, true);
const LIP = new TorusGeometry(R - 0.06, 0.085, 8, 32).rotateX(Math.PI / 2);
const HANDLE = new TorusGeometry(0.6, 0.15, 8, 18, Math.PI * 1.25).rotateZ(-Math.PI * 0.62);
/** The swirl of milk the spoon draws behind it. */
const SWIRL = new TorusGeometry(0.72, 0.06, 4, 18, 1.9).rotateX(-Math.PI / 2);
const RIPPLE = new TorusGeometry(1, 0.05, 6, 24).rotateX(Math.PI / 2);

/** The lumps on the saucer: [across, up, deep, turn]. */
const LUMPS: [number, number, number, number][] = [
  [-1.25, 0.4, 1.75, 0.3],
  [-0.62, 0.4, 2.12, -0.4],
];
const LUMP = 0.36;
/** The next lump lies on those two and hops into the tea. */
const HOP = { from: [-0.94, 0.94, 1.93], to: [-0.35, TEA, 0.55], starts: 0.3, length: 0.16 };
const EVERY = 0.16;
const DROPS = 9;
const PUFFS = 7;

/** Sugar: a giant cup of chai. One lump after another hops in with a splash, and the spoon goes round faster when the district is busy. */
export function ChaiCup({ color }: { color: string }) {
  const motion = useMotion();
  const spoon = useRef<Group>(null);
  const lump = useRef<Mesh>(null);
  const ripple = useRef<Mesh>(null);
  const drops = useRef<InstancedMesh>(null);
  const steam = useRef<InstancedMesh>(null);
  useFrame(() => {
    const t = motion.t;
    if (spoon.current) spoon.current.rotation.y = -t * 0.8;
    const p = (t * EVERY) % 1;
    const hop = Math.min(1, Math.max(0, (p - HOP.starts) / HOP.length));
    /** 0 as the lump lands, 1 when the splash is over. */
    const after = (p - HOP.starts - HOP.length) / 0.16;
    const m = lump.current;
    if (m) {
      const [a, b] = [HOP.from, HOP.to];
      if (after > 0.5) {
        // the next one is there again once the ripples have gone
        m.position.set(a[0], a[1], a[2]);
        m.rotation.set(0, 0.3, 0);
        m.scale.setScalar(Math.max(0.0001, Math.min(1, (p - 0.86) / 0.08)) * LUMP);
      } else {
        m.position.set(a[0] + (b[0] - a[0]) * hop, a[1] + (b[1] - a[1]) * hop + Math.sin(Math.PI * hop) * 1.7 - Math.max(0, after) * 1.4, a[2] + (b[2] - a[2]) * hop);
        m.rotation.set(hop * 4, 0.3, hop * 2);
        m.scale.setScalar(LUMP);
      }
    }
    if (ripple.current) {
      const q = after * 0.7;
      ripple.current.scale.setScalar(q > 0 && q < 1 ? 0.12 + q * 0.62 : 0.0001);
    }
    const d = drops.current;
    if (d) {
      const q = after > 0 && after < 1 ? after : 0;
      for (let i = 0; i < DROPS; i++) {
        const a = i * 2.4;
        const out = 0.15 + q * (0.35 + (i % 3) * 0.12);
        dummy.position.set(HOP.to[0] + Math.cos(a) * out, TEA + q * (2.6 + (i % 4) * 0.5) - q * q * 3.4, HOP.to[2] + Math.sin(a) * out);
        dummy.scale.setScalar(q > 0 && dummy.position.y > TEA ? 0.1 : 0.0001);
        dummy.updateMatrix();
        d.setMatrixAt(i, dummy.matrix);
      }
      d.instanceMatrix.needsUpdate = true;
    }
    const s = steam.current;
    if (s) {
      const amount = 0.5 + motion.intensity * 0.6;
      for (let i = 0; i < PUFFS; i++) {
        const q = (t * 0.12 + i / PUFFS) % 1;
        dummy.position.set(Math.sin(i * 2.4) * 0.6 + Math.sin(q * 5 + i) * 0.18, TEA + 0.25 + q * 2.2 * amount, Math.cos(i * 2.4) * 0.5 - q * 0.4);
        dummy.scale.setScalar(Math.max(0.0001, (0.13 + q * 0.26) * amount * Math.sin(Math.PI * Math.min(1, 0.08 + q * 0.92))));
        dummy.updateMatrix();
        s.setMatrixAt(i, dummy.matrix);
      }
      s.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <group rotation={[0, FACING, 0]} scale={0.95}>
      <Static>
        {/* the saucer */}
        <Cyl r={1.35} h={0.2} color={CHINA} />
        <mesh geometry={DISC} material={mat(color)} position={[0, 0.25, 0]} scale={[2.6, 0.1, 2.6]} castShadow receiveShadow />
        <mesh geometry={DISC} material={mat(CHINA)} position={[0, 0.32, 0]} scale={[2.56, 0.08, 2.56]} receiveShadow />
        <mesh geometry={DISC} material={mat('#f1ead9')} position={[0, 0.36, 0]} scale={[2.15, 0.03, 2.15]} receiveShadow />
        {/* the cup */}
        <Cyl r={0.85} h={0.3} at={[0, 0.35, 0]} color={CHINA} />
        <mesh geometry={BOWL} material={mat(CHINA)} position={[0, (FOOT + RIM) / 2, 0]} scale={[1, RIM - FOOT, 1]} castShadow receiveShadow />
        <mesh geometry={BAND} material={mat(color)} position={[0, FOOT + 1.42, 0]} scale={[1, 0.72, 1]} />
        <mesh geometry={LIP} material={mat(CHINA)} position={[0, RIM, 0]} castShadow />
        <Cyl r={R - 0.12} h={0.03} at={[0, RIM - 0.002, 0]} color={CHAI} shadow={false} />
        <mesh geometry={HANDLE} material={mat(CHINA)} position={[1.62, 1.85, 0]} castShadow />
        {LUMPS.map(([x, y, z, turn], i) => (
          <Box key={i} size={[LUMP, LUMP, LUMP]} at={[x, y - 0.03, z]} rot={[0, turn, 0]} color="#ffffff" />
        ))}
      </Static>
      <group ref={spoon} position={[0, RIM + 0.03, 0]}>
        <Static moving>
          <group position={[0.55, 0, 0]} rotation={[0, 0, -0.52]}>
            <Cyl r={0.075} h={2.1} color="#c3ccd1" low />
            <Box size={[0.3, 0.4, 0.1]} at={[0, 1.95, 0]} color="#d8dfe3" rounded={0.05} />
          </group>
          <mesh geometry={SWIRL} material={mat(MILKY)} scale={[1, 0.2, 1]} rotation={[0, 0.25, 0]} />
          <mesh geometry={SWIRL} material={mat(MILKY)} scale={[0.6, 0.2, 0.6]} rotation={[0, 2.6, 0]} />
        </Static>
      </group>
      <mesh ref={lump} geometry={GEO.box} material={mat('#ffffff')} castShadow />
      <mesh ref={ripple} geometry={RIPPLE} material={mat(MILKY)} position={[HOP.to[0], TEA + 0.02, HOP.to[2]]} />
      <Many ref={drops} args={[GEO.blob, mat(CHAI), DROPS]} frustumCulled={false} />
      <Many ref={steam} args={[GEO.blob, mat('#ffffff'), PUFFS]} frustumCulled={false} />
    </group>
  );
}
