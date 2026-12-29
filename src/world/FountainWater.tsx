import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Object3D, type InstancedMesh } from 'three';
import { GEO, mat } from './kit';
import { useMotion } from './motion';
import { Many } from './movers';

interface Props {
  /** Height the water comes out at, and of the pool it falls into. */
  from: number;
  to: number;
  /** How far out it lands. */
  reach: number;
  /** How many streams, evenly round the middle. */
  streams: number;
  /** Thickness of a stream. */
  size: number;
  /** How high it rises above a straight line to the pool: when quiet, and how much Activity adds. */
  rise: [number, number];
}

const DROPS = 10;
const dummy = new Object3D();
// turned toward its side first, then tilted along the curve
dummy.rotation.order = 'YXZ';

/** Water thrown up from the middle of a fountain, curving outward and falling into the pool: streams of long drops, all in one draw call. */
export function FountainWater({ from, to, reach, streams, size, rise }: Props) {
  const motion = useMotion();
  const drops = useRef<InstancedMesh>(null);
  useFrame(() => {
    const m = drops.current;
    if (!m) return;
    const up = 4 * (rise[0] + rise[1] * motion.intensity);
    for (let s = 0; s < streams; s++) {
      const a = (s / streams) * Math.PI * 2 + 0.2;
      for (let i = 0; i < DROPS; i++) {
        const p = (motion.t * 0.55 + i / DROPS + s * 0.37) % 1;
        const r = reach * (0.05 + 0.95 * p);
        const slope = to - from + up * (1 - 2 * p);
        dummy.position.set(Math.cos(a) * r, from + (to - from) * p + up * p * (1 - p), Math.sin(a) * r);
        dummy.rotation.set(0, -a, Math.atan2(slope, reach));
        // as long as the way to the next drop, so a stream holds together; thinner where it starts
        const thick = size * (0.65 + 0.5 * p);
        dummy.scale.set(Math.max(thick, (Math.hypot(slope, reach) / DROPS) * 0.55), thick, thick);
        dummy.updateMatrix();
        m.setMatrixAt(s * DROPS + i, dummy.matrix);
      }
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <Many ref={drops} args={[GEO.blob, mat('#d6f1ff', 0.25), streams * DROPS]} frustumCulled={false} />;
}
