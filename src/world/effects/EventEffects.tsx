import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { mergeBufferGeometries } from 'three-stdlib';
import { AdditiveBlending, BoxGeometry, BufferAttribute, Color, CylinderGeometry, ExtrudeGeometry, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Object3D, RingGeometry, Shape, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry, type Group, type InstancedMesh, type Material, type Mesh } from 'three';
import type { Archetype, Makes } from '../../config/companies';
import { createRng } from '../../engine/rng';
import type { EventType, MarketEvent } from '../../engine/types';
import { LOT_SIZE } from '../../config/layout';
import { Ball, Box, Cyl, GEO, mat } from '../kit';
import { useMotion } from '../motion';
import { blink, effectTime, isCalm, particles, useCalm, wobble } from '../calm';
import { Fleet, paints, type ProductKind } from '../buildings/products';
import { cloths, clothSway } from '../buildings/TextileMill';
import { BANK, FERT, OIL, POWER, TECH, TEX, yardSpots } from '../buildings/siteFootprints';
import { PYLON_H } from '../buildings/sitePlan';
import { eventPosts, postOffset, POST_BASE_R } from './posts';

/** Effects are placed in coordinates centered on the site; `size` is the site's side. */
type EffectProps = { magnitude: number; top: number; accent: string; seed: number; size: number; depth: number; archetype: Archetype; makes?: Makes };

const EFFECTS: Partial<Record<EventType, (p: EffectProps) => React.JSX.Element>> = {
  BIG_UP: Fireworks,
  BIG_DOWN: Alarm,
  VOLUME_SPIKE: Spotlights,
  NEW_HIGH: GoldBeam,
  NEW_LOW: RainCloud,
  RESUME: ResumePulse,
  DIVIDEND: CoinShower,
};

/**
 * What a hard move looks like in each sector (DESIGN.md §6), in place of the shared effect above.
 */
const SECTOR_EFFECTS: Partial<Record<Archetype, Partial<Record<EventType, (p: EffectProps) => React.JSX.Element>>>> = {
  cement: { BIG_UP: KilnCheer, BIG_DOWN: DustStorm },
  bank: { BIG_UP: GoldConfetti, BIG_DOWN: PlazaRain },
  oil: { BIG_UP: Gusher, BIG_DOWN: SmokeColumn },
  tech: { BIG_UP: DroneShow, BIG_DOWN: CampusStorm },
  power: { BIG_UP: Surge, BIG_DOWN: PowerCut },
  fertilizer: { BIG_UP: Beanstalk, BIG_DOWN: GasLeak },
  auto: { BIG_UP: SkyLoop, BIG_DOWN: Breakdown },
  textile: { BIG_UP: FlyingCarpets, BIG_DOWN: Moths },
};

/**
 * Temporary effects for the company's active events (SPEC §10). Each one is
 * mounted while its event is active and sized by the event's magnitude.
 * HALT has no entry here: the plot draws barrier tape and freezes instead.
 */
export function EventEffects({ events, top, accent, depth, archetype, makes }: { events: MarketEvent[]; top: number; accent: string; depth: number; archetype?: Archetype; makes?: Makes }) {
  const size = Math.min(depth, LOT_SIZE);
  return (
    <>
      {events.map((e) => {
        const Effect = (archetype && SECTOR_EFFECTS[archetype]?.[e.type]) || EFFECTS[e.type];
        return Effect ? <Effect key={e.id} magnitude={e.magnitude} top={top} accent={accent} seed={e.startIndex} size={size} depth={depth} archetype={archetype ?? 'cement'} makes={makes} /> : null;
      })}
    </>
  );
}

/** Age in seconds since the effect mounted. */
function useAge() {
  const start = useRef<number | null>(null);
  return (now: number) => {
    if (start.current === null) start.current = now;
    return now - start.current;
  };
}

const dummy = new Object3D();
const glowMaterial = () => new MeshBasicMaterial({ toneMapped: false });
const CONFETTI = ['#ff5a5f', '#ffd23f', '#3ec1d3', '#7bd389', '#ff9f43', '#b388ff', '#ffffff'];

/** Big jump up: confetti bursts over the plot, bigger for bigger moves. */
function Fireworks({ magnitude, top, seed, palette = CONFETTI }: EffectProps & { palette?: string[] }) {
  const count = particles(Math.round(24 + magnitude * 40), useCalm());
  const mesh = useRef<InstancedMesh>(null);
  const material = useMemo(glowMaterial, []);
  const dirs = useMemo(() => {
    const rng = createRng(seed + 11);
    return Array.from({ length: count }, () => {
      const a = rng() * Math.PI * 2;
      const up = 0.3 + rng() * 0.9;
      const r = Math.sqrt(Math.max(0, 1 - up * up));
      const s = 0.7 + rng() * 0.6;
      return [Math.cos(a) * r * s, up * s, Math.sin(a) * r * s];
    });
  }, [count, seed]);
  useLayoutEffect(() => {
    const c = new Color();
    for (let i = 0; i < count; i++) mesh.current?.setColorAt(i, c.set(palette[i % palette.length]));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    // The material may already be compiled without instance colors; recompile with them.
    material.needsUpdate = true;
  }, [count, material, palette]);
  const age = useAge();
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const CYCLE = 1.8;
    const a = effectTime(age(clock.elapsedTime));
    const burst = Math.floor(a / CYCLE);
    const t = a % CYCLE;
    const ox = Math.sin(burst * 2.3) * 1.6;
    const oz = Math.cos(burst * 1.7) * 1.6;
    const oy = top + 1.2 + (burst % 2) * 0.8;
    const speed = 3 + magnitude * 2.5;
    for (let i = 0; i < count; i++) {
      const [dx, dy, dz] = dirs[i];
      dummy.position.set(ox + dx * speed * t, oy + dy * speed * t - 2.2 * t * t, oz + dz * speed * t);
      dummy.rotation.set(t * 6 + i, t * 4, 0);
      dummy.scale.setScalar(0.3 * Math.max(0, 1 - t / CYCLE));
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[GEO.box, material, count]} frustumCulled={false} />;
}

