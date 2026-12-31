import { FrontSide, MeshStandardMaterial, Vector3, type BufferGeometry } from 'three';
import type { Vec3 } from '../kit';
import { SUN_OFFSET } from './shadowFit';

const UNSEEN = new MeshStandardMaterial({ colorWrite: false, depthWrite: false, shadowSide: FrontSide });
const TO_SUN = new Vector3(...SUN_OFFSET).normalize();

/**
 * The shadow of something large that stands on the ground: the same shape again, unseen, moved towards the sun.
 * It falls in the same place, but the shadow bias, which ignores the last quarter of a unit above the
 * ground, no longer eats into it where the thing touches: that showed as a light gap or a dent.
 * Use it where nothing around it is turned or scaled. Moved further than 0.25 it shades the thing itself.
 */
export function GroundShadow({ geometry, at, rot, scale, by = 0.2 }: { geometry: BufferGeometry; at: Vec3; rot?: Vec3; scale?: Vec3; by?: number }) {
  return (
    <mesh
      geometry={geometry}
      material={UNSEEN}
      position={[at[0] + TO_SUN.x * by, at[1] + TO_SUN.y * by, at[2] + TO_SUN.z * by]}
      rotation={rot}
      scale={scale}
      castShadow
    />
  );
}
