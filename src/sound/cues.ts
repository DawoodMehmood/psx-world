import { applyOverride, type Override } from '../engine/lab';
import type { Packs } from '../config/companies';
import { HEALTH, type CompanyState, type EventType, type MarketState, type Snapshot } from '../engine/types';
import { ACTIVITY_INTENSITY } from '../engine/visual';
import type { Heard } from './spatial';

/* What should be heard, worked out from the simulation. Pure, so it can be tested; engine.ts makes the actual sound. */

/** The background: city noise follows trading activity, rain follows storms. Both 0–1. */
export const ambience = (m: Pick<MarketState, 'activity' | 'stormy'>) => ({ city: ACTIVITY_INTENSITY[m.activity], rain: m.stormy ? 1 : 0 });

/** The parts of the simulation store that decide which cues play. */
export interface SoundState {
  snapshots: Snapshot[];
  index: number;
  overrides: Record<string, Override>;
}

export interface Cue extends Heard {
  type: EventType;
  magnitude: number;
}

/** 0–1: even a small event is half as loud as the biggest. */
export const loudness = (c: Cue) => (0.5 + 0.5 * Math.max(0, Math.min(1, c.magnitude))) * c.gain;

/** At most this many cues start on one tick, so a busy moment isn't a pile-up. */
export const MAX_CUES = 3;

/** Below this an event is out of earshot. */
const FAINT = 0.05;

/** Everything happening at a company, by id. A halt comes from the halted state, which the lab can force without an event. */
function happening(c: CompanyState): Map<string, Pick<Cue, 'type' | 'magnitude'>> {
  const out = new Map<string, Pick<Cue, 'type' | 'magnitude'>>();
  for (const e of c.events) if (e.type !== 'HALT') out.set(e.id, e);
  if (c.halted) out.set('HALT', { type: 'HALT', magnitude: 1 });
  return out;
}

/**
 * The cues to play as the simulation moves from `prev` to `next`: what has just
 * started at the companies on the map, most noticeable first (big and near), each kind once. Only for
 * one step forward or a change in the lab; scrubbing, stepping back, jumping a
 * day and loading a scenario are silent.
 */
export function newCues(prev: SoundState, next: SoundState, tickers: string[], hearing: (ticker: string) => Heard): Cue[] {
  if (prev.snapshots !== next.snapshots) return [];
  const stepped = next.index === prev.index + 1;
  const lab = next.index === prev.index && prev.overrides !== next.overrides;
  if (!stepped && !lab) return [];
  const best = new Map<EventType, Cue>();
  for (const t of tickers) {
    // in the lab only a company whose override was just set can start something; clearing one is silent
    if (lab && (prev.overrides[t] === next.overrides[t] || !next.overrides[t])) continue;
    const heard = hearing(t);
    if (heard.gain < FAINT) continue;
    const at = (s: SoundState) => happening(applyOverride(s.snapshots[s.index].companies[t], s.overrides[t]));
    const before = at(prev);
    for (const [id, cue] of at(next)) {
      if (before.has(id)) continue;
      const found: Cue = { type: cue.type, magnitude: cue.magnitude, ...heard };
      const rival = best.get(cue.type);
      if (!rival || loudness(found) > loudness(rival)) best.set(cue.type, found);
    }
  }
  return [...best.values()].sort((a, b) => loudness(b) - loudness(a)).slice(0, MAX_CUES);
}

/** The field is a food plant's third building slot (SLOTS in FoodPlant.tsx). */
const FIELD = 2;

/** Whether cows stand in a company's field: a dairy's, once built, unless it is struggling. A halted one is silent. */
export function hasCows(packs: Packs | undefined, c: Pick<CompanyState, 'slots' | 'health' | 'halted'>): boolean {
  return packs === 'milk' && !c.halted && c.health !== HEALTH[0] && c.slots[FIELD]?.stage === 'COMPLETE';
}