/** Big drop: a warning siren on a post and dark smoke rising from the plant. */
function Alarm({ magnitude, top, depth, archetype, smoke = true }: EffectProps & { smoke?: boolean }) {
  const [px, pz] = postOffset(eventPosts(archetype, depth).siren, depth);
  const lamp = useMemo(() => new MeshStandardMaterial({ color: '#ff3b2f', emissive: '#ff2a1a', emissiveIntensity: 1, flatShading: true }), []);
  const beams = useRef<Group>(null);
  const puffs = useRef<(Mesh | null)[]>([]);
  const calm = useCalm();
  const n = smoke ? particles(Math.round(3 + magnitude * 4), calm) : 0;
  useFrame(({ clock }) => {
    const t = effectTime(clock.elapsedTime);
    lamp.emissiveIntensity = blink(Math.sin(t * 10) > 0) ? 1.6 : 0.2;
    if (beams.current) beams.current.rotation.y = wobble(t * 5);
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const p = (t * 0.3 + i / n) % 1;
      m.position.set(p * 0.8, p * 3.2, -p * 0.4);
      m.scale.setScalar((0.3 + p * 0.7) * Math.sin(Math.PI * Math.min(1, p * 1.1)));
    });
  });
  return (
    <>
      <group position={[px, 0, pz]}>
        <Cyl r={0.06} h={2.2} color="#7a7a7a" low />
        <Box size={[0.4, 0.14, 0.4]} at={[0, 2.2, 0]} color="#3a3a3a" />
        <mesh geometry={GEO.ball} material={lamp} position={[0, 2.5, 0]} scale={0.22} />
        <group ref={beams} position={[0, 2.5, 0]}>
          <Box size={[1.6, 0.05, 0.2]} at={[0.9, 0, 0]} color="#ff6a4a" glow={1.2} shadow={false} />
          <Box size={[1.6, 0.05, 0.2]} at={[-0.9, 0, 0]} color="#ff6a4a" glow={1.2} shadow={false} />
        </group>
      </group>
      <group position={[-1.5, top * 0.75, -1.5]}>
        {Array.from({ length: n }, (_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              puffs.current[i] = el;
            }}
            geometry={GEO.blob}
            material={mat('#4a4744')}
          />
        ))}
      </group>
    </>
  );
}

/** Volume spike: two searchlights sweeping the sky from poles just outside the site's opposite corners. */
function Spotlights({ magnitude, depth, archetype }: EffectProps) {
  const posts = eventPosts(archetype, depth);
  const geo = useMemo(() => new CylinderGeometry(1.1, 0.1, 9, 18, 1, true).translate(0, 4.5, 0), []);
  const material = useMemo(
    () => new MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0.18 + magnitude * 0.15, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
    [magnitude],
  );
  const a = useRef<Group>(null);
  const b = useRef<Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (a.current) a.current.rotation.set(wobble(Math.sin(t * 0.9)) * 0.45, 0, -0.3 + wobble(Math.sin(t * 0.7)) * 0.25);
    if (b.current) b.current.rotation.set(wobble(Math.cos(t * 0.8)) * 0.45, 0, 0.3 + wobble(Math.cos(t * 0.6)) * 0.25);
  });
  return (
    <>
      {[
        { ref: a, at: postOffset(posts.lightA, depth) },
        { ref: b, at: postOffset(posts.lightB, depth) },
      ].map(({ ref, at }, i) => (
        <group key={i} position={[at[0], 0, at[1]]}>
          <Cyl r={POST_BASE_R} h={0.4} color="#3a3a3a" />
          <group ref={ref} position={[0, 0.4, 0]}>
            <mesh geometry={geo} material={material} />
          </group>
        </group>
      ))}
    </>
  );
}

/** New 20-day high: a pillar of gold light into the sky (readable from anywhere on the map) with the golden crown above the plot. */
function GoldBeam(props: EffectProps) {
  const geo = useMemo(() => new CylinderGeometry(0.7, 1.4, 22, 20, 1, true).translate(0, 11, 0), []);
  const material = useMemo(() => new MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, toneMapped: false }), []);
  useFrame(({ clock }) => {
    material.opacity = 0.26 + wobble(Math.sin(clock.elapsedTime * 2.2)) * 0.05 + props.magnitude * 0.08;
  });
  return (
    <>
      <mesh geometry={geo} material={material} raycast={() => null} />
      <GoldRing {...props} />
    </>
  );
}

/** New 20-day high: a slowly turning golden crown above the plot. */
function GoldRing({ top }: EffectProps) {
  const ring = useRef<Group>(null);
  const geo = useMemo(() => new TorusGeometry(1.3, 0.12, 8, 32), []);
  const gold = useMemo(() => new MeshStandardMaterial({ color: '#ffcf3a', emissive: '#ffb300', emissiveIntensity: 0.8, metalness: 0.3, roughness: 0.4 }), []);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    ring.current.rotation.y = wobble(clock.elapsedTime * 0.8);
    ring.current.position.y = top + 1 + wobble(Math.sin(clock.elapsedTime * 2)) * 0.15;
  });
  return (
    <group ref={ring}>
      <mesh geometry={geo} material={gold} rotation={[Math.PI / 2, 0, 0]} />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return <Box key={i} size={[0.22, 0.22, 0.22]} at={[Math.cos(a) * 1.3, 0.1, Math.sin(a) * 1.3]} rot={[0.7, a, 0.7]} color="#fff2b0" glow={1} shadow={false} />;
      })}
    </group>
  );
}

