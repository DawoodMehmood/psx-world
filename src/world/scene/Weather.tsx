import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, Object3D, type DirectionalLight, type HemisphereLight, type InstancedMesh } from 'three';
import { LAND, type Rect } from '../../config/layout';
import type { MarketMood } from '../../engine/types';
import { useMarketVisual } from '../../store/useSimStore';
import { shadowRadius } from './shadowFit';
import { effectTime, particles, useCalm } from '../calm';

/**
 * The sky and the light follow the market (SPEC §11): brighter and warmer in
 * a broad rally, hazy when quiet, overcast in a broad selloff, darker with
 * rain when stormy. Subtle, and always eased, never switched.
 */
interface Look {
  skyTop: string;
  skyBottom: string;
  sun: string;
  sunIntensity: number;
  hemiSky: string;
  hemiIntensity: number;
}

const LOOKS: Record<MarketMood | 'STORMY', Look> = {
  NORMAL: { skyTop: '#8fd3f4', skyBottom: '#d9f1fb', sun: '#fff1d6', sunIntensity: 2.1, hemiSky: '#fff6e0', hemiIntensity: 1.1 },
  QUIET: { skyTop: '#a3d3e8', skyBottom: '#e6eff2', sun: '#fbf1e2', sunIntensity: 1.9, hemiSky: '#f6f2e8', hemiIntensity: 1.05 },
  BROAD_RALLY: { skyTop: '#62c0f5', skyBottom: '#fff0c4', sun: '#ffe2a8', sunIntensity: 2.45, hemiSky: '#fff0cc', hemiIntensity: 1.2 },
  BROAD_SELLOFF: { skyTop: '#8f9cab', skyBottom: '#cfd5da', sun: '#e8edf2', sunIntensity: 1.35, hemiSky: '#e6ebf0', hemiIntensity: 0.95 },
  STORMY: { skyTop: '#6d7886', skyBottom: '#aeb6be', sun: '#dde4ea', sunIntensity: 1.0, hemiSky: '#dfe5ea', hemiIntensity: 0.85 },
};

/** Where the sun stands relative to the point the camera looks at: far enough off that the whole city is in front of it. */
const SUN_OFFSET: [number, number, number] = [72, 120, 44];
/** The shadow box never needs to reach further than from the middle of the city to its corner. */
const SHADOW_MAX = Math.ceil(
  Math.hypot(Math.max(...LAND.map((r) => r.maxX)) - Math.min(...LAND.map((r) => r.minX)), Math.max(...LAND.map((r) => r.maxZ)) - Math.min(...LAND.map((r) => r.minZ))) / 2,
);
const SHADOW_EVERY = 2;

