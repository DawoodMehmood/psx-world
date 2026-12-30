import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, Object3D, Quaternion, RingGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector3, type Group, type InstancedMesh, type Material, type Mesh } from 'three';
import { mergeBufferGeometries } from 'three-stdlib';
import type { Archetype, Doses, Fuel, Makes, Packs, Steel } from '../../config/companies';
import { createRng } from '../../engine/rng';
import type { EventType, MarketEvent } from '../../engine/types';
import { LOT_SIZE } from '../../config/layout';
import { Ball, Box, Cyl, GEO, mat, type Vec3 } from '../kit';
import { Static } from '../Static';
import { useMotion } from '../motion';
import { blink, effectTime, isCalm, particles, useCalm, wobble } from '../calm';
import { Fleet, paints, type ProductKind } from '../buildings/products';
import { cloths, RIBBON } from '../buildings/TextileMill';
import { painted } from '../buildings/glassRooms';
import { COIN, COIN_PAINT, NOTES } from '../buildings/money';
import { COOKING, PACK_PAINT, packShape } from '../buildings/packs';
import { BANK, FERT, FOOD, FUEL, OIL, PHARMA, POWER, REFINERY, SUGAR, TECH, TEX, yardSpots } from '../buildings/siteFootprints';
import { columnLayers, LAYERS, PYLON_H } from '../buildings/sitePlan';
import { eventPosts, postOffset, POST_BASE_R } from './posts';
import { Many } from '../movers';

/** Effects are placed in coordinates centered on the site; `size` is the site's side. */
type EffectProps = { magnitude: number; top: number; accent: string; seed: number; size: number; depth: number; archetype: Archetype; makes?: Makes; packs?: Packs; doses?: Doses; steel?: Steel; fuel?: Fuel; column?: number };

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
  bank: { BIG_UP: MoneyFountain, BIG_DOWN: NotesBlownAway },
  oil: { BIG_UP: Gusher, BIG_DOWN: SmokeColumn },
  tech: { BIG_UP: DroneShow, BIG_DOWN: ErrorWindows },
  power: { BIG_UP: Surge, BIG_DOWN: PowerCut },
  fertilizer: { BIG_UP: Beanstalk, BIG_DOWN: GasLeak },
  auto: { BIG_UP: SkyLoop, BIG_DOWN: Breakdown },
  textile: { BIG_UP: FlyingCarpets, BIG_DOWN: TornCloth },
  food: { BIG_UP: Popcorn, BIG_DOWN: BoilOver },
  pharma: { BIG_UP: CapsuleBurst, BIG_DOWN: PillSpill },
  steel: { BIG_UP: GirderTower, BIG_DOWN: MeltSpill },
  fuel: { BIG_UP: Balloons, BIG_DOWN: LooseHoses },
  sugar: { BIG_UP: Candyfloss, BIG_DOWN: Ants },
  refinery: { BIG_UP: StuntPlanes, BIG_DOWN: Leaks },
};

/**
 * Temporary effects for the company's active events (SPEC §10). Each one is
 * mounted while its event is active and sized by the event's magnitude.
 * HALT has no entry here: the plot draws barrier tape and freezes instead.
 */
export function EventEffects({ events, top, accent, depth, archetype, makes, packs, doses, steel, fuel, column }: { events: MarketEvent[]; top: number; accent: string; depth: number; archetype?: Archetype; makes?: Makes; packs?: Packs; doses?: Doses; steel?: Steel; fuel?: Fuel; column?: number }) {
  const size = Math.min(depth, LOT_SIZE);
  return (
    <>
      {events.map((e) => {
        const Effect = (archetype && SECTOR_EFFECTS[archetype]?.[e.type]) || EFFECTS[e.type];
        return Effect ? <Effect key={e.id} magnitude={e.magnitude} top={top} accent={accent} seed={e.startIndex} size={size} depth={depth} archetype={archetype ?? 'cement'} makes={makes} packs={packs} doses={doses} steel={steel} fuel={fuel} column={column} /> : null;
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
  return <Many ref={mesh} args={[GEO.box, material, count]} frustumCulled={false} />;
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
        <Static moving>
          <Cyl r={0.06} h={2.2} color="#7a7a7a" low />
          <Box size={[0.4, 0.14, 0.4]} at={[0, 2.2, 0]} color="#3a3a3a" />
        </Static>
        <mesh geometry={GEO.ball} material={lamp} position={[0, 2.5, 0]} scale={0.22} />
        <group ref={beams} position={[0, 2.5, 0]}>
          <Static moving>
            <Box size={[1.6, 0.05, 0.2]} at={[0.9, 0, 0]} color="#ff6a4a" glow={1.2} shadow={false} />
            <Box size={[1.6, 0.05, 0.2]} at={[-0.9, 0, 0]} color="#ff6a4a" glow={1.2} shadow={false} />
          </Static>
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
      <Static moving>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return <Box key={i} size={[0.22, 0.22, 0.22]} at={[Math.cos(a) * 1.3, 0.1, Math.sin(a) * 1.3]} rot={[0.7, a, 0.7]} color="#fff2b0" glow={1} shadow={false} />;
        })}
      </Static>
    </group>
  );
}