/** New 20-day low: a small rain cloud hangs over the plot. */
function RainCloud({ top, at = [0, 0] }: EffectProps & { at?: [number, number] }) {
  const n = particles(10, useCalm());
  const drops = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    drops.current.forEach((m, i) => {
      if (!m) return;
      const p = (effectTime(clock.elapsedTime) * 0.9 + i * 0.37) % 1;
      m.position.y = -p * 2.4;
    });
  });
  return (
    <group position={[at[0], top + 1.4, at[1]]}>
      <Ball r={0.8} at={[0, 0, 0]} color="#9aa3ad" />
      <Ball r={0.6} at={[0.8, -0.1, 0.2]} color="#a9b1ba" />
      <Ball r={0.55} at={[-0.8, -0.1, -0.1]} color="#8f98a2" />
      {Array.from({ length: n }, (_, i) => (
        <group key={i} position={[((i * 37) % 13) / 6.5 - 1, -0.5, ((i * 53) % 11) / 5.5 - 1]}>
          <mesh
            ref={(el) => {
              drops.current[i] = el;
            }}
            geometry={GEO.box}
            material={mat('#6fa8dc')}
            scale={[0.04, 0.22, 0.04]}
          />
        </group>
      ))}
    </group>
  );
}

/** Trading resumes: a green pulse ripples out from the plot. */
function ResumePulse() {
  const ring = useRef<Mesh>(null);
  const geo = useMemo(() => new RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), []);
  const material = useMemo(() => new MeshBasicMaterial({ color: '#4cd964', transparent: true, depthWrite: false, toneMapped: false }), []);
  const age = useAge();
  useFrame(({ clock }) => {
    if (!ring.current) return;
    // when calm, one still ring instead of a rippling one
    const p = isCalm() ? 0.6 : (age(clock.elapsedTime) % 1.2) / 1.2;
    ring.current.scale.setScalar(0.5 + p * 6);
    material.opacity = 1 - p;
  });
  return <mesh ref={ring} geometry={geo} material={material} position={[0, 0.3, 0]} />;
}

/** Dividend: coins in the company's accent and gold drift down over the plot. */
function CoinShower({ magnitude, top, accent, seed, size }: EffectProps) {
  const n = particles(Math.round(14 + magnitude * 16), useCalm());
  const coins = useRef<(Group | null)[]>([]);
  const spots = useMemo(() => {
    const rng = createRng(seed + 5);
    return Array.from({ length: n }, () => [(rng() - 0.5) * (size - 3), (rng() - 0.5) * (size - 3), rng()]);
  }, [n, seed, size]);
  useFrame(({ clock }) => {
    coins.current.forEach((g, i) => {
      if (!g) return;
      const [x, z, phase] = spots[i];
      const p = (effectTime(clock.elapsedTime) * 0.35 + phase) % 1;
      g.position.set(x, top + 2.5 - p * (top + 2.3), z);
      g.rotation.set(wobble(clock.elapsedTime * 3) + i, 0, 0.4);
      g.visible = p < 0.97;
    });
  });
  return (
    <>
      {spots.map((_, i) => (
        <group
          key={i}
          ref={(el) => {
            coins.current[i] = el;
          }}
        >
          <Cyl r={0.2} h={0.06} rot={[Math.PI / 2, 0, 0]} color={i % 3 === 0 ? accent : '#ffcf3a'} glow={0.5} center shadow={false} />
        </group>
      ))}
    </>
  );
}

/** Cement, big move up: the usual confetti, and the kilns burn hot while the cheer lasts. */
function KilnCheer(p: EffectProps) {
  const motion = useMotion();
  useFrame((_, dt) => {
    motion.heat += (1 - motion.heat) * Math.min(1, dt * 3);
  });
  useEffect(
    () => () => {
      motion.heat = 0;
    },
    [motion],
  );
  return <Fireworks {...p} />;
}

/** Cement, big move down: the sirens, and a low brown cloud of dust rolling across the yard instead of smoke. */
function DustStorm(p: EffectProps) {
  return (
    <>
      <Alarm {...p} smoke={false} />
      <DustCloud {...p} />
    </>
  );
}

function DustCloud({ magnitude, size, seed, material = mat('#c8b48e') }: EffectProps & { material?: Material }) {
  const n = particles(Math.round(7 + magnitude * 6), useCalm());
  const puffs = useRef<(Mesh | null)[]>([]);
  const spots = useMemo(() => {
    const rng = createRng(seed + 23);
    return Array.from({ length: n }, () => ({ z: (rng() - 0.5) * (size - 3), phase: rng(), lift: 0.4 + rng() * 1.8, r: 0.7 + rng() * 0.8 }));
  }, [n, seed, size]);
  useFrame(({ clock }) => {
    const span = size - 1;
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const { z, phase, lift, r } = spots[i];
      const p = (effectTime(clock.elapsedTime) * 0.12 + phase) % 1;
      m.position.set(-span / 2 + p * span, lift + wobble(Math.sin(clock.elapsedTime * 1.3 + i)) * 0.15, z);
      m.scale.setScalar(r * (0.5 + Math.sin(Math.PI * p) * 0.9));
    });
  });
  return (
    <>
      {spots.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            puffs.current[i] = el;
          }}
          geometry={GEO.blob}
          material={material}
        />
      ))}
    </>
  );
}

const GOLD = ['#ffd23f', '#f2c14e', '#fff2b0', '#ffffff', '#e8b030'];

/** Banks, big move up: the confetti is gold. */
function GoldConfetti(p: EffectProps) {
  return <Fireworks {...p} palette={GOLD} />;
}

/** Banks, big move down: the sirens, and a small dark rain cloud hanging over the plaza. */
function PlazaRain(p: EffectProps) {
  const [x, z] = postOffset([BANK.atm.at[0] + 3, BANK.atm.at[1]], p.depth);
  return (
    <>
      <Alarm {...p} smoke={false} />
      <RainCloud {...p} top={2.6} at={[x, z]} />
    </>
  );
}