export function Weather() {
  const { camera, controls, size, gl } = useThree();
  const frames = useRef(0);
  const { mood, stormy } = useMarketVisual();
  const look = LOOKS[stormy ? 'STORMY' : mood];
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const current = useMemo(
    () => ({ top: new Color(LOOKS.NORMAL.skyTop), bottom: new Color(LOOKS.NORMAL.skyBottom), written: '' }),
    [],
  );
  const target = useMemo(() => ({ top: new Color(), bottom: new Color(), sun: new Color(), hemi: new Color() }), []);

  useFrame((_, frameDt) => {
    const k = 1 - Math.exp(-Math.min(frameDt, 0.1) * 1.2);
    current.top.lerp(target.top.set(look.skyTop), k);
    current.bottom.lerp(target.bottom.set(look.skyBottom), k);
    const css = `${current.top.getHexString()}${current.bottom.getHexString()}`;
    if (css !== current.written) {
      const root = document.documentElement.style;
      root.setProperty('--sky-top', `#${current.top.getHexString()}`);
      root.setProperty('--sky-bottom', `#${current.bottom.getHexString()}`);
      current.written = css;
    }
    if (sun.current) {
      sun.current.color.lerp(target.sun.set(look.sun), k);
      sun.current.intensity += (look.sunIntensity - sun.current.intensity) * k;
    }
    // the shadow map is redrawn every other frame: shadows of moving things lag by a frame, invisibly, and the shadow pass costs half as much
    gl.shadowMap.autoUpdate = false;
    if (frames.current++ % SHADOW_EVERY === 0) gl.shadowMap.needsUpdate = true;
    // the shadow box follows the view, so only what you can see (and its neighbours) is drawn into the shadow map
    const light = sun.current;
    if (light) {
      const at = (controls as unknown as { target?: { x: number; z: number } } | null)?.target;
      const x = at?.x ?? 0;
      const z = at?.z ?? 0;
      const r = Math.ceil(shadowRadius(size.width, size.height, (camera as unknown as { zoom: number }).zoom, SHADOW_MAX));
      light.position.set(x + SUN_OFFSET[0], SUN_OFFSET[1], z + SUN_OFFSET[2]);
      light.target.position.set(x, 0, z);
      light.target.updateMatrixWorld();
      const cam = light.shadow.camera;
      if (cam.right !== r) {
        cam.left = -r;
        cam.right = r;
        cam.top = r;
        cam.bottom = -r;
        cam.updateProjectionMatrix();
      }
    }
    if (hemi.current) {
      hemi.current.color.lerp(target.hemi.set(look.hemiSky), k);
      hemi.current.intensity += (look.hemiIntensity - hemi.current.intensity) * k;
    }
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={[LOOKS.NORMAL.hemiSky, '#7fa86a', LOOKS.NORMAL.hemiIntensity]} />
      <directionalLight
        ref={sun}
        position={SUN_OFFSET}
        intensity={LOOKS.NORMAL.sunIntensity}
        color={LOOKS.NORMAL.sun}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-SHADOW_MAX}
        shadow-camera-right={SHADOW_MAX}
        shadow-camera-top={SHADOW_MAX}
        shadow-camera-bottom={-SHADOW_MAX}
        shadow-camera-near={1}
        shadow-camera-far={400}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <Rain on={stormy} />
    </>
  );
}

/** Raindrops over the middle nine blocks, and over each outer one. */
const DROPS = { middle: 1500, block: 200 };
/** The land each drop falls on, mixed evenly so a light shower (only the first drops are drawn) still covers every block. */
const DROP_LAND = LAND.flatMap((land, i) => {
  const count = i === 0 ? DROPS.middle : DROPS.block;
  return Array.from({ length: count }, (_, k) => ({ land, order: (k + 0.5) / count }));
})
  .sort((a, b) => a.order - b.order)
  .map((d) => d.land);
const RAIN_TOP = 30;

/** A point a share of the way across a piece of land. */
const over = (r: Rect, u: number, v: number) => ({ x: r.minX + u * (r.maxX - r.minX), z: r.minZ + v * (r.maxZ - r.minZ) });

/** Light rain over the land: thin streaks that fade in and out with the storm. */
function Rain({ on }: { on: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const drops = useMemo(
    () =>
      DROP_LAND.map((land, i) => ({
        ...over(land, fract(Math.sin(i * 12.9898) * 43758.5453), fract(Math.sin(i * 78.233) * 43758.5453)),
        y: fract(Math.sin(i * 39.425) * 43758.5453) * RAIN_TOP,
        speed: 26 + fract(Math.sin(i * 7.31) * 43758.5453) * 10,
      })),
    [],
  );
  const dummy = useMemo(() => new Object3D(), []);
  const amount = useRef(0);
  const calm = useCalm();
  useFrame((_, frameDt) => {
    const m = mesh.current;
    if (!m) return;
    const dt = Math.min(frameDt, 0.1);
    amount.current += ((on ? 1 : 0) - amount.current) * (1 - Math.exp(-dt * 1.5));
    const visible = Math.round(amount.current * particles(DROP_LAND.length, calm));
    m.visible = visible > 0;
    m.count = visible;
    for (let i = 0; i < visible; i++) {
      const d = drops[i];
      d.y -= d.speed * effectTime(dt);
      if (d.y < 0) d.y += RAIN_TOP;
      dummy.position.set(d.x, d.y, d.z);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, DROP_LAND.length]} frustumCulled={false}>
      <boxGeometry args={[0.04, 0.9, 0.04]} />
      <meshBasicMaterial color="#dbe8f4" transparent opacity={0.6} />
    </instancedMesh>
  );
}

const fract = (n: number) => n - Math.floor(n);
