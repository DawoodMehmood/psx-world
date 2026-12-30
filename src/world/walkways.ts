import { createContext } from 'react';
import type { Rect } from './buildings/siteFootprints';

/*
 * Where people may walk and cranes may stand on a site, in plot coordinates.
 * Nothing here is placed by eye: paths are cut wherever something stands, and a
 * crane looks for the nearest open ground, so nobody walks through anything.
 */

/** A lane people walk back and forth along: [x1, z1, x2, z2] in plot coordinates. */
export type Lane = [number, number, number, number];

/** Half the width of a person, with a little air. */
export const PERSON = 0.15;
/** Half the width of a crane's concrete foot. */
export const CRANE_FOOT = 0.35;
/** A path shorter than this is not worth walking. */
const SHORTEST = 0.8;
/** How far a crane's foot may be from the edge of what it builds: its arm is 3.5 long. */
export const CRANE_REACH = 3;

/** A stack of boards beside a building site: its middle, and whether it lies along z instead of x. */
export interface Pile {
  at: [number, number];
  turned: boolean;
}
/** How long and wide a stack of boards is. */
export const PILE = { w: 1.0, d: 0.44 };

/** Where a slot's crane and boards stand while it is being built, if there is room for them. */
export interface WorkSpot {
  crane: [number, number] | null;
  pile: Pile | null;
}

/** What stands on the site people walk on, and where each slot's crane and boards go. */
export const SiteGround = createContext<{ parts: readonly Rect[]; spots: readonly WorkSpot[] }>({ parts: [], spots: [] });

export const around = (x: number, z: number, half: number, name = ''): Rect => ({ name, minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half });

export const overlap = (a: Rect, b: Rect) => a.minX < b.maxX - 1e-6 && b.minX < a.maxX - 1e-6 && a.minZ < b.maxZ - 1e-6 && b.minZ < a.maxZ - 1e-6;

/** The share of a lane that runs through a part, as [from, to] in 0–1, or null when it stays clear of it. */
function through(lane: Lane, r: Rect, room: number): [number, number] | null {
  let from = 0;
  let to = 1;
  for (const [a, b, min, max] of [
    [lane[0], lane[2], r.minX - room, r.maxX + room],
    [lane[1], lane[3], r.minZ - room, r.maxZ + room],
  ]) {
    if (Math.abs(b - a) < 1e-9) {
      if (a <= min || a >= max) return null;
      continue;
    }
    const p = (min - a) / (b - a);
    const q = (max - a) / (b - a);
    from = Math.max(from, Math.min(p, q));
    to = Math.min(to, Math.max(p, q));
  }
  return to - from > 1e-6 ? [from, to] : null;
}

/** Whether someone walking this lane would walk into the part. */
export const walksInto = (lane: Lane, r: Rect, room = PERSON) => through(lane, r, room) !== null;

/** The stretches of these lanes that are clear of everything, leaving out the very short ones. */
export function clearLanes(lanes: readonly Lane[], parts: readonly Rect[]): Lane[] {
  return lanes.flatMap((lane) => {
    const [x1, z1, x2, z2] = lane;
    const at = (f: number): [number, number] => [x1 + (x2 - x1) * f, z1 + (z2 - z1) * f];
    const length = Math.hypot(x2 - x1, z2 - z1);
    const blocked = parts.flatMap((r) => [through(lane, r, PERSON)].filter((b) => b !== null)).sort((a, b) => a[0] - b[0]);
    const out: Lane[] = [];
    let open = 0;
    for (const [from, to] of [...blocked, [1, 1]]) {
      if ((from - open) * length >= SHORTEST) out.push([...at(open), ...at(from)]);
      open = Math.max(open, to);
    }
    return out;
  });
}

/** Paths round the four sides of a building site, a step outside its edge. */
export function lanesAround(at: readonly [number, number], w: number, d: number, step = 0.25): Lane[] {
  const [x, z] = at;
  const [hx, hz] = [w / 2 + step, d / 2 + step];
  return [
    [x - hx, z + hz, x + hx, z + hz],
    [x - hx, z - hz, x - hx, z + hz],
    [x + hx, z - hz, x + hx, z + hz],
    [x - hx, z - hz, x + hx, z - hz],
  ];
}

/**
 * The open ground nearest a building site where its crane can stand, clear of
 * every part of the plan and, if there is such a place, of the paths people
 * walk. `width` and `depth` are how far the land goes.
 */
export function craneSpot(pad: { at: readonly [number, number]; w: number; d: number }, parts: readonly Rect[], lanes: readonly Lane[], width: number, depth: number): [number, number] | null {
  const [x, z] = pad.at;
  const taken = [...parts, { name: 'pad', minX: x - pad.w / 2, maxX: x + pad.w / 2, minZ: z - pad.d / 2, maxZ: z + pad.d / 2 }];
  let best: [number, number] | null = null;
  let score = Infinity;
  const edge = CRANE_FOOT + 0.1;
  for (let cx = edge; cx <= width - CRANE_FOOT + 1e-6; cx += 0.05) {
    for (let cz = edge; cz <= depth - edge + 1e-6; cz += 0.05) {
      const far = Math.hypot(cx - x, cz - z);
      const reach = Math.hypot(Math.max(0, Math.abs(cx - x) - pad.w / 2), Math.max(0, Math.abs(cz - z) - pad.d / 2));
      if (reach > CRANE_REACH || far >= score) continue;
      const foot = around(cx, cz, CRANE_FOOT);
      if (taken.some((r) => overlap(r, foot))) continue;
      const cost = far + (lanes.some((l) => walksInto(l, foot)) ? 1 : 0);
      if (cost < score) {
        score = cost;
        best = [Math.round(cx * 100) / 100, Math.round(cz * 100) / 100];
      }
    }
  }
  return best;
}

/** The ground a stack of boards covers. */
export function pileRect({ at: [x, z], turned }: Pile): Rect {
  const [hx, hz] = turned ? [PILE.d / 2, PILE.w / 2] : [PILE.w / 2, PILE.d / 2];
  return { name: 'boards', minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
}

/** A clear place for the boards right beside a building site: in front if there is room, then right, left and behind. Never where it would leave the builders no way round. */
export function pileSpot(pad: { at: readonly [number, number]; w: number; d: number }, parts: readonly Rect[], width: number, depth: number): Pile | null {
  const [x, z] = pad.at;
  const gap = PILE.d / 2 + 0.08;
  const steps = Array.from({ length: 21 }, (_, i) => 1 - i / 20);
  const along = (half: number, f: number) => (half - PILE.w / 2) * (f * 2 - 1);
  const places: Pile[] = [
    ...steps.map((f): Pile => ({ at: [x + along(pad.w / 2, f), z + pad.d / 2 + gap], turned: false })),
    ...steps.map((f): Pile => ({ at: [x + pad.w / 2 + gap, z + along(pad.d / 2, f)], turned: true })),
    ...steps.map((f): Pile => ({ at: [x - pad.w / 2 - gap, z + along(pad.d / 2, f)], turned: true })),
    ...steps.map((f): Pile => ({ at: [x + along(pad.w / 2, f), z - pad.d / 2 - gap], turned: false })),
  ];
  return (
    places.find((p) => {
      const r = pileRect(p);
      return r.minX > 0.1 && r.maxX < width && r.minZ > 0.1 && r.maxZ < depth - 0.1 && !parts.some((q) => overlap(q, r)) && clearLanes(lanesAround(pad.at, pad.w, pad.d), [...parts, r]).length > 0;
    }) ?? null
  );
}