/** Oil, big move up: a gusher shoots black crude up from the wellhead beside the rig. */
function Gusher({ magnitude, seed, depth }: EffectProps) {
  const n = particles(Math.round(18 + magnitude * 14), useCalm());
  const drops = useRef<(Mesh | null)[]>([]);
  const [wx, wz] = postOffset([OIL.wellhead[0], OIL.wellhead[1]], depth);
  const spread = useMemo(() => {
    const rng = createRng(seed + 41);
    return Array.from({ length: n }, () => ({ a: rng() * Math.PI * 2, r: 0.2 + rng() * 0.9, phase: rng(), s: 0.14 + rng() * 0.14 }));
  }, [n, seed]);
  useFrame(({ clock }) => {
    const reach = 6 + magnitude * 2;
    drops.current.forEach((m, i) => {
      if (!m) return;
      const { a, r, phase, s } = spread[i];
      const p = (effectTime(clock.elapsedTime) * 0.7 + phase) % 1;
      // up the middle, then out and down in an arc
      const up = Math.sin(Math.PI * Math.min(1, p * 1.05));
      m.position.set(Math.cos(a) * r * p * 1.6, up * reach, Math.sin(a) * r * p * 1.6);
      m.scale.setScalar(s * (1.2 - p * 0.4));
    });
  });
  return (
    <group position={[wx, 0, wz]}>
      <Cyl r={0.55} h={0.15} color="#2a2522" shadow={false} />
      <Cyl r={0.09} h={reachColumn(magnitude)} color="#2a2522" low shadow={false} />
      {spread.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            drops.current[i] = el;
          }}
          geometry={GEO.blob}
          material={mat('#2a2522')}
        />
      ))}
    </group>
  );
}
const reachColumn = (magnitude: number) => 3.2 + magnitude * 1.2;

/** Oil, big move down: the sirens, and a tall column of black smoke rising from the yard. */
function SmokeColumn(p: EffectProps) {
  const n = particles(12, useCalm());
  const puffs = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    puffs.current.forEach((m, i) => {
      if (!m) return;
      const q = (effectTime(clock.elapsedTime) * 0.18 + i / n) % 1;
      m.position.set(Math.sin(q * 3 + i) * 0.35 * q * 3, q * 9, Math.cos(q * 2 + i) * 0.3 * q * 3);
      m.scale.setScalar((0.5 + q * 1.5) * Math.sin(Math.PI * Math.min(1, q * 1.05)));
    });
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <group position={[-1, 0, 0]}>
        {Array.from({ length: n }, (_, i) => (
          <mesh
            key={i}
            ref={(el) => {
              puffs.current[i] = el;
            }}
            geometry={GEO.blob}
            material={mat('#2b2825')}
          />
        ))}
      </group>
    </>
  );
}

/** Tech, big move up: a swarm of lit drones above the HQ circles and weaves in a slow light show. */
function DroneShow({ top, accent, depth }: EffectProps) {
  const n = particles(26, useCalm());
  const dots = useRef<(Mesh | null)[]>([]);
  const [hx, hz] = postOffset([TECH.show[0], TECH.show[1]], depth);
  const mats = useMemo(() => [accent, '#fff3b0', '#9fd3ee'].map((c) => new MeshBasicMaterial({ color: c, toneMapped: false })), [accent]);
  useFrame(({ clock }) => {
    const t = effectTime(clock.elapsedTime);
    dots.current.forEach((m, i) => {
      if (!m) return;
      const ring = i % 2;
      const a = t * (ring ? -0.7 : 0.8) + (i / n) * Math.PI * 4;
      const r = ring ? 1.7 : 2.8 + Math.sin(t * 1.2 + i) * 0.3;
      m.position.set(Math.cos(a) * r, 0.5 + Math.sin(t * 1.5 + i * 0.7) * 0.7 + ring * 1.1, Math.sin(a) * r);
    });
  });
  return (
    <group position={[hx, top + 1.2, hz]}>
      {Array.from({ length: n }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            dots.current[i] = el;
          }}
          geometry={GEO.ball}
          material={mats[i % 3]}
          scale={0.13}
        />
      ))}
    </group>
  );
}

/** Knocks out part of the plot's lighting for as long as the effect lasts. */
function useBlackout() {
  const motion = useMotion();
  useFrame((_, dt) => {
    motion.blackout += (1 - motion.blackout) * Math.min(1, dt * 3);
  });
  useEffect(
    () => () => {
      motion.blackout = 0;
    },
    [motion],
  );
}

/** Tech, big move down: the sirens, a rain cloud over the campus, and part of the windows go dark while it lasts. */
function CampusStorm(p: EffectProps) {
  useBlackout();
  return (
    <>
      <Alarm {...p} smoke={false} />
      <RainCloud {...p} />
    </>
  );
}

/** Power, big move down: the sirens and a power cut. The windows go dark, the steam stops and nothing runs on the lines. */
function PowerCut(p: EffectProps) {
  useBlackout();
  return <Alarm {...p} smoke={false} />;
}

/** Fertilizer, big move down: the sirens, and a yellow-green cloud of leaking gas rolling across the yard. */
function GasLeak(p: EffectProps) {
  const gas = useMemo(() => new MeshBasicMaterial({ color: '#c4e02e', transparent: true, opacity: 0.68, depthWrite: false }), []);
  return (
    <>
      <Alarm {...p} smoke={false} />
      <DustCloud {...p} material={gas} />
    </>
  );
}

const VINE_STEPS = 44;
const LEAVES = 13;
const VINE_TURNS = 3.2;
const HARVEST = ['#4fa83d', '#8ccf4d', '#ffd23f', '#f2cb55', '#ffffff'];

