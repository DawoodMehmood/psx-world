import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshStandardMaterial, SphereGeometry, type Mesh } from 'three';
import { useMotion } from '../motion';

const PUFF = new SphereGeometry(1, 24, 16);

/** White vapour: a ball seen through more and more towards its outline, so that it has no edge. */
function vapour() {
  const m = new MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 1, transparent: true, depthWrite: false });
  // the city's camera has no perspective, so how far a point faces it is simply the z of its normal
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= pow(abs(normalize(vNormal).z), 2.0);\n#include <opaque_fragment>');
  };
  return m;
}

/** Soft steam rising from a round pan of radius `r` whose surface is at `y`. The puffs swell and fade as they climb; more of it when the district is busy. */
export function SoftSteam({ r, y, puffs = 10, rise = 2.2 }: { r: number; y: number; puffs?: number; rise?: number }) {
  const motion = useMotion();
  const meshes = useRef<(Mesh | null)[]>([]);
  const vapours = useMemo(() => Array.from({ length: puffs }, vapour), [puffs]);
  useFrame(() => {
    const amount = 0.55 + motion.intensity * 0.5;
    meshes.current.forEach((m, i) => {
      if (!m) return;
      const q = (motion.t * 0.1 + i * 0.618) % 1;
      const a = i * 2.4;
      const out = r * Math.sqrt((i + 0.5) / puffs);
      m.position.set(Math.cos(a) * out + Math.sin(q * 4 + i) * 0.12 + q * 0.3, y + 0.1 + q * rise * amount, Math.sin(a) * out - q * 0.3);
      const size = 0.24 + q * 0.42;
      m.scale.set(size, size * 1.15, size);
      // it comes in gently, and is gone before it stops
      vapours[i].opacity = 0.8 * amount * Math.min(1, q * 5) * (1 - q) ** 1.2;
    });
  });
  return (
    <>
      {vapours.map((material, i) => (
        <mesh key={i} ref={(m) => { meshes.current[i] = m; }} geometry={PUFF} material={material} renderOrder={2} raycast={() => null} />
      ))}
    </>
  );
}