/** New 20-day low: a small rain cloud hangs over the plot. */
function RainCloud({ top, at = [0, 0] }: EffectProps & { at?: [number, number] }) {
  const n = particles(10, useCalm());
  const drops = useRef<InstancedMesh>(null);
  useFrame(({ clock }) => {
    if (!drops.current) return;
    for (let i = 0; i < n; i++) {
      const p = (effectTime(clock.elapsedTime) * 0.9 + i * 0.37) % 1;
      dummy.position.set(((i * 37) % 13) / 6.5 - 1, -0.5 - p * 2.4, ((i * 53) % 11) / 5.5 - 1);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.04, 0.22, 0.04);
      dummy.updateMatrix();
      drops.current.setMatrixAt(i, dummy.matrix);
    }
    drops.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[at[0], top + 1.4, at[1]]}>
      {/* its own merge: joining the plot's would redo the whole plot whenever a cloud comes or goes */}
      <Static moving>
        <Ball r={0.8} at={[0, 0, 0]} color="#9aa3ad" />
        <Ball r={0.6} at={[0.8, -0.1, 0.2]} color="#a9b1ba" />
        <Ball r={0.55} at={[-0.8, -0.1, -0.1]} color="#8f98a2" />
      </Static>
      <Many key={n} ref={drops} args={[GEO.box, mat('#6fa8dc'), n]} frustumCulled={false} />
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

/** A banknote of size 1: thin, twice as long as wide. */
const NOTE = new BoxGeometry(0.5, 0.02, 0.26);

/** Banknotes by the dozen, each placed every frame by `fly`. */
function Notes({ count, fly }: { count: number; fly: (i: number, seconds: number, o: Object3D) => void }) {
  const mesh = useRef<InstancedMesh>(null);
  const material = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.85, emissive: '#444444', emissiveIntensity: 0.4 }), []);
  useLayoutEffect(() => {
    const c = new Color();
    for (let i = 0; i < count; i++) mesh.current?.setColorAt(i, c.set(NOTES[i % NOTES.length]));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    material.needsUpdate = true;
  }, [count, material]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = effectTime(clock.elapsedTime);
    for (let i = 0; i < count; i++) {
      fly(i, t, dummy);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return <Many ref={mesh} args={[NOTE, material, count]} frustumCulled={false} />;
}

/** Banks, big move up: a fountain of gold coins out of the head office's roof, and banknotes fluttering down all round. */
function MoneyFountain({ magnitude, top, seed, size, depth }: EffectProps) {
  const calm = useCalm();
  const n = particles(Math.round(26 + magnitude * 30), calm);
  const coins = useRef<InstancedMesh>(null);
  const [hx, hz] = postOffset([BANK.hq.at[0], BANK.hq.at[1]], depth);
  const spots = useMemo(() => {
    const rng = createRng(seed + 61);
    return Array.from({ length: Math.max(n, 60) }, () => ({ a: rng() * Math.PI * 2, r: 1.2 + rng() * 3.2, phase: rng(), up: 0.7 + rng() * 0.5, x: (rng() - 0.5) * (size - 2), z: (rng() - 0.5) * (size - 2) }));
  }, [n, seed, size]);
  useFrame(({ clock }) => {
    const m = coins.current;
    if (!m) return;
    const t = effectTime(clock.elapsedTime);
    for (let i = 0; i < n; i++) {
      const { a, r, phase, up } = spots[i];
      const p = (t * 0.42 + phase) % 1;
      // up out of the roof, over, and down to the ground
      const y = top - 0.8 + Math.sin(Math.min(1, p / 0.7) * Math.PI) * (1.6 + magnitude * 1.8) * up - Math.max(0, p - 0.35) ** 2 * 2.37 * (top - 0.8);
      dummy.position.set(hx + Math.cos(a) * r * p * 1.5, Math.max(0.1, y), hz + Math.sin(a) * r * p * 1.5);
      dummy.rotation.set(wobble(t * 5) + i, i * 1.7, 0);
      dummy.scale.setScalar(p > 0.97 ? 0.0001 : 0.24);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Many ref={coins} args={[COIN, COIN_PAINT, n]} frustumCulled={false} />
      <Notes
        count={particles(Math.round(16 + magnitude * 18), calm)}
        fly={(i, t, o) => {
          const { x, z, phase } = spots[i];
          const p = (t * 0.13 + phase) % 1;
          const sway = Math.sin(t * 1.8 + i * 1.9);
          o.position.set(x + wobble(sway) * 0.7, (top + 1.5) * (1 - p) + 0.2, z + wobble(Math.cos(t * 1.4 + i)) * 0.4);
          o.rotation.set(wobble(sway) * 0.7, i + t * 0.5, wobble(sway) * 0.5);
          o.scale.setScalar(p > 0.98 ? 0.0001 : 1);
        }}
      />
    </>
  );
}

/** Banks, big move down: the siren, and a gust that carries banknotes off across the site. */
function NotesBlownAway(p: EffectProps) {
  const { magnitude, seed, size, depth } = p;
  const calm = useCalm();
  const n = particles(Math.round(22 + magnitude * 26), calm);
  const spots = useMemo(() => {
    const rng = createRng(seed + 67);
    return Array.from({ length: n }, () => ({ z: (rng() - 0.5) * (depth - 1.5), phase: rng(), lift: 0.5 + rng() * 2.6, pace: 0.8 + rng() * 0.5 }));
  }, [n, seed, depth]);
  return (
    <>
      <Alarm {...p} smoke={false} />
      <Notes
        count={n}
        fly={(i, t, o) => {
          const { z, phase, lift, pace } = spots[i];
          const f = (t * 0.2 * pace + phase) % 1;
          // up from the ground, over and over, and away toward the street
          o.position.set((f - 0.5) * (size + 3), 0.3 + lift * Math.sin(Math.min(1, f * 1.3) * Math.PI * 0.6) + wobble(Math.sin(t * 3 + i)) * 0.25, z + wobble(Math.sin(t * 1.1 + i * 2)) * 0.8);
          o.rotation.set(wobble(t * 3) + i, i * 2.2, wobble(t * 4) + i);
          o.scale.setScalar(Math.min(1, f * 8, (1 - f) * 8) + 0.0001);
        }}
      />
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

/** An error message as a window on a screen, 1.5 wide and standing on y = 0: a red bar, a cross, and lines nobody reads. */
const ERROR_WINDOW = painted([
  [GEO.box, [1.56, 1.06, 0.05], [0, 0.5, -0.01], '#3a4148'],
  [GEO.box, [1.5, 1.0, 0.06], [0, 0.5, 0], '#f4f5f3'],
  [GEO.box, [1.5, 0.22, 0.07], [0, 0.89, 0], '#e0443a'],
  [GEO.box, [0.12, 0.12, 0.08], [0.64, 0.89, 0], '#ffffff'],
  [GEO.cylLow, [0.17, 0.08, 0.17], [-0.5, 0.52, 0], '#f4f5f3'],
  [GEO.box, [0.09, 0.4, 0.08], [-0.48, 0.52, 0], '#e0443a'],
  [GEO.box, [0.09, 0.09, 0.08], [-0.48, 0.23, 0], '#e0443a'],
  [GEO.box, [0.75, 0.07, 0.08], [0.18, 0.62, 0], '#9aa3a8'],
  [GEO.box, [0.55, 0.07, 0.08], [0.08, 0.48, 0], '#9aa3a8'],
  [GEO.box, [0.42, 0.17, 0.08], [0.4, 0.19, 0], '#c3cacd'],
]);

/** Tech, big move down: the sirens, part of the lights go dark, and error windows open over the campus one after another. */
function ErrorWindows(p: EffectProps) {
  useBlackout();
  const { magnitude, seed, size, depth } = p;
  const mesh = useRef<InstancedMesh>(null);
  const n = particles(Math.round(6 + magnitude * 6), useCalm());
  const spots = useMemo(() => {
    const rng = createRng(seed + 71);
    return Array.from({ length: n }, (_, i) => ({ x: (((i * 0.618 + rng() * 0.15) % 1) - 0.5) * (size - 3), z: (((i * 0.755 + rng() * 0.15) % 1) - 0.5) * (depth - 2), y: 2.2 + rng() * 2.4 }));
  }, [n, seed, size, depth]);
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = effectTime(clock.elapsedTime);
    spots.forEach(({ x, y, z }, i) => {
      const f = isCalm() ? 0.5 : (t * 0.16 + i / n) % 1;
      // it snaps open, stays, and snaps shut
      const open = Math.min(1, f * 14, (1 - f) * 14);
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.set(Math.max(open, 0.0001), Math.max(open, 0.0001), 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <Many ref={mesh} args={[ERROR_WINDOW, PACK_PAINT, n]} frustumCulled={false} />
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
        <Many ref={vine} args={[GEO.blob, mat('#3f9a3a'), VINE_STEPS]} frustumCulled={false} castShadow />
        <Many ref={leaves} args={[GEO.blob, mat('#7cc647'), LEAVES]} frustumCulled={false} />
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
      <Many ref={mesh} args={[GEO.box, material, arcs * ARC_STEPS]} frustumCulled={false} />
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
        <Many ref={road} args={[GEO.box, mat('#4a4f57'), ROAD]} frustumCulled={false} castShadow />
        <Many ref={kerbs} args={[GEO.box, mat('#ffffff'), ROAD * 2]} frustumCulled={false} />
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
      <Many ref={hazards} args={[GEO.box, lights, spots.length * 2]} frustumCulled={false} />
      <Many key={n} ref={steam} args={[GEO.ball, mat('#eceff0', 0.12), n]} frustumCulled={false} />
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
      <Many key={`c${n}`} ref={cloth} args={[GEO.box, mat('#ffffff'), n * WEAVE]} frustumCulled={false} castShadow />
      <Many key={`b${n}`} ref={border} args={[GEO.box, mat('#ffffff'), n * WEAVE]} frustumCulled={false} />
      <Many key={`r${n}`} ref={riders} args={[GEO.cylLow, mat('#ffffff'), n]} frustumCulled={false} />
      <Many key={`h${n}`} ref={heads} args={[GEO.ball, mat('#c98d62'), n]} frustumCulled={false} />
      <Fireworks {...p} top={top + 1} palette={colors} />
    </>
  );
}

const FOLDS = 14;
/** Where loose thread ends up in a tangle: between the bales and the rolls, on the bales, on the rolls. */
const TANGLES: Vec3[] = [
  [5.55, 0.2, 5.0],
  [3.4, 0.62, 5.1],
  [7.6, 0.95, 5.2],
];

/** A thread that blows off the tower and ends in a scribble of loops. */
function looseThread([x, y, z]: Vec3, from: Vec3, rng: () => number): TubeGeometry {
  const points = [new Vector3(...from)];
  for (const k of [0.3, 0.6, 0.85]) points.push(new Vector3(from[0] + (x - from[0]) * k, from[1] + (y - from[1]) * k ** 0.6 + (rng() - 0.5) * 0.5, from[2] + (z - from[2]) * k + (rng() - 0.5) * 0.5));
  for (let i = 0; i < 26; i++) {
    const [a, r] = [i * 1.25 + rng() * 0.7, 0.2 + rng() * 0.32];
    points.push(new Vector3(x + Math.cos(a) * r, y + rng() * 0.22, z + Math.sin(a) * r));
  }
  return new TubeGeometry(new CatmullRomCurve3(points), 150, 0.026, 4);
}

/** Textiles, big move down: the sirens, and the cloth on the drying tower rips. Lengths of it blow away over the yard and loose thread tangles below. */
function TornCloth(p: EffectProps) {
  const { depth, magnitude, seed, accent, top } = p;
  const motion = useMotion();
  const n = particles(Math.round(4 + magnitude * 4), useCalm());
  const [ox, oz] = postOffset([0, 0], depth);
  const colors = useMemo(() => cloths(accent), [accent]);
  const threads = useMemo(() => {
    const rng = createRng(seed + 29);
    const edge = TEX.tower.at[1] + TEX.tower.w / 2 + 0.1;
    return TANGLES.map((to, i) => looseThread(to, [TEX.tower.at[0] - 1.1, 1.5 + i * 0.5, edge], rng));
  }, [seed]);
  useEffect(() => () => threads.forEach((g) => g.dispose()), [threads]);
  const lengths = useMemo(() => {
    const rng = createRng(seed + 83);
    return Array.from({ length: n }, (_, i) => ({
      start: i / n,
      far: 7 + rng() * 3,
      toward: 0.8 + rng() * 3.2,
      high: 0.55 + rng() * 0.3,
      wide: 0.5 + rng() * 0.2,
      k: rng() * 10,
      turn: rng() * 0.8 - 0.4,
    }));
  }, [n, seed]);
  // one ribbon of flat folds per length, four corners to a fold so that each can have its own color
  const ribbon = useMemo(() => {
    const g = new BufferGeometry();
    const paint: number[] = [];
    const index: number[] = [];
    const c = new Color();
    lengths.forEach((_, i) => {
      for (let f = 0; f < FOLDS; f++) {
        c.set(i % 2 && f % 4 > 1 ? '#fff3cf' : colors[(i * 2 + 1) % 7]);
        for (let k = 0; k < 4; k++) paint.push(c.r, c.g, c.b);
        const v = (i * FOLDS + f) * 4;
        index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
      }
    });
    g.setAttribute('position', new BufferAttribute(new Float32Array(paint.length), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(paint), 3));
    g.setIndex(index);
    return g;
  }, [lengths, colors]);
  useEffect(() => () => ribbon.dispose(), [ribbon]);
  useEffect(
    () => () => {
      motion.torn = 0;
    },
    [motion],
  );
  const age = useAge();
  useFrame(({ clock }) => {
    const since = age(clock.elapsedTime);
    motion.torn = isCalm() ? 1 : Math.min(1, since / 1.2);
    const t = effectTime(since);
    const at = ribbon.attributes.position as BufferAttribute;
    lengths.forEach((l, i) => {
      // one after another as the tower rips, then round again; in calm mode all are already on their way
      const life = t / 6 + (isCalm() ? l.start : -l.start);
      const q = Math.max(0, life) % 1;
      const grow = Math.min(1, q * 8) * Math.min(1, (1 - q) * 6);
      // the front leads, the rest follows along the same path in ripples
      const edge = (f: number): [Vec3, Vec3] => {
        const back = f / FOLDS;
        const s = Math.max(0, q - back * 0.3 * grow);
        const x = TEX.tower.at[0] - 0.6 - l.far * s;
        const y = Math.max(0.5, top * l.high * (1 - s * s * 0.55) + wobble(Math.sin(t * 1.7 + l.k)) * 0.3 + wobble(Math.sin(t * 4.5 - back * 7 + l.k)) * 0.24);
        const z = TEX.tower.at[1] + TEX.tower.w / 2 + 0.4 + l.toward * s + wobble(Math.sin(t * 2.3 - back * 3 + l.k)) * 0.3;
        // it lies across the wind, twisting along its length, and is ragged at the torn end
        const roll = 0.45 + l.turn + wobble(Math.sin(t * 2 - back * 2.6 + l.k)) * 0.6;
        const half = (l.wide / 2) * grow * (f === 0 ? 0.25 : f === 1 ? 0.75 : f === FOLDS ? 0.6 : 1);
        const [dy, dz] = [Math.sin(roll) * half, Math.cos(roll) * half];
        return [[x, y + dy, z - dz], [x, y - dy, z + dz]];
      };
      let [a, b] = edge(0);
      for (let f = 0; f < FOLDS; f++) {
        const [c, d] = edge(f + 1);
        const v = (i * FOLDS + f) * 4;
        at.setXYZ(v, ...a);
        at.setXYZ(v + 1, ...b);
        at.setXYZ(v + 2, ...c);
        at.setXYZ(v + 3, ...d);
        [a, b] = [c, d];
      }
    });
    at.needsUpdate = true;
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <group position={[ox, 0, oz]}>
        <mesh geometry={ribbon} material={RIBBON} frustumCulled={false} castShadow />
        {threads.map((g, i) => (
          <mesh key={i} geometry={g} material={mat(colors[[0, 2, 5][i]])} />
        ))}
      </group>
    </>
  );
}

/** One piece of popcorn: a few white puffs round a yellow heart. */
function kernel(): BufferGeometry {
  const c = new Color();
  const parts = (
    [
      [0, 0.02, 0, 0.62, '#fffaf0'],
      [0.5, 0.25, 0.1, 0.5, '#fff3d4'],
      [-0.42, 0.3, 0.25, 0.52, '#ffffff'],
      [0.05, 0.35, -0.48, 0.5, '#fff6e2'],
      [0.05, -0.45, 0.1, 0.4, '#f0b93a'],
    ] as const
  ).map(([x, y, z, r, color]) => {
    const g = GEO.blob.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.scale(r, r, r).translate(x, y, z);
    c.set(color);
    g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat()), 3));
    return g;
  });
  const g = mergeBufferGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return g;
}

/** Food, big move up: popcorn bursts out of the pots, bounces round the yard and lies there a moment before it goes. */
function Popcorn(p: EffectProps) {
  const { magnitude, seed, depth, top } = p;
  const n = particles(Math.round(60 + magnitude * 70), useCalm());
  const mesh = useRef<InstancedMesh>(null);
  const shape = useMemo(kernel, []);
  useEffect(() => () => shape.dispose(), [shape]);
  const pops = useMemo(() => {
    const rng = createRng(seed + 57);
    return Array.from({ length: n }, (_, i) => ({ pot: i % 3, start: (i + rng() * 0.8) / n, a: rng() * Math.PI * 2, far: 0.6 + rng() * 3.6, high: 2.4 + rng() * (2 + magnitude * 2.2), size: 0.13 + rng() * 0.09, spin: 2 + rng() * 6 }));
  }, [n, seed, magnitude]);
  const age = useAge();
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = effectTime(age(clock.elapsedTime));
    pops.forEach(({ pot, start, a, far, high, size, spin }, i) => {
      const life = t / 3.4 - start;
      const q = isCalm() ? (t / 3.4 + start) % 1 : life < 0 ? 0 : life % 1;
      const [px, pz] = postOffset([FOOD.pots.x[pot], FOOD.pots.z], depth);
      // up and over in the first part, one small bounce, then still
      const f = Math.min(1, q / 0.5);
      const hop = Math.max(0, Math.min(1, (q - 0.5) / 0.16));
      const y = q < 0.5 ? 0.8 + 4 * high * f * (1 - f) - 0.68 * f * f : 0.12 + 4 * 0.35 * hop * (1 - hop);
      // never past the edge of the site
      const x = Math.max(-LOT_SIZE / 2 + 0.2, px + Math.cos(a) * far * (f + hop * 0.12));
      const z = Math.max(-depth / 2 + 0.2, Math.min(depth / 2 - 0.2, pz + Math.sin(a) * far * 0.7 * (f + hop * 0.12)));
      const grow = Math.min(1, q * 14) * Math.min(1, (1 - q) * 7);
      dummy.position.set(x, y, z);
      dummy.rotation.set(spin * f + i, spin * f * 0.7, i);
      dummy.scale.setScalar(Math.max(0.0001, size * grow));
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    dummy.rotation.set(0, 0, 0);
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Many key={n} ref={mesh} args={[shape, PACK_PAINT, n]} frustumCulled={false} castShadow />
      <Fireworks {...p} top={top + 0.4} palette={POPCORN_COLORS} />
    </>
  );
}
const POPCORN_COLORS = ['#fffaf0', '#ffd23f', '#ffe9a8', '#e8463a'];

const FROTH = 27;
/** The spill, as rounds that run into each other: [x, z, radius, when it starts]. */
const SPILL: [number, number, number, number][] = [
  [1.0, 3.9, 0.85, 0],
  [2.05, 3.95, 0.95, 0.1],
  [3.1, 3.9, 0.9, 0.05],
  [1.5, 4.35, 0.75, 0.35],
  [2.75, 4.4, 0.8, 0.4],
  [4.1, 4.15, 0.75, 0.45],
  [5.0, 4.3, 0.6, 0.65],
  [0.75, 4.55, 0.5, 0.6],
];

/** Food, big move down: the sirens, and the pots boil over. Froth climbs out of them and runs across the yard. */
function BoilOver(p: EffectProps) {
  const { depth, magnitude, seed, packs = 'milk' } = p;
  const froth = useRef<InstancedMesh>(null);
  const spill = useRef<InstancedMesh>(null);
  const [ox, oz] = postOffset([0, 0], depth);
  const color = COOKING[packs];
  const blobs = useMemo(() => {
    const rng = createRng(seed + 31);
    return Array.from({ length: FROTH }, (_, i) => ({ pot: i % 3, a: rng() * Math.PI * 2, r: 0.1 + rng() * 0.34, size: 0.13 + rng() * 0.12, k: rng() * 10, down: i % 9 > 4 }));
  }, [seed]);
  const age = useAge();
  useFrame(({ clock }) => {
    const since = age(clock.elapsedTime);
    const t = effectTime(since);
    const over = isCalm() ? 1 : Math.min(1, since / 2.5);
    blobs.forEach(({ pot, a, r, size, k, down }, i) => {
      const { x, z, r: rim } = FOOD.pots;
      const run = (t * 0.45 + k) % 1;
      if (down) {
        // down the side, toward the camera
        const side = 0.1 + (a / (Math.PI * 2)) * 1.4;
        dummy.position.set(x[pot] + Math.cos(side) * (rim + 0.02), 0.74 - run * 0.68, z + Math.sin(side) * (rim + 0.02));
        dummy.scale.setScalar(over * size * 0.8);
      } else {
        const swell = 1 + wobble(Math.sin(t * 5 + k)) * 0.25;
        dummy.position.set(x[pot] + Math.cos(a) * r, 0.78 + over * (0.44 - r) * 0.5, z + Math.sin(a) * r);
        dummy.scale.setScalar(Math.max(0.0001, over * size * 1.35 * swell));
      }
      dummy.rotation.set(0, k, 0);
      dummy.updateMatrix();
      froth.current?.setMatrixAt(i, dummy.matrix);
    });
    dummy.rotation.set(0, 0, 0);
    const reach = isCalm() ? 1 : Math.min(1, since / 6);
    SPILL.forEach(([x, z, r, start], i) => {
      const grown = Math.max(0, Math.min(1, (reach - start) / 0.4));
      dummy.position.set(x, 0.05 + i * 0.002, z);
      dummy.scale.set(Math.max(0.0001, r * (0.8 + magnitude * 0.3) * grown), 0.03, Math.max(0.0001, r * 0.85 * grown));
      dummy.updateMatrix();
      spill.current?.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [froth.current, spill.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <group position={[ox, 0, oz]}>
        <Many ref={froth} args={[GEO.ball, mat(color), FROTH]} frustumCulled={false} castShadow />
        <Many ref={spill} args={[GEO.cyl, mat(color), SPILL.length]} frustumCulled={false} receiveShadow />
      </group>
    </>
  );
}

/** Half a capsule, its flat end at the origin and its round end up. */
function halfCapsule(): BufferGeometry {
  const parts = [GEO.cyl.clone().translate(0, 0.5, 0), GEO.dome.clone().translate(0, 1, 0)].map((g) => (g.index ? g.toNonIndexed() : g));
  const shape = mergeBufferGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return shape;
}

const HALF = new MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.6 });
const CAPSULE_COLORS = ['#f0629a', '#2cc4ae', '#f7b52c', '#5b8def', '#ff6b4a'];
const BEADS = 9;
/** Seconds from one launch of a capsule to its next, and the share of it when it opens. */
const LAUNCH = 3.6;
const OPENS = 0.42;

/** Pharmaceuticals, big move up: giant capsules shoot out of the tower, turn over and pull apart in the air, and colored beads fall out of them. */
function CapsuleBurst(p: EffectProps) {
  const { magnitude, seed, depth, accent, top } = p;
  const n = particles(Math.round(6 + magnitude * 7), useCalm());
  const halves = useRef<(InstancedMesh | null)[]>([]);
  const beads = useRef<InstancedMesh>(null);
  const shape = useMemo(halfCapsule, []);
  useEffect(() => () => shape.dispose(), [shape]);
  const shots = useMemo(() => {
    const rng = createRng(seed + 83);
    return Array.from({ length: n }, (_, i) => ({ start: (i + rng() * 0.6) / n, a: rng() * Math.PI * 2, far: 1 + rng() * 3, high: 2.2 + rng() * (1.4 + magnitude * 1.8), turn: rng() * Math.PI * 2, lean: 0.5 + rng() * 0.8, size: 0.2 + rng() * 0.08 }));
  }, [n, seed, magnitude]);
  useLayoutEffect(() => {
    const c = new Color();
    for (let i = 0; i < n; i++) {
      halves.current[0]?.setColorAt(i, c.set(i % 2 ? accent : CAPSULE_COLORS[i % CAPSULE_COLORS.length]));
      halves.current[1]?.setColorAt(i, c.set('#ffffff'));
      for (let b = 0; b < BEADS; b++) beads.current?.setColorAt(i * BEADS + b, c.set(CAPSULE_COLORS[(i + b) % CAPSULE_COLORS.length]));
    }
    for (const m of [...halves.current, beads.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
  }, [n, accent]);
  const age = useAge();
  const axis = useMemo(() => new Vector3(), []);
  useFrame(({ clock }) => {
    const t = effectTime(age(clock.elapsedTime));
    const [px, pz] = postOffset([PHARMA.tower.at[0], PHARMA.tower.at[1]], depth);
    const from = top - 1.4;
    shots.forEach(({ start, a, far, high, turn, lean, size }, i) => {
      const life = t / LAUNCH - start;
      const q = isCalm() ? (t / LAUNCH + start) % 1 : life < 0 ? 0 : life % 1;
      const rise = Math.min(1, q / OPENS);
      const fall = Math.max(0, (q - OPENS) / (1 - OPENS));
      const ease = 1 - (1 - rise) ** 2;
      const x = px + Math.cos(a) * far * ease;
      const z = pz + Math.sin(a) * far * ease;
      const y = from + high * ease;
      const spin = turn + wobble(1) * (1 - ease) * 5;
      const grow = q <= 0 ? 0.0001 : Math.min(1, q * 12) * Math.min(1, (1 - q) * 5) * size;
      for (const side of [0, 1]) {
        dummy.rotation.set(lean, spin, 0);
        axis.set(0, side ? -1 : 1, 0).applyEuler(dummy.rotation);
        const apart = fall * 1.1;
        dummy.position.set(x + axis.x * apart, y + axis.y * apart - fall * fall * 2.6, z + axis.z * apart);
        if (side) dummy.rotateX(Math.PI);
        dummy.scale.set(grow, grow * 1.15, grow);
        dummy.updateMatrix();
        halves.current[side]?.setMatrixAt(i, dummy.matrix);
      }
      for (let b = 0; b < BEADS; b++) {
        const ba = b * 2.4 + turn;
        const out = fall * (0.5 + (b % 3) * 0.45);
        dummy.position.set(x + Math.cos(ba) * out, y + fall * (0.9 + (b % 4) * 0.3) - fall * fall * 5, z + Math.sin(ba) * out);
        dummy.rotation.set(0, ba, 0);
        dummy.scale.setScalar(fall <= 0 ? 0.0001 : 0.1 * Math.min(1, (1 - fall) * 4));
        dummy.updateMatrix();
        beads.current?.setMatrixAt(i * BEADS + b, dummy.matrix);
      }
    });
    dummy.rotation.set(0, 0, 0);
    for (const m of [...halves.current, beads.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {[0, 1].map((side) => (
        <Many
          key={`${side}${n}`}
          ref={(el) => {
            halves.current[side] = el;
          }}
          args={[shape, HALF, n]}
          frustumCulled={false}
          castShadow
        />
      ))}
      <Many key={`b${n}`} ref={beads} args={[GEO.blob, HALF, n * BEADS]} frustumCulled={false} />
      <Fireworks {...p} top={top + 0.4} palette={[...CAPSULE_COLORS, '#ffffff']} />
    </>
  );
}

/** Pharmaceuticals, big move down: the sirens, and the tower's chute bursts. Pills pour out over the yard, bounce and lie there. */
function PillSpill(p: EffectProps) {
  const { depth, magnitude, seed, accent } = p;
  const calm = useCalm();
  const n = particles(Math.round(110 + magnitude * 90), calm);
  const mesh = useRef<InstancedMesh>(null);
  const shape = useMemo(() => packShape('loose', accent), [accent]);
  useEffect(() => () => shape.dispose(), [shape]);
  const pills = useMemo(() => {
    const rng = createRng(seed + 41);
    return Array.from({ length: n }, (_, i) => ({ start: (i / n) * 3.2, a: 0.02 + rng() * (Math.PI - 0.04), far: 0.7 + Math.sqrt(rng()) * 4.4, turn: rng() * Math.PI * 2, size: 1.5 + rng() * 0.6, lift: rng() * 0.05 }));
  }, [n, seed]);
  const age = useAge();
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = age(clock.elapsedTime);
    const [ox, oz] = postOffset([PHARMA.tower.at[0], PHARMA.tower.at[1] + 0.9], depth);
    pills.forEach(({ start, a, far, turn, size, lift }, i) => {
      const f = isCalm() ? 1 : Math.max(0, Math.min(1, (t - start) / (0.7 + far * 0.25)));
      const run = 1 - (1 - f) ** 2;
      // out in a fan toward the camera, wider than it is deep, and never off the site
      const x = Math.max(-LOT_SIZE / 2 + 0.25, Math.min(LOT_SIZE / 2 - 2.8, ox + Math.cos(a) * far * 1.35 * run));
      const z = Math.min(depth / 2 - 0.25, oz + Math.sin(a) * far * 0.72 * run);
      dummy.position.set(x, 0.03 + lift + 0.7 * (1 - f) ** 2 * (f > 0 ? 1 : 0) + Math.abs(Math.sin(f * Math.PI * 3)) * 0.22 * (1 - f), z);
      dummy.rotation.set(0, turn + run * 6, (1 - f) * 7);
      dummy.scale.setScalar(f > 0 ? size : 0.0001);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    dummy.rotation.set(0, 0, 0);
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <Many key={`${n}${accent}`} ref={mesh} args={[shape, PACK_PAINT, n]} frustumCulled={false} receiveShadow />
    </>
  );
}

/** Levels of the girder tower, and seconds it takes to go up and from one building of it to the next. */
const STOREYS = 5;
const ASSEMBLY = 3.4;
const TOWER_CYCLE = 9;
const SPARK_COLORS = ['#ffd45a', '#ffa22e', '#ff6a1f', '#ffffff'];

/** Steel, big move up: girders fly in red hot from all around, lock together into a tower over the mill and cool to the company's color; golden sparks. */
function GirderTower(p: EffectProps) {
  const { magnitude, seed, accent, top } = p;
  const mesh = useRef<InstancedMesh>(null);
  const height = top + 1.2 + magnitude * 2;
  const girders = useMemo(() => {
    const rng = createRng(seed + 57);
    const half = (f: number) => 0.14 + 2.7 * (1 - f) ** 1.9;
    const corner = (level: number, k: number): Vector3 => {
      const f = level / STOREYS;
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      return new Vector3(Math.cos(a) * Math.SQRT2 * half(f), f * height, Math.sin(a) * Math.SQRT2 * half(f));
    };
    const ends: [Vector3, Vector3, number][] = [];
    for (let level = 0; level < STOREYS; level++) {
      for (let k = 0; k < 4; k++) ends.push([corner(level, k), corner(level + 1, k), 0.2]);
      if (level < STOREYS - 1) for (let k = 0; k < 4; k++) ends.push([corner(level + 1, k), corner(level + 1, k + 1), 0.14]);
      if (level > 0 && level < 4) for (let k = 0; k < 4; k++) ends.push([corner(level, k), corner(level + 1, k + 1), 0.09]);
    }
    const along = new Vector3(0, 1, 0);
    return ends.map(([a, b, thick], i) => {
      const from = rng() * Math.PI * 2;
      return {
        at: a.clone().add(b).multiplyScalar(0.5),
        turn: new Quaternion().setFromUnitVectors(along, b.clone().sub(a).normalize()),
        size: new Vector3(thick, a.distanceTo(b) + thick * 0.6, thick),
        start: (i / ends.length) * ASSEMBLY,
        from: new Vector3(Math.cos(from) * (5 + rng() * 3), 3 + rng() * 6, Math.sin(from) * (5 + rng() * 3)),
        spin: new Quaternion().setFromAxisAngle(new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(), 2 + rng() * 2),
      };
    });
  }, [seed, height]);
  const [hot, cold, shade] = useMemo(() => [new Color('#ff9a30'), new Color(accent), new Color()], [accent]);
  const age = useAge();
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const t = isCalm() ? TOWER_CYCLE * 0.7 : age(clock.elapsedTime) % TOWER_CYCLE;
    const gone = Math.max(0, (t - TOWER_CYCLE + 0.7) / 0.7);
    girders.forEach(({ at, turn, size, start, from, spin }, i) => {
      const f = Math.max(0, Math.min(1, (t - start) / 1.1));
      const ease = 1 - (1 - f) ** 3;
      dummy.position.lerpVectors(from, at, ease);
      dummy.quaternion.copy(spin).slerp(IDENTITY, ease).premultiply(turn);
      dummy.scale.copy(size).multiplyScalar(f <= 0 ? 0.0001 : Math.min(1, f * 5) * (1 - gone) + 0.0001);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, shade.lerpColors(hot, cold, Math.max(0, Math.min(1, (t - start - 1) / 1.3))));
    });
    dummy.rotation.set(0, 0, 0);
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <Many key={girders.length} ref={mesh} args={[GEO.box, GIRDER, girders.length]} frustumCulled={false} castShadow />
      <Fireworks {...p} top={height - 0.6} palette={SPARK_COLORS} />
    </>
  );
}
const IDENTITY = new Quaternion();
const GIRDER = new MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.6 });

/** The melt on the ground, as rounds that run into each other: [x, z, radius, when it starts]. */
const MELT: [number, number, number, number][] = [
  [4.4, 2.9, 0.62, 0],
  [3.7, 3.15, 0.72, 0.08],
  [5.6, 3.15, 0.72, 0.1],
  [4.4, 4.2, 0.85, 0.22],
  [2.75, 4.15, 0.72, 0.3],
  [5.75, 4.4, 0.8, 0.34],
  [7.05, 4.45, 0.72, 0.48],
  [1.3, 4.5, 0.55, 0.55],
  [8.2, 4.4, 0.5, 0.62],
];
const MELT_RIM = new MeshBasicMaterial({ color: '#d8431c', toneMapped: false });
const MELT_CORE = new MeshBasicMaterial({ color: '#ffb23a', toneMapped: false });
const SPITS = 26;

/** Steel, big move down: the sirens, and the melt breaks out of the caster. It runs glowing across the yard, spitting and steaming. */
function MeltSpill(p: EffectProps) {
  const { depth, magnitude, seed } = p;
  const rim = useRef<InstancedMesh>(null);
  const core = useRef<InstancedMesh>(null);
  const spits = useRef<InstancedMesh>(null);
  const steam = useRef<InstancedMesh>(null);
  const calm = useCalm();
  const n = particles(SPITS, calm);
  const [ox, oz] = postOffset([0, 0], depth);
  const drops = useMemo(() => {
    const rng = createRng(seed + 71);
    return Array.from({ length: n }, (_, i) => ({ pool: MELT[i % MELT.length], a: rng() * Math.PI * 2, r: rng() * 0.5, high: 0.5 + rng() * 0.9, k: rng() * 10 }));
  }, [seed, n]);
  const age = useAge();
  useFrame(({ clock }) => {
    const since = age(clock.elapsedTime);
    const t = effectTime(since);
    const reach = isCalm() ? 1 : Math.min(1, since / 5);
    const grown = (start: number) => Math.max(0, Math.min(1, (reach - start) / 0.35));
    MELT.forEach(([x, z, r, start], i) => {
      const size = r * (0.8 + magnitude * 0.3) * grown(start);
      const swell = 1 + wobble(Math.sin(t * 1.6 + i * 1.9)) * 0.05;
      dummy.rotation.set(0, i, 0);
      dummy.position.set(x, 0.065, z);
      dummy.scale.set(Math.max(0.0001, size), 0.03, Math.max(0.0001, size * 0.85));
      dummy.updateMatrix();
      rim.current?.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 0.09;
      dummy.scale.set(Math.max(0.0001, size * 0.74 * swell), 0.03, Math.max(0.0001, size * 0.62 * swell));
      dummy.updateMatrix();
      core.current?.setMatrixAt(i, dummy.matrix);
    });
    drops.forEach(({ pool: [x, z, , start], a, r, high, k }, i) => {
      const q = (t * 0.8 + k) % 1;
      const there = grown(start);
      dummy.position.set(x + Math.cos(a) * r * (0.4 + q), 0.1 + 4 * high * q * (1 - q), z + Math.sin(a) * r * (0.4 + q));
      dummy.rotation.set(q * 5, i, 0);
      dummy.scale.setScalar(Math.max(0.0001, 0.08 * there * (1 - q * 0.5)));
      dummy.updateMatrix();
      spits.current?.setMatrixAt(i, dummy.matrix);
      const s = (t * 0.3 + k * 1.7) % 1;
      dummy.position.set(x + Math.cos(a + 2) * r, 0.2 + s * 1.7, z + Math.sin(a + 2) * r);
      dummy.scale.setScalar(Math.max(0.0001, (0.09 + s * 0.22) * Math.sin(Math.PI * s) * there));
      dummy.updateMatrix();
      steam.current?.setMatrixAt(i, dummy.matrix);
    });
    dummy.rotation.set(0, 0, 0);
    for (const m of [rim.current, core.current, spits.current, steam.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <group position={[ox, 0, oz]}>
        <Many ref={rim} args={[GEO.cyl, MELT_RIM, MELT.length]} frustumCulled={false} />
        <Many ref={core} args={[GEO.cyl, MELT_CORE, MELT.length]} frustumCulled={false} />
        <Many key={`s${n}`} ref={spits} args={[GEO.box, MELT_CORE, n]} frustumCulled={false} />
        <Many key={`w${n}`} ref={steam} args={[GEO.blob, mat('#e9e6e2'), n]} frustumCulled={false} />
      </group>
    </>
  );
}

/** Hot-air balloons over a fuel company: [x, z, size, when it takes off as a share of the flight, second color]. */
const FLEET: [number, number, number, number, string][] = [
  [-0.6, 0.4, 1.35, 0, '#ffffff'],
  [-4.2, -0.9, 1.0, 0.1, '#ffd23f'],
  [3.3, -1.4, 1.1, 0.16, '#ffffff'],
  [1.6, 2.0, 0.85, 0.27, '#ffd23f'],
  [-2.6, 2.2, 0.8, 0.34, '#ffffff'],
];
const FLIGHT = 12;
const GORES = 12;
const FLAME = new MeshBasicMaterial({ color: '#ffb030', toneMapped: false });

/** A balloon with its basket, one unit in radius, striped in two colors. */
function balloonShape(first: string, second: string): BufferGeometry {
  const parts: [BufferGeometry, string | null][] = [];
  const bag = new SphereGeometry(1, GORES * 2, 12).toNonIndexed();
  const at = bag.attributes.position;
  // drawn in toward its mouth
  for (let i = 0; i < at.count; i++) {
    const y = at.getY(i);
    const narrow = y < 0 ? 1 - 0.42 * y * y : 1;
    at.setXYZ(i, at.getX(i) * narrow, y < 0 ? y * 1.28 : y, at.getZ(i) * narrow);
  }
  bag.computeVertexNormals();
  parts.push([bag, null]);
  parts.push([new BoxGeometry(0.34, 0.26, 0.34).translate(0, -1.78, 0).toNonIndexed(), '#a37444']);
  parts.push([new BoxGeometry(0.4, 0.07, 0.4).translate(0, -1.64, 0).toNonIndexed(), '#7d5630']);
  for (const x of [-0.14, 0.14]) for (const z of [-0.14, 0.14]) parts.push([new BoxGeometry(0.025, 0.5, 0.025).translate(x, -1.42, z).toNonIndexed(), '#7d5630']);
  const c = new Color();
  const all = parts.map(([g, paint]) => {
    g.deleteAttribute('uv');
    const p = g.attributes.position;
    const colors = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      // a face has one color, by the gore its middle is in
      const f = i - (i % 3);
      const a = Math.atan2(p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2), p.getX(f) + p.getX(f + 1) + p.getX(f + 2));
      c.set(paint ?? (Math.floor(((a + Math.PI) / (Math.PI * 2)) * GORES) % 2 ? second : first));
      c.toArray(colors, i * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    return g;
  });
  const shape = mergeBufferGeometries(all)!;
  all.forEach((g) => g.dispose());
  return shape;
}

/** Fuel, big move up: hot-air balloons in the company's color lift off from the station one after another, burners flaring, over golden confetti. */
function Balloons(p: EffectProps) {
  const { accent, magnitude, top } = p;
  const bags = useRef<(Mesh | null)[]>([]);
  const flames = useRef<InstancedMesh>(null);
  const shapes = useMemo(() => FLEET.map(([, , , , second]) => balloonShape(accent, second)), [accent]);
  useEffect(() => () => shapes.forEach((g) => g.dispose()), [shapes]);
  const age = useAge();
  useFrame(({ clock }) => {
    const t = age(clock.elapsedTime);
    const sway = effectTime(t);
    FLEET.forEach(([x, z, size, start], i) => {
      const bag = bags.current[i];
      if (!bag) return;
      const q = isCalm() ? 0.5 : (t / FLIGHT - start + 1) % 1;
      const waiting = !isCalm() && t / FLIGHT < start;
      const y = 2 + q * (top + 5 + magnitude * 2.5);
      // it fills on the ground, and is gone small and high up
      const shown = waiting ? 0.0001 : Math.min(1, q * 9 + 0.05) * Math.min(1, (1 - q) * 9 + 0.0001);
      bag.position.set(x + wobble(Math.sin(sway * 0.7 + i * 2)) * 0.45, y, z + wobble(Math.cos(sway * 0.6 + i)) * 0.3);
      bag.rotation.set(wobble(Math.sin(sway * 1.1 + i)) * 0.06, i + wobble(sway * 0.15), wobble(Math.cos(sway * 0.9 + i)) * 0.06);
      bag.scale.setScalar(size * shown);
      const roar = blink(Math.sin(sway * 2.3 + i * 1.9) > -0.35) ? 1 : 0.25;
      dummy.position.set(bag.position.x, y - 1.42 * size * shown, bag.position.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.12 * size * shown, 0.42 * size * shown * roar, 0.12 * size * shown);
      dummy.updateMatrix();
      flames.current?.setMatrixAt(i, dummy.matrix);
    });
    if (flames.current) flames.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      {shapes.map((g, i) => (
        <mesh
          key={i}
          ref={(el) => {
            bags.current[i] = el;
          }}
          geometry={g}
          material={PACK_PAINT}
          castShadow
        />
      ))}
      <Many ref={flames} args={[GEO.cone, FLAME, FLEET.length]} frustumCulled={false} />
      <Fireworks {...p} palette={GOLD} />
    </>
  );
}

const JOINTS = 15;
const JOINT = 0.17;
const SPRAY = 54;
/** What comes out: petrol and oil fall and make a puddle, gas spreads and drifts up. */
const LEAK: Record<Fuel, { color: string; gas: boolean }> = {
  petrol: { color: '#e39a1c', gas: false },
  oils: { color: '#b9791a', gas: false },
  gas: { color: '#dcefc0', gas: true },
  cylinders: { color: '#dcefc0', gas: true },
};
const PUDDLES: [number, number, number][] = [
  [7.3, 5.35, 0.75],
  [8.8, 5.5, 0.6],
  [5.7, 5.45, 0.65],
  [6.5, 5.6, 0.5],
  [8.1, 5.6, 0.45],
];
const RUBBER = new MeshStandardMaterial({ color: '#2c2c34', flatShading: true, roughness: 0.7 });
const UP_Y = new Vector3(0, 1, 0);

/** Fuel, big move down: the sirens, and the pump hoses break loose. They thrash about like snakes, spraying all over the station. A gas network has no pumps: its yellow main breaks open before the homes instead. */
function LooseHoses(p: EffectProps) {
  const { depth, magnitude, fuel = 'petrol' } = p;
  const calm = useCalm();
  const n = particles(Math.round(SPRAY * (0.7 + magnitude * 0.3)), calm);
  const hose = useRef<InstancedMesh>(null);
  const drops = useRef<InstancedMesh>(null);
  const puddles = useRef<InstancedMesh>(null);
  const [ox, oz] = postOffset([0, 0], depth);
  const { color, gas } = LEAK[fuel];
  const network = fuel === 'gas';
  const count = FUEL.pumps.length;
  const [a, b, way, spray] = useMemo(() => [new Vector3(), new Vector3(), new Vector3(), new Vector3()], []);
  const age = useAge();
  /** Sets `b` to the end of hose `h` at time `t` and `way` to where it points; `each` sees every joint. */
  const thrash = (h: number, t: number, each?: (k: number) => void) => {
    const k0 = h * 2.1;
    if (network) b.set(FUEL.pumps[h] + 0.22, 0.3, FUEL.gas.z);
    else b.set(FUEL.pumps[h] + 0.22, 0.55, FUEL.canopy.at[1] + 0.2);
    for (let k = 0; k < JOINTS; k++) {
      const loose = k / JOINTS;
      const pitch = 0.75 - loose * 0.9 + Math.sin(t * 5.3 - k * 0.5 + k0) * (0.25 + loose * 0.75);
      const yaw = Math.sin(t * 3.4 - k * 0.38 + k0 * 1.7) * (0.3 + loose * 1.1) + (h - 1) * -0.25;
      way.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      a.copy(b);
      b.addScaledVector(way, JOINT);
      if (b.y < 0.1) b.y = 0.1;
      each?.(k);
    }
  };
  useFrame(({ clock }) => {
    const since = age(clock.elapsedTime);
    const t = effectTime(since);
    const m = hose.current;
    if (m) {
      for (let h = 0; h < count; h++)
        thrash(h, t, (k) => {
          const end = k === JOINTS - 1;
          dummy.position.addVectors(a, b).multiplyScalar(0.5);
          dummy.quaternion.setFromUnitVectors(UP_Y, spray.subVectors(b, a).normalize());
          dummy.scale.set(end ? 0.085 : 0.05, a.distanceTo(b) * (end ? 1.3 : 1.12), end ? 0.085 : 0.05);
          dummy.updateMatrix();
          m.setMatrixAt(h * JOINTS + k, dummy.matrix);
        });
      m.instanceMatrix.needsUpdate = true;
    }
    dummy.rotation.set(0, 0, 0);
    const d = drops.current;
    if (d) {
      const LIFE = gas ? 1.5 : 1.05;
      for (let i = 0; i < n; i++) {
        const q = (t / LIFE + i / n) % 1;
        const s = q * LIFE;
        // each drop left the nozzle where it was at that moment
        thrash(i % count, t - s);
        const side = ((i * 0.618) % 1) - 0.5;
        const speed = gas ? 1.1 : 2.6 + ((i * 0.37) % 1) * 1.2;
        dummy.position.set(b.x + (way.x * speed + side * 0.7) * s, Math.max(0.05, b.y + (way.y * speed + 0.6) * s + (gas ? 0.5 : -4.2) * s * s), b.z + (way.z * speed + 0.3) * s);
        dummy.scale.setScalar(gas ? 0.08 + q * 0.3 * Math.sin(Math.PI * Math.min(1, 1.15 - q * 0.8)) : 0.085 * (1.15 - q * 0.6));
        dummy.updateMatrix();
        d.setMatrixAt(i, dummy.matrix);
      }
      d.instanceMatrix.needsUpdate = true;
    }
    const u = puddles.current;
    if (u) {
      PUDDLES.forEach(([x, z, r], i) => {
        const size = isCalm() ? r : r * Math.max(0.0001, Math.min(1, (since - 0.8 - i * 0.5) / 4));
        dummy.position.set(x, 0.07 + i * 0.002, z);
        dummy.scale.set(Math.max(0.0001, size), 0.02, Math.max(0.0001, size * 0.62));
        dummy.updateMatrix();
        u.setMatrixAt(i, dummy.matrix);
      });
      u.instanceMatrix.needsUpdate = true;
    }
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <group position={[ox, 0, oz]}>
        <Many ref={hose} args={[GEO.cylLow, network ? mat('#e3b52e') : RUBBER, count * JOINTS]} frustumCulled={false} castShadow />
        <Many key={n} ref={drops} args={[GEO.blob, mat(color), n]} frustumCulled={false} />
        {!gas && <Many ref={puddles} args={[GEO.cyl, mat('#a8741c'), PUDDLES.length]} frustumCulled={false} />}
      </group>
    </>
  );
}

const FLOSS_COLORS = ['#ff9ccb', '#ffb5d8', '#ff86bd', '#ffc8e2'];
const FLOSS_PARTY = ['#ff86bd', '#ffffff', '#ffc8e2', '#ffd23f'];
/** The puffs of the finished floss round its stick: [across, up, deep, size]. */
const FLOSS: [number, number, number, number][] = [
  [0, 0.75, 0, 0.85],
  [0.5, 1.25, 0.2, 0.95],
  [-0.5, 1.3, 0.25, 0.95],
  [0.05, 1.35, -0.55, 0.95],
  [0.55, 2.1, 0.3, 1.0],
  [-0.6, 2.15, 0.1, 1.0],
  [0, 2.2, 0.65, 0.95],
  [0.1, 2.3, -0.5, 1.0],
  [0.3, 3.0, 0.2, 0.9],
  [-0.35, 2.95, 0.15, 0.85],
  [0, 3.55, 0, 0.7],
];
const WISPS = 34;
const SPUN = 4.5;

/** Sugar, big move up: a paper stick stands in the pan's chimney, and candyfloss is spun onto it from pink wisps that whirl in from all around. */
function Candyfloss(p: EffectProps) {
  const { depth, magnitude, top } = p;
  const calm = useCalm();
  const n = particles(WISPS, calm);
  const turning = useRef<Group>(null);
  const puffs = useRef<(Mesh | null)[]>([]);
  const wisps = useRef<InstancedMesh>(null);
  const [ox, oz] = postOffset([SUGAR.pan.at[0], SUGAR.pan.at[1]], depth);
  const size = 0.78 + magnitude * 0.16;
  const age = useAge();
  useFrame(({ clock }) => {
    const since = age(clock.elapsedTime);
    const t = effectTime(since);
    const grown = isCalm() ? 1 : Math.min(1, since / SPUN);
    if (turning.current) turning.current.rotation.y = t * 1.5;
    puffs.current.forEach((m, i) => {
      if (!m) return;
      // from the bottom up, each swelling with a little bounce
      const q = Math.max(0, Math.min(1, grown * 2.2 - (i / FLOSS.length) * 1.2));
      m.scale.setScalar(Math.max(0.0001, FLOSS[i][3] * (q + Math.sin(Math.PI * q) * 0.18)));
    });
    const w = wisps.current;
    if (!w) return;
    for (let i = 0; i < n; i++) {
      const q = (t * 0.32 + i / n) % 1;
      const a = i * 2.4 + q * 5.5;
      const r = (3.4 * (1 - q) + 0.5) * size;
      dummy.position.set(Math.cos(a) * r, (0.6 + ((i * 0.618) % 1) * 2.8) * size - (1 - q) * 0.7, Math.sin(a) * r);
      dummy.rotation.set(0, -a - Math.PI / 2, 0.15);
      const s = Math.sin(Math.PI * Math.min(1, q * 1.1 + 0.05)) * size;
      dummy.scale.set(Math.max(0.0001, 0.42 * s), Math.max(0.0001, 0.1 * s), Math.max(0.0001, 0.13 * s));
      dummy.updateMatrix();
      w.setMatrixAt(i, dummy.matrix);
    }
    w.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group position={[ox, top + 0.1, oz]}>
        <group ref={turning} scale={size}>
          <mesh geometry={GEO.cone} material={mat('#ffffff')} position={[0, 0.35, 0]} rotation={[Math.PI, 0, 0]} scale={[0.26, 1.9, 0.26]} castShadow />
          {FLOSS.map(([x, y, z], i) => (
            <mesh
              key={i}
              ref={(el) => {
                puffs.current[i] = el;
              }}
              geometry={GEO.blob}
              material={mat(FLOSS_COLORS[i % FLOSS_COLORS.length], 0.12)}
              position={[x, y, z]}
              rotation={[i, i * 2, 0]}
              castShadow={i % 2 === 0}
            />
          ))}
        </group>
        <Many key={n} ref={wisps} args={[GEO.blob, mat('#ffa8d2', 0.15), n]} frustumCulled={false} />
      </group>
      <Fireworks {...p} palette={FLOSS_PARTY} />
    </>
  );
}

type Painted = Parameters<typeof painted>[0][number];
const ANT_PAINT = '#3a2320';
let antShape: BufferGeometry | null = null;
/** An ant, nose along +x, feet at y = 0. */
const ant = (): BufferGeometry =>
  (antShape ??= painted([
    [GEO.blob, [0.26, 0.17, 0.18], [-0.34, 0.25, 0], ANT_PAINT],
    [GEO.blob, [0.16, 0.12, 0.12], [0.02, 0.22, 0], '#54322b'],
    [GEO.blob, [0.16, 0.14, 0.15], [0.3, 0.27, 0], ANT_PAINT],
    ...[-1, 1].flatMap((s): Painted[] => [
      ...[-0.12, 0.03, 0.18].map((x): Painted => [GEO.box, [0.035, 0.035, 0.24], [x, 0.17, s * 0.2], ANT_PAINT]),
      ...[-0.14, 0.03, 0.2].map((x): Painted => [GEO.box, [0.035, 0.18, 0.035], [x, 0.09, s * 0.31], ANT_PAINT]),
      [GEO.box, [0.22, 0.03, 0.03], [0.5, 0.36, s * 0.08], ANT_PAINT],
      [GEO.blob, [0.035, 0.045, 0.035], [0.38, 0.33, s * 0.09], '#ffffff'],
    ]),
  ]));

const ANTS = 18;
/** Where they come in, where the sugar is spilled, and the lanes in and out (site coordinates). */
const MARCH = { from: -0.6, heap: [10.2, 6.42], inZ: 6.02, outZ: 6.82 };
const MARCH_SPEED = 1.5;

/** Sugar, big move down: the sirens, and giant ants have found the sugar. They march in along the front of the yard, round a spilled heap, and out again, each with a lump on its back. */
function Ants(p: EffectProps) {
  const { depth } = p;
  const calm = useCalm();
  const n = calm ? 12 : ANTS;
  const bodies = useRef<InstancedMesh>(null);
  const lumps = useRef<InstancedMesh>(null);
  const [ox, oz] = postOffset([0, 0], depth);
  const run = MARCH.heap[0] - MARCH.from;
  const half = (MARCH.outZ - MARCH.inZ) / 2;
  const round = Math.PI * half;
  const loop = run * 2 + round;
  const age = useAge();
  useFrame(({ clock }) => {
    const walked = effectTime(age(clock.elapsedTime)) * MARCH_SPEED;
    const [b, l] = [bodies.current, lumps.current];
    if (!b || !l) return;
    for (let i = 0; i < n; i++) {
      // one behind the other; the line forms up quickly, so the first comes in at once
      const far = walked + loop * 0.35 - (i * loop) / n;
      const s = ((far % loop) + loop) % loop;
      let x = MARCH.from + s;
      let z: number = MARCH.inZ;
      let yaw = 0;
      if (s > run + round) {
        x = MARCH.from + (loop - s);
        z = MARCH.outZ;
        yaw = Math.PI;
      } else if (s > run) {
        const a = ((s - run) / round) * Math.PI;
        x = MARCH.heap[0] + Math.sin(a) * half * 1.5;
        z = MARCH.heap[1] - Math.cos(a) * half;
        yaw = -a;
      }
      const seen = !calm && far < 0 ? 0 : Math.min(1, Math.min(s, loop - s) * 2.5);
      const step = wobble(Math.sin(walked * 9 + i * 1.7));
      dummy.position.set(x, 0.06 + Math.abs(step) * 0.03, z);
      dummy.rotation.set(0, yaw + step * 0.09, 0);
      dummy.scale.setScalar(Math.max(0.0001, seen));
      dummy.updateMatrix();
      b.setMatrixAt(i, dummy.matrix);
      const loaded = s > run + round * 0.5;
      dummy.position.y += 0.52 * seen;
      dummy.scale.setScalar(loaded ? Math.max(0.0001, seen * 0.3) : 0.0001);
      dummy.updateMatrix();
      l.setMatrixAt(i, dummy.matrix);
    }
    b.instanceMatrix.needsUpdate = true;
    l.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <group position={[ox, 0, oz]}>
        <mesh geometry={GEO.blob} material={mat('#ffffff')} position={[MARCH.heap[0] + 0.05, 0.08, MARCH.heap[1]]} scale={[0.36, 0.26, 0.22]} castShadow />
        <Many key={n} ref={bodies} args={[ant(), PACK_PAINT, n]} frustumCulled={false} castShadow />
        <Many key={`l${n}`} ref={lumps} args={[GEO.box, mat('#ffffff'), n]} frustumCulled={false} castShadow />
      </group>
    </>
  );
}

let planeShape: BufferGeometry | null = null;
/** A stunt plane, nose along +x. */
const stuntPlane = (): BufferGeometry =>
  (planeShape ??= painted([
    [GEO.ball, [0.46, 0.13, 0.13], [0, 0, 0], '#ffffff'],
    [GEO.ball, [0.14, 0.1, 0.09], [0.12, 0.09, 0], '#2f5a74'],
    [GEO.box, [0.24, 0.035, 1.05], [0.02, -0.01, 0], '#e23b3b'],
    [GEO.box, [0.14, 0.03, 0.42], [-0.4, 0.03, 0], '#e23b3b'],
    [GEO.box, [0.16, 0.24, 0.035], [-0.4, 0.14, 0], '#e23b3b'],
    [GEO.ball, [0.05, 0.05, 0.05], [0.47, 0, 0], '#ffd23f'],
  ]));
/** Pieces in one plane's trail, and how far apart in time they were left. */
const TRAIL = 44;
const TRAIL_STEP = 0.055;
const TURN_RATE = 1.25;

/** Refineries, big move up: five stunt planes fly rings round the column, each trailing one of its five fuels' colors. */
function StuntPlanes(p: EffectProps) {
  const { depth, magnitude, top } = p;
  const planes = useRef<InstancedMesh>(null);
  const trails = useRef<(InstancedMesh | null)[]>([]);
  const [ox, oz] = postOffset([REFINERY.column.at[0], REFINERY.column.at[1]], depth);
  const radius = 3.1 + magnitude * 0.7;
  const age = useAge();
  /** Where plane `i` is at time `t`: side by side, so the trails make one striped ribbon. */
  const at = (i: number, t: number): Vec3 => {
    const a = t * TURN_RATE;
    const r = radius + (i - 2) * 0.1;
    return [Math.cos(a) * r, top + 0.1 + Math.sin(a * 2 + 0.6) * 0.75 + (i - 2) * 0.27, -Math.sin(a) * r];
  };
  useFrame(({ clock }) => {
    const since = age(clock.elapsedTime);
    const t = effectTime(since);
    const m = planes.current;
    if (m) {
      for (let i = 0; i < 5; i++) {
        // the middle one leads, the others hang back on both sides
        const now = t - Math.abs(i - 2) * 0.1;
        const [x, y, z] = at(i, now);
        const [nx, ny, nz] = at(i, now + 0.05);
        dummy.position.set(x, y, z);
        dummy.rotation.set(-0.5, Math.atan2(-(nz - z), nx - x), Math.atan2(ny - y, Math.hypot(nx - x, nz - z)), 'YZX');
        dummy.scale.setScalar(1.05);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    trails.current.forEach((trail, i) => {
      if (!trail) return;
      for (let k = 0; k < TRAIL; k++) {
        const then = t - Math.abs(i - 2) * 0.1 - 0.12 - k * TRAIL_STEP;
        const [x, y, z] = at(i, then);
        const [nx, ny, nz] = at(i, then - TRAIL_STEP);
        dummy.position.set((x + nx) / 2, (y + ny) / 2, (z + nz) / 2);
        dummy.rotation.set(0, Math.atan2(-(nz - z), nx - x), Math.atan2(ny - y, Math.hypot(nx - x, nz - z)), 'YZX');
        const thin = then < 0 && !isCalm() ? 0 : 1 - (k / TRAIL) ** 2;
        dummy.scale.set(Math.max(0.0001, Math.hypot(nx - x, ny - y, nz - z) * 1.12 * Math.min(1, thin * 4)), Math.max(0.0001, 0.2 * thin), Math.max(0.0001, 0.11 * thin));
        dummy.updateMatrix();
        trail.setMatrixAt(k, dummy.matrix);
      }
      trail.instanceMatrix.needsUpdate = true;
    });
    dummy.rotation.order = 'XYZ';
  });
  return (
    <group position={[ox, 0, oz]}>
      <Many ref={planes} args={[stuntPlane(), PACK_PAINT, 5]} frustumCulled={false} castShadow />
      {LAYERS.map(({ color }, i) => (
        <Many
          key={i}
          ref={(el) => {
            trails.current[i] = el;
          }}
          args={[GEO.box, mat(color, 0.12), TRAIL]}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}

/** Where the column leaks: the way each layer's jet points (0 is +x, a quarter turn is +z) and how far out it lands. */
const HOLES: [number, number][] = [
  [1.75, 1.9],
  [0.62, 2.1],
  [1.45, 2.4],
  [0.95, 2.6],
  [1.95, 2.5],
];
const LEAK_DROPS = 26;

/** Refineries, big move down: the sirens, and the glass column has sprung a leak in every layer. Jets in all five colors land in puddles, and sticking plasters don't help. */
function Leaks(p: EffectProps) {
  const { depth, magnitude, top, column = top - 2.1 } = p;
  const calm = useCalm();
  const n = particles(LEAK_DROPS, calm);
  const drops = useRef<(InstancedMesh | null)[]>([]);
  const pools = useRef<(Mesh | null)[]>([]);
  const { at, body } = REFINERY.column;
  const [ox, oz] = postOffset([at[0], at[1]], depth);
  const layers = columnLayers(column);
  const age = useAge();
  useFrame(({ clock }) => {
    const since = age(clock.elapsedTime);
    const t = effectTime(since);
    HOLES.forEach(([a, far], i) => {
      const from = layers[i].y + layers[i].h * 0.45;
      const m = drops.current[i];
      // each layer goes a moment after the one below it
      const open = isCalm() ? 1 : Math.max(0, Math.min(1, (since - i * 0.5) * 1.5));
      if (m) {
        for (let k = 0; k < n; k++) {
          const q = (t * 0.85 + k / n) % 1;
          const r = body + (far - body + 0.35) * q;
          dummy.position.set(Math.cos(a) * r, from + 0.7 * q - (from + 0.65) * q * q, Math.sin(a) * r);
          dummy.rotation.set(0, k, 0);
          dummy.scale.setScalar(Math.max(0.0001, (0.1 + q * 0.03) * open * (0.8 + magnitude * 0.3)));
          dummy.updateMatrix();
          m.setMatrixAt(k, dummy.matrix);
        }
        m.instanceMatrix.needsUpdate = true;
      }
      const pool = pools.current[i];
      if (pool) {
        const size = Math.max(0.0001, (isCalm() ? 1 : Math.max(0, Math.min(1, (since - 1 - i * 0.5) / 4))) * (0.5 + magnitude * 0.22) * (1 + wobble(Math.sin(t * 2 + i)) * 0.03));
        pool.scale.set(size, 0.03, size * 0.8);
      }
    });
  });
  return (
    <>
      <Alarm {...p} smoke={false} />
      <group position={[ox, 0, oz]}>
        {HOLES.map(([a, far], i) => (
          <group key={i}>
            <Many
              key={n}
              ref={(el) => {
                drops.current[i] = el;
              }}
              args={[GEO.blob, mat(LAYERS[i].color, 0.08), n]}
              frustumCulled={false}
            />
            <mesh
              ref={(el) => {
                pools.current[i] = el;
              }}
              geometry={GEO.cyl}
              material={mat(LAYERS[i].color, 0.08)}
              position={[Math.cos(a) * (far + 0.35), 0.075 + i * 0.006, Math.sin(a) * (far + 0.35)]}
              receiveShadow
            />
          </group>
        ))}
        {/* crossed plasters round the leaks */}
        <Static moving>
          {[[0.35, 0.3], [1.15, 1.35], [0.45, 2.35], [1.35, 3.4], [0.5, 4.3]].map(([a, k]) => {
            const i = Math.floor(k);
            return (
              <group key={k} position={[Math.cos(a) * (body + 0.02), layers[i].y + layers[i].h * (0.4 + (k % 1) * 0.5), Math.sin(a) * (body + 0.02)]} rotation={[0, Math.PI / 2 - a, 0]}>
                {[-0.7, 0.7].map((r) => (
                  <Box key={r} size={[0.44, 0.12, 0.03]} at={[0, -0.06, 0]} rot={[0, 0, r]} color="#f2c79a" shadow={false} />
                ))}
                <Box size={[0.12, 0.12, 0.05]} at={[0, -0.06, 0]} rot={[0, 0, 0.7]} color="#fdf3e4" shadow={false} />
              </group>
            );
          })}
        </Static>
      </group>
    </>
  );
}