/** Fertilizer, big move up: a beanstalk shoots up round the prilling tower and flowers at the top, in a burst of green and gold. */
function Beanstalk(p: EffectProps) {
  const { magnitude, top, depth } = p;
  const vine = useRef<InstancedMesh>(null);
  const leaves = useRef<InstancedMesh>(null);
  const flower = useRef<Group>(null);
  const [x, z] = postOffset([FERT.prill.at[0], FERT.prill.at[1]], depth);
  const height = top - 0.9;
  const age = useAge();
  useFrame(({ clock }) => {
    const t = age(clock.elapsedTime);
    // fast at first, slowing as it nears the top; when calm it is simply there
    const grown = isCalm() ? 1 : 1 - (1 - Math.min(1, t / 2.4)) ** 2;
    const place = (f: number, out: number) => {
      const a = f * VINE_TURNS * Math.PI * 2 + 0.6;
      const r = FERT.prill.r + out;
      dummy.position.set(Math.cos(a) * r, 0.2 + f * height, Math.sin(a) * r);
      return a;
    };
    for (let i = 0; i < VINE_STEPS; i++) {
      const f = i / (VINE_STEPS - 1);
      place(f, 0.16);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(f <= grown ? 0.34 - f * 0.14 : 0.0001);
      dummy.updateMatrix();
      vine.current?.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < LEAVES; i++) {
      const f = (i + 0.7) / LEAVES;
      const a = place(f, 0.55);
      const open = Math.max(0.0001, Math.min(1, (grown - f) * 7));
      dummy.rotation.set(0, -a, 0.35 + wobble(Math.sin(clock.elapsedTime * 2 + i)) * 0.12);
      dummy.scale.set(0.5 * open, 0.09 * open, 0.3 * open);
      dummy.updateMatrix();
      leaves.current?.setMatrixAt(i, dummy.matrix);
    }
    dummy.rotation.set(0, 0, 0);
    if (vine.current) vine.current.instanceMatrix.needsUpdate = true;
    if (leaves.current) leaves.current.instanceMatrix.needsUpdate = true;
    if (flower.current) flower.current.scale.setScalar(Math.max(0.0001, Math.min(1, (grown - 0.9) * 10)) * (0.9 + magnitude * 0.4));
  });
  return (
    <>
      <group position={[x, 0, z]}>
        <instancedMesh ref={vine} args={[GEO.blob, mat('#3f9a3a'), VINE_STEPS]} frustumCulled={false} castShadow />
        <instancedMesh ref={leaves} args={[GEO.blob, mat('#7cc647'), LEAVES]} frustumCulled={false} />
        <group ref={flower} position={[0, height + 0.9, 0]}>
          {/* turned to face the camera */}
          <group rotation={[0, Math.PI / 4, 0]}>
            <group rotation={[-0.6, 0, 0]}>
              {Array.from({ length: 8 }, (_, i) => {
                const a = (i / 8) * Math.PI * 2;
                return <Ball key={i} r={0.3} at={[Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0]} color="#ffd23f" />;
              })}
              <Ball r={0.42} at={[0, 0, 0.12]} color="#a8642c" />
            </group>
          </group>
        </group>
      </group>
      <Fireworks {...p} palette={HARVEST} />
    </>
  );
}

const ARC_STEPS = 12;
const ARC_COLORS = ['#fff3a0', '#9fe4ff', '#ffffff'];

/** Power, big move up: arcs of electricity leap from the pylon's arms down to the transformer, in a shower of sparks. */
function Surge(p: EffectProps) {
  const { magnitude, depth, seed } = p;
  const arcs = 2 + Math.round(magnitude);
  const mesh = useRef<InstancedMesh>(null);
  const material = useMemo(() => new MeshBasicMaterial({ color: '#c9f1ff', toneMapped: false }), []);
  const points = useMemo(() => Array.from({ length: ARC_STEPS + 1 }, () => new Vector3()), []);
  const [ax, az] = postOffset([POWER.pylons[0][0], POWER.pylons[0][1]], depth);
  const [bx, bz] = postOffset([POWER.transformer.at[0], POWER.transformer.at[1]], depth);
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    // the arcs take a new jagged path a few times a second; when calm they hold one
    const shape = isCalm() ? 0 : Math.floor(clock.elapsedTime * 6);
    for (let a = 0; a < arcs; a++) {
      const jag = (i: number, axis: number) => {
        const s = Math.sin((seed + shape * 7 + a * 31 + i * 13 + axis * 57) * 12.9898) * 43758.5453;
        return (s - Math.floor(s) - 0.5) * 0.9;
      };
      points.forEach((v, i) => {
        const f = i / ARC_STEPS;
        const free = i === 0 || i === ARC_STEPS ? 0 : 1;
        // each arc leaves its own end of an arm and bows out to that side
        const side = a % 2 ? 1 : -1;
        const from = ax + side * 0.7;
        const bow = Math.sin(Math.PI * f) * (0.7 + a * 0.35);
        const topY = PYLON_H - 0.6;
        v.set(from + (bx - from) * f + side * bow + jag(i, 0) * free, topY + (POWER.transformer.top - topY) * f + bow * 0.5 + jag(i, 1) * free * 0.5, az + (bz - az) * f + jag(i, 2) * free);
      });
      for (let i = 0; i < ARC_STEPS; i++) {
        const [from, to] = [points[i], points[i + 1]];
        dummy.position.lerpVectors(from, to, 0.5);
        dummy.up.set(0, 1, 0);
        dummy.rotation.set(0, Math.atan2(to.x - from.x, to.z - from.z), 0, 'YXZ');
        dummy.rotation.x = -Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z));
        dummy.scale.set(0.09, 0.09, from.distanceTo(to) + 0.05);
        dummy.updateMatrix();
        m.setMatrixAt(a * ARC_STEPS + i, dummy.matrix);
      }
    }
    dummy.rotation.order = 'XYZ'; // the other effects share this object
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={mesh} args={[GEO.box, material, arcs * ARC_STEPS]} frustumCulled={false} />
      <Fireworks {...p} palette={ARC_COLORS} />
    </>
  );
}

const RACERS = 7;
const LOOP_R = 3.6;
const ROAD = 44;
const CHEQUERS = ['#26262c', '#ffffff', '#ffd23f', '#ffffff'];

