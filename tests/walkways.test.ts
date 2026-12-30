import { describe, expect, it } from 'vitest';
import { SITE_TIERS, type Archetype } from '../src/config/companies';
import type { SlotState } from '../src/engine/types';
import { PLANS, slotTier, standing, workSpots } from '../src/world/buildings/plans';
import { around, clearLanes, CRANE_FOOT, lanesAround, overlap, pileRect, walksInto, type Lane } from '../src/world/walkways';

const DONE: SlotState = { stage: 'COMPLETE', paused: false };
const FRAME: SlotState = { stage: 'FRAME', paused: false };

describe('cutting a path where something stands', () => {
  const lane: Lane = [0, 0, 10, 0];
  it('leaves the stretches on either side', () => {
    const out = clearLanes([lane], [around(5, 0, 1)]);
    expect(out).toHaveLength(2);
    expect(out[0][2]).toBeLessThan(4);
    expect(out[1][0]).toBeGreaterThan(6);
  });
  it('keeps a path that is clear, and drops one that is covered', () => {
    expect(clearLanes([lane], [around(5, 3, 1)])).toEqual([lane]);
    expect(clearLanes([lane], [around(5, 0, 6)])).toEqual([]);
  });
});

describe.each(Object.keys(PLANS) as Archetype[])('people and cranes on a %s site', (archetype) => {
  const { SLOTS, LANES, parts } = PLANS[archetype];

  it('every crane and stack of boards stands on open ground', () => {
    const bad: string[] = [];
    workSpots(archetype).forEach(({ crane, pile }, i) => {
      if (!crane) bad.push(`slot ${i} has no room for a crane`);
      const things = [...(crane ? [around(...crane, CRANE_FOOT, 'crane')] : []), ...(pile ? [pileRect(pile)] : [])];
      for (const thing of things) for (const part of parts()) if (overlap(thing, part)) bad.push(`slot ${i}: ${thing.name} in ${part.name}`);
      if (things.length === 2 && overlap(things[0], things[1])) bad.push(`slot ${i}: crane on the boards`);
    });
    expect(bad).toEqual([]);
  });

  it('nobody walks through anything, whatever is being built, and there is always somewhere to walk', () => {
    const bad: string[] = [];
    SITE_TIERS[archetype].forEach((_, t) => {
      const tier = t + 1;
      // nothing under way, then each slot of this tier in turn
      for (let building = -1; building < SLOTS.length; building++) {
        if (building >= 0 && slotTier(building) > tier) continue;
        const slots = SLOTS.map((__, i) => (i === building ? FRAME : DONE));
        const ground = standing(archetype, tier, slots);
        const crew = clearLanes(LANES.slice(0, tier).flat(), ground);
        const builders = building < 0 ? [] : clearLanes(lanesAround(SLOTS[building].at, SLOTS[building].w, SLOTS[building].d), ground);
        if (!crew.length) bad.push(`tier ${tier}, building ${building}: the crew has nowhere to walk`);
        if (building >= 0 && !builders.length) bad.push(`tier ${tier}, building ${building}: the builders have nowhere to walk`);
        for (const lane of [...crew, ...builders]) for (const part of ground) if (walksInto(lane, part, 0.14)) bad.push(`tier ${tier}: [${lane}] through ${part.name}`);
      }
    });
    expect(bad).toEqual([]);
  });
});