/** Automobiles, big move up: a loop of road unrolls in the sky over the plant and the new vehicles race round it, in chequered-flag confetti. */
function SkyLoop(p: EffectProps) {
  const { magnitude, top, accent, makes = 'cars' } = p;
  const road = useRef<InstancedMesh>(null);
  const kerbs = useRef<InstancedMesh>(null);
  const colors = useMemo(() => paints(accent), [accent]);
  const kind: ProductKind = makes === 'bikes' ? 'bikeRidden' : makes;
  const age = useAge();
  const grown = useRef(0);
  useLayoutEffect(() => {
    const c = new Color();
    for (let i = 0; i < ROAD * 2; i++) kerbs.current?.setColorAt(i, c.set(Math.floor(i / 2) % 2 ? '#ffffff' : accent));
    if (kerbs.current?.instanceColor) kerbs.current.instanceColor.needsUpdate = true;
  }, [accent]);
  useFrame(({ clock }) => {
    grown.current = isCalm() ? 1 : Math.min(1, age(clock.elapsedTime) / 1.2);
    const step = (Math.PI * 2) / ROAD;
    dummy.rotation.set(0, 0, 0);
    for (let i = 0; i < ROAD; i++) {
      const a = i * step;
      const shown = i / ROAD <= grown.current ? 1 : 0.0001;
      dummy.rotation.y = -a;
      dummy.position.set(Math.cos(a) * LOOP_R, 0, Math.sin(a) * LOOP_R);
      dummy.scale.set(1.3 * shown, 0.12 * shown, step * (LOOP_R + 0.65) * 1.02 * shown);
      dummy.updateMatrix();
      road.current?.setMatrixAt(i, dummy.matrix);
      for (const side of [0, 1]) {
        const r = LOOP_R + (side ? 0.66 : -0.66);
        dummy.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r);
        dummy.scale.set(0.14 * shown, 0.22 * shown, step * r * 1.04 * shown);
        dummy.updateMatrix();
        kerbs.current?.setMatrixAt(i * 2 + side, dummy.matrix);
      }
    }
    dummy.rotation.set(0, 0, 0);
    if (road.current) road.current.instanceMatrix.needsUpdate = true;
    if (kerbs.current) kerbs.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {/* tipped toward the camera, so the whole loop shows */}
      <group position={[0, top + 2.4, 0]} rotation={[0.16, 0, -0.16]}>
        <instancedMesh ref={road} args={[GEO.box, mat('#4a4f57'), ROAD]} frustumCulled={false} castShadow />
        <instancedMesh ref={kerbs} args={[GEO.box, mat('#ffffff'), ROAD * 2]} frustumCulled={false} />
        <Fleet
          kind={kind}
          max={RACERS}
          place={(o, i, now) => {
            if (i >= 4 + Math.round(magnitude * 3) || grown.current < 1) return null;
            // two lanes, the inner one a little faster
            const inner = i % 2;
            const a = -effectTime(now) * (inner ? 1.15 : 0.95) - (i / RACERS) * Math.PI * 2;
            const r = LOOP_R + (inner ? -0.32 : 0.32);
            o.position.set(Math.cos(a) * r, 0.06, Math.sin(a) * r);
            o.rotation.y = -a + Math.PI / 2;
            o.scale.setScalar(1.15);
            return colors[i % colors.length];
          }}
        />
      </group>
      <Fireworks {...p} top={top + 1.5} palette={CHEQUERS} />
    </>
  );
}

const STEAM = 8;

/** Automobiles, big move down: the sirens, and the new vehicles in the yard break down: hazard lights blinking, steam pouring from under every bonnet. */
function Breakdown(p: EffectProps) {
  const { depth, makes, seed } = p;
  const lights = useMemo(() => new MeshBasicMaterial({ color: '#ff9a1f', toneMapped: false }), []);
  const hazards = useRef<InstancedMesh>(null);
  const steam = useRef<InstancedMesh>(null);
  const n = particles(STEAM * 5, useCalm());
  const spots = useMemo(() => yardSpots(0, false).map((s) => postOffset(s, depth)), [depth]);
  const puffs = useMemo(() => {
    const rng = createRng(seed + 61);
    return Array.from({ length: n }, () => [rng(), rng() * Math.PI * 2, rng()]);
  }, [n, seed]);
  const wide = makes === 'bikes' ? 0.36 : 0.2;
  useFrame(({ clock }) => {
    const t = effectTime(clock.elapsedTime);
    const on = blink(t % 1 < 0.5) ? 0.13 : 0.0001;
    spots.forEach(([x, z], i) =>
      [-1, 1].forEach((side, k) => {
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(x + side * wide, 0.36, z + 0.5);
        dummy.scale.setScalar(on);
        dummy.updateMatrix();
        hazards.current?.setMatrixAt(i * 2 + k, dummy.matrix);
      }),
    );
    for (let i = 0; i < n; i++) {
      const [x, z] = spots[i % spots.length];
      const [phase, a, big] = puffs[i];
      const q = (t * (0.26 + big * 0.1) + phase) % 1;
      // each puff drifts its own way, so they make a cloud and not a string
      const out = 0.06 + q * 0.4;
      dummy.position.set(x + Math.sin(a) * out + q * q * 0.6, 0.4 + q * (1.6 + big), z + 0.3 + Math.cos(a) * out - q * q * 0.4);
      dummy.rotation.set(a, a * 2, 0);
      dummy.scale.setScalar((0.1 + q * (0.2 + big * 0.22)) * Math.sin(Math.PI * Math.min(1, 0.15 + q * 0.85)));
      dummy.updateMatrix();
      dummy.rotation.set(0, 0, 0);
      steam.current?.setMatrixAt(i, dummy.matrix);
    }
    if (hazards.current) hazards.current.instanceMatrix.needsUpdate = true;
    if (steam.current) steam.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <instancedMesh ref={hazards} args={[GEO.box, lights, spots.length * 2]} frustumCulled={false} />
      <instancedMesh key={n} ref={steam} args={[GEO.ball, mat('#eceff0', 0.12), n]} frustumCulled={false} />
    </>
  );
}

const CARPETS = 6;
const WEAVE = 11;
const FLIGHT_R = 4.4;

/** Textiles, big move up: patterned carpets fly round over the mill, rippling as they go, each with someone sitting on it. */
function FlyingCarpets(p: EffectProps) {
  const { magnitude, top, accent } = p;
  const n = 3 + Math.round(magnitude * (CARPETS - 3));
  const cloth = useRef<InstancedMesh>(null);
  const border = useRef<InstancedMesh>(null);
  const riders = useRef<InstancedMesh>(null);
  const heads = useRef<InstancedMesh>(null);
  const colors = useMemo(() => cloths(accent), [accent]);
  useLayoutEffect(() => {
    const c = new Color();
    for (let k = 0; k < n; k++) {
      const base = colors[k % 7];
      for (let i = 0; i < WEAVE; i++) {
        const end = i === 0 || i === WEAVE - 1;
        // a fringe at each end, and a medallion in the middle
        cloth.current?.setColorAt(k * WEAVE + i, c.set(end ? '#fff3cf' : base));
        border.current?.setColorAt(k * WEAVE + i, c.set(i % 2 ? '#ffd23f' : '#fff3cf'));
      }
      riders.current?.setColorAt(k, c.set(colors[(k + 3) % 7]));
    }
    for (const m of [cloth.current, border.current, riders.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }, [n, colors]);
  const age = useAge();
  useFrame(({ clock }) => {
    const t = effectTime(clock.elapsedTime);
    const rise = isCalm() ? 1 : Math.min(1, age(clock.elapsedTime) / 1.6);
    const lift = 1 - (1 - rise) ** 3;
    for (let k = 0; k < n; k++) {
      const high = top + 0.9 + (k % 2) * 1.5 + wobble(Math.sin(t * 0.9 + k * 2)) * 0.3;
      const r = FLIGHT_R - (k % 2) * 1.1;
      const lead = t * 0.75 + (k / n) * Math.PI * 2;
      const spot = (i: number) => {
        const back = (i - (WEAVE - 1) / 2) * 0.24;
        const a = lead - back / r;
        return [Math.cos(a) * r, 1 + (high - 1) * lift + wobble(Math.sin(t * 5 + i * 0.75 + k)) * 0.13, Math.sin(a) * r, a] as const;
      };
      for (let i = 0; i < WEAVE; i++) {
        const [x, y, z, a] = spot(i);
        const slope = Math.atan2(spot(i + 0.5)[1] - spot(i - 0.5)[1], 0.24);
        const end = i === 0 || i === WEAVE - 1;
        dummy.rotation.set(0, 0, 0);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(slope, -a, 0);
        dummy.position.set(x, y, z);
        dummy.scale.set(end ? 1.3 : 1.45, 0.05, 0.255);
        dummy.updateMatrix();
        cloth.current?.setMatrixAt(k * WEAVE + i, dummy.matrix);
        // a diamond down the middle, widest halfway along
        const wide = end ? 0.0001 : 0.16 + 0.8 * (1 - Math.abs(i - (WEAVE - 1) / 2) / ((WEAVE - 1) / 2));
        dummy.scale.set(wide, 0.075, end ? 0.0001 : 0.15);
        dummy.updateMatrix();
        border.current?.setMatrixAt(k * WEAVE + i, dummy.matrix);
      }
      const [x, y, z, a] = spot((WEAVE - 1) / 2);
      dummy.rotation.set(0, -a, 0);
      dummy.position.set(x, y + 0.24, z);
      dummy.scale.set(0.2, 0.4, 0.2);
      dummy.updateMatrix();
      riders.current?.setMatrixAt(k, dummy.matrix);
      dummy.position.y = y + 0.58;
      dummy.scale.setScalar(0.17);
      dummy.updateMatrix();
      heads.current?.setMatrixAt(k, dummy.matrix);
    }
    dummy.rotation.order = 'XYZ';
    dummy.rotation.set(0, 0, 0);
    for (const m of [cloth.current, border.current, riders.current, heads.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh key={`c${n}`} ref={cloth} args={[GEO.box, mat('#ffffff'), n * WEAVE]} frustumCulled={false} castShadow />
      <instancedMesh key={`b${n}`} ref={border} args={[GEO.box, mat('#ffffff'), n * WEAVE]} frustumCulled={false} />
      <instancedMesh key={`r${n}`} ref={riders} args={[GEO.cylLow, mat('#ffffff'), n]} frustumCulled={false} />
      <instancedMesh key={`h${n}`} ref={heads} args={[GEO.ball, mat('#c98d62'), n]} frustumCulled={false} />
      <Fireworks {...p} top={top + 1} palette={colors} />
    </>
  );
}

const HOLES = 12;

/** Paints a shape one color, for merging into a geometry that is drawn in one go. */
function painted(geo: BufferGeometry, color: string): BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new Color(color);
  const n = g.attributes.position.count;
  g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat()), 3));
  return g;
}

/** A flat shape lying down, from [x, z] corners; the moth's head points along +z. */
function flat(corners: [number, number][], thick: number): BufferGeometry {
  const s = new Shape();
  corners.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
  s.closePath();
  return new ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, thick / 2, 0);
}

/** One swept-back wing, a long triangle in dull grey-brown with a darker band and a pale edge. `side` is 1 or -1. */
const mothWing = (side: number) => {
  const at = (corners: [number, number][]) => corners.map(([x, z]): [number, number] => [x * side, z]);
  return mergeBufferGeometries([
    painted(flat(at([[0.02, 0.15], [0.4, -0.3], [0.3, -0.42], [0.02, -0.32]]), 0.02), '#8b7d6d'),
    painted(flat(at([[0.13, 0.02], [0.2, -0.06], [0.13, -0.36], [0.06, -0.34]]), 0.03), '#5d5145'),
    painted(flat(at([[0.4, -0.3], [0.3, -0.42], [0.25, -0.4], [0.35, -0.24]]), 0.03), '#c4b59c'),
  ])!;
};

/** A fat furry body, a small dark head and two feathered antennae. */
const mothBody = () =>
  mergeBufferGeometries([
    painted(new SphereGeometry(1, 9, 6).scale(0.1, 0.1, 0.15).translate(0, 0.03, 0.06), '#cbb791'),
    painted(new SphereGeometry(1, 9, 6).scale(0.085, 0.08, 0.2).translate(0, 0.01, -0.16), '#a08a6a'),
    painted(new SphereGeometry(1, 8, 5).scale(0.065, 0.06, 0.06).translate(0, 0.03, 0.22), '#4b3f34'),
    ...[-1, 1].map((s) => painted(new BoxGeometry(0.05, 0.015, 0.2).rotateY(s * 0.6).translate(s * 0.1, 0.05, 0.33), '#5d5145')),
  ])!;

const MOTH_PAINT = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 });

/** Textiles, big move down: the sirens, and moths jitter round the drying tower and settle on the cloth, eating holes in it. */
function Moths(p: EffectProps) {
  const { depth, magnitude, seed } = p;
  const n = particles(Math.round(14 + magnitude * 10), useCalm());
  const body = useRef<InstancedMesh>(null);
  const left = useRef<InstancedMesh>(null);
  const right = useRef<InstancedMesh>(null);
  const holes = useRef<InstancedMesh>(null);
  const geo = useMemo(() => ({ body: mothBody(), left: mothWing(-1), right: mothWing(1) }), []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  const [cx, cz] = postOffset([TEX.tower.at[0], TEX.tower.at[1]], depth);
  const half = TEX.tower.w / 2;
  const bites = useMemo(() => {
    const rng = createRng(seed + 29);
    return Array.from({ length: HOLES }, (_, i) => {
      const [side, s] = [i % 2, (i >> 1) % 3];
      return { side, strip: side * 3 + s, u: (s - 1) * 0.82 + (rng() - 0.5) * 0.3, y: 1.3 + rng() * 1.9, r: 0.12 + rng() * 0.1 };
    });
  }, [seed]);
  const moths = useMemo(() => {
    const rng = createRng(seed + 83);
    return Array.from({ length: n }, (_, i) => ({
      a: rng() * Math.PI * 2,
      r: 1.9 + rng() * 1.1,
      y: 1.4 + rng() * 3,
      speed: (0.35 + rng() * 0.35) * (i % 2 ? 1 : -1),
      k: rng() * 10,
      size: 0.75 + rng() * 0.35,
      // every third one sits by a hole, head up, a little askew
      hole: i % 3 === 0 ? (i / 3) % HOLES : -1,
      tilt: (rng() - 0.5) * 1.2,
    }));
  }, [n, seed]);
  const age = useAge();
  useFrame(({ clock }) => {
    const t = effectTime(clock.elapsedTime);
    const eaten = isCalm() ? 1 : Math.min(1, age(clock.elapsedTime) / 4);
    // the cloth moves by the clock, so what is on it does too; the first strip hangs out further, toward the line's roller
    const cloth = (y: number, strip: number) => half + clothSway(clock.elapsedTime, y, y + 2, strip) + (strip === 0 ? 0.1 : 0.02);
    moths.forEach((m, i) => {
      let flap: number;
      if (m.hole >= 0) {
        const { side, strip, u, y, r } = bites[m.hole];
        const [mu, my] = [u + r + 0.1, y + 0.1];
        const out = cloth(my, strip) + 0.06;
        // back to the camera, head up the cloth
        if (side) BASIS.makeBasis(Z_AXIS, X_AXIS, Y_AXIS);
        else BASIS.makeBasis(MINUS_X, Z_AXIS, Y_AXIS);
        BASIS.multiply(TURN.makeRotationY(m.tilt)).scale(SIZE.setScalar(m.size));
        BASIS.setPosition(cx + (side ? out : mu), my, cz + (side ? -mu : out));
        flap = 0.1 + Math.max(0, wobble(Math.sin(t * 1.3 + m.k)) - 0.8) * 1.5;
      } else {
        // never a smooth glide: small quick jerks on top of the circling
        const jerk = wobble(Math.sin(t * 5.3 + m.k) + Math.sin(t * 8.7 + m.k * 3) * 0.6);
        const a = m.a + t * m.speed + jerk * 0.05;
        const r = m.r + jerk * 0.16;
        dummy.position.set(cx + Math.cos(a) * r, m.y + wobble(Math.sin(t * 1.9 + m.k) * 0.4 + Math.sin(t * 7.1 + m.k * 2) * 0.12), cz + Math.sin(a) * r);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(-0.35, -a + (m.speed > 0 ? 0 : Math.PI) + jerk * 0.35, jerk * 0.2);
        dummy.scale.setScalar(m.size);
        dummy.updateMatrix();
        BASIS.copy(dummy.matrix);
        flap = 0.3 + wobble(Math.sin(t * 24 + m.k * 5)) * 0.55;
      }
      body.current?.setMatrixAt(i, BASIS);
      right.current?.setMatrixAt(i, WING.multiplyMatrices(BASIS, TURN.makeRotationZ(flap)));
      left.current?.setMatrixAt(i, WING.multiplyMatrices(BASIS, TURN.makeRotationZ(-flap)));
    });
    dummy.rotation.order = 'XYZ';
    dummy.rotation.set(0, 0, 0);
    bites.forEach(({ side, strip, u, y, r }, i) => {
      const s = r * Math.max(0.001, Math.min(1, eaten * 1.5 - (i / HOLES) * 0.5));
      const out = cloth(y, strip);
      dummy.position.set(cx + (side ? out : u), y, cz + (side ? -u : out));
      dummy.scale.set(side ? 0.05 : s, s * 1.2, side ? s : 0.05);
      dummy.updateMatrix();
      holes.current?.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [body.current, left.current, right.current, holes.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <instancedMesh key={`b${n}`} ref={body} args={[geo.body, MOTH_PAINT, n]} frustumCulled={false} />
      <instancedMesh key={`l${n}`} ref={left} args={[geo.left, MOTH_PAINT, n]} frustumCulled={false} />
      <instancedMesh key={`r${n}`} ref={right} args={[geo.right, MOTH_PAINT, n]} frustumCulled={false} />
      <instancedMesh ref={holes} args={[GEO.ball, mat('#4a3a30'), HOLES]} frustumCulled={false} />
    </>
  );
}

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);
const MINUS_X = new Vector3(-1, 0, 0);
const BASIS = new Matrix4();
const WING = new Matrix4();
const TURN = new Matrix4();
const SIZE = new Vector3();
