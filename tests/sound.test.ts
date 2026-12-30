import { describe, expect, it } from 'vitest';
import type { CompanyState, EventType, MarketEvent, Snapshot } from '../src/engine/types';
import { center, LOT_COUNT, lotCenter, parkRect } from '../src/config/layout';
import { DEFAULT_ROSTER } from '../src/config/roster';
import { SECTORS } from '../src/config/sectors';
import { ambience, hasCows, MAX_CUES, newCues as cuesHeard, type SoundState } from '../src/sound/cues';
import { herdLoop, HORN, siteLoop, type SoundId } from '../src/sound/loops';
import { closeness, hear, herdMix, OPENING, siteMix, soundOf, SOUNDS, type Heard } from '../src/sound/spatial';

const near: Heard = { gain: 1, pan: 0 };
const newCues = (a: SoundState, b: SoundState, tickers: string[], hearing: (t: string) => Heard = () => near) => cuesHeard(a, b, tickers, hearing);

const event = (ticker: string, type: EventType, magnitude = 0.5): MarketEvent => ({ id: `${ticker}-${type}-1`, ticker, type, startIndex: 1, durationTicks: 4, magnitude });
const company = (ticker: string, events: MarketEvent[] = [], halted = false) => ({ ticker, events, halted }) as unknown as CompanyState;
const shot = (...cs: CompanyState[]) => ({ companies: Object.fromEntries(cs.map((c) => [c.ticker, c])) }) as unknown as Snapshot;
const quiet = shot(company('A'), company('B'));
const at = (snapshots: Snapshot[], index: number, overrides: SoundState['overrides'] = {}): SoundState => ({ snapshots, index, overrides });
const types = (cs: { type: EventType }[]) => cs.map((c) => c.type);

describe('sound cues', () => {
  it('raises the city noise with activity and adds rain in a storm', () => {
    const levels = (['QUIET', 'NORMAL', 'BUSY', 'FRENZY'] as const).map((activity) => ambience({ activity, stormy: false }).city);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(new Set(levels).size).toBe(4);
    expect([ambience({ activity: 'NORMAL', stormy: false }).rain, ambience({ activity: 'NORMAL', stormy: true }).rain]).toEqual([0, 1]);
  });

  it('plays an event once, when it starts', () => {
    const up = shot(company('A', [event('A', 'BIG_UP')]), company('B'));
    const s = [quiet, up, up];
    expect(types(newCues(at(s, 0), at(s, 1), ['A', 'B']))).toEqual(['BIG_UP']);
    expect(newCues(at(s, 1), at(s, 2), ['A', 'B'])).toEqual([]);
  });

  it('is silent when scrubbing, stepping back or loading a scenario', () => {
    const up = shot(company('A', [event('A', 'BIG_UP')]), company('B'));
    const s = [up, quiet, up, up];
    expect(newCues(at(s, 1), at(s, 3), ['A'])).toEqual([]);
    expect(newCues(at(s, 1), at(s, 0), ['A'])).toEqual([]);
    expect(newCues(at([quiet, quiet], 0), at([quiet, up], 1), ['A'])).toEqual([]);
  });

  it('ignores companies that are not on the map', () => {
    const s = [quiet, shot(company('A'), company('B', [event('B', 'BIG_DOWN')]))];
    expect(newCues(at(s, 0), at(s, 1), ['A'])).toEqual([]);
  });

  it('plays each kind once at its biggest, and never more than the limit', () => {
    const kinds: EventType[] = ['NEW_HIGH', 'VOLUME_SPIKE', 'DIVIDEND', 'RESUME'];
    const s = [quiet, shot(company('A', [event('A', 'BIG_UP', 0.2), ...kinds.map((k, i) => event('A', k, 0.3 + i / 10))]), company('B', [event('B', 'BIG_UP', 0.9)]))];
    const cues = newCues(at(s, 0), at(s, 1), ['A', 'B']);
    expect(cues).toHaveLength(MAX_CUES);
    expect(cues[0]).toEqual({ type: 'BIG_UP', magnitude: 0.9, ...near });
    expect(new Set(types(cues)).size).toBe(MAX_CUES);
  });

  it('plays a halt when trading stops, and what the lab forces, but not when the lab lets go', () => {
    const s = [quiet, shot(company('A', [event('A', 'HALT')], true), company('B'))];
    expect(types(newCues(at(s, 0), at(s, 1), ['A']))).toEqual(['HALT']);
    const forced = { B: { events: ['DIVIDEND' as const] } };
    expect(types(newCues(at(s, 0), at(s, 0, forced), ['A', 'B']))).toEqual(['DIVIDEND']);
    expect(types(newCues(at(s, 0), at(s, 0, { B: { halted: true } }), ['A', 'B']))).toEqual(['HALT']);
    expect(newCues(at(s, 0, forced), at(s, 0), ['A', 'B'])).toEqual([]);
  });
});

describe('proximity', () => {
  const at = (id: (typeof SECTORS)[number]['id'], plot: number, zoom: number) => {
    const [x, z] = lotCenter(id, plot);
    return { x, z, zoom };
  };
  const all = () => 1;
  /** A district's own sound; the oil marketing one also has the gas networks' in it. */
  const loud = (mix: ReturnType<typeof siteMix>, id: (typeof SECTORS)[number]['id']) => mix[id].gain + (id === 'fuel' ? mix.gas.gain : 0);

  it('hears every company alike in the opening view, softly', () => {
    for (const s of SECTORS) DEFAULT_ROSTER[s.id].forEach((_, plot) => expect(hear(OPENING, ...lotCenter(s.id, plot)).gain).toBe(1));
    const mix = siteMix(OPENING, DEFAULT_ROSTER, all);
    for (const s of SECTORS) expect(loud(mix, s.id)).toBeCloseTo(0.2, 5);
    expect(closeness({ ...OPENING, zoom: 0.8 })).toBe(0);
  });

  it('hears only the district in view, whichever one it is', () => {
    for (const s of SECTORS) {
      const mix = siteMix(at(s.id, 3, 2), DEFAULT_ROSTER, all);
      expect(loud(mix, s.id)).toBeGreaterThan(0.9);
      for (const o of SECTORS) if (o.id !== s.id) expect(loud(mix, o.id)).toBeLessThan(0.05);
    }
  });

  it('hears only the company the camera has flown to', () => {
    for (const s of SECTORS)
      DEFAULT_ROSTER[s.id].forEach((ticker, plot) => {
        if (!ticker) return;
        const l = at(s.id, plot, 3.4);
        expect(hear(l, l.x, l.z).gain).toBe(1);
        DEFAULT_ROSTER[s.id].forEach((_, other) => other !== plot && expect(hear(l, ...lotCenter(s.id, other)).gain).toBeLessThan(0.05));
        // halted: silent, however busy the neighbours are
        expect(loud(siteMix(l, DEFAULT_ROSTER, (t) => (t === ticker ? 0 : 1)), s.id)).toBeLessThan(0.1);
      });
  });

  it('never goes quiet as the camera zooms further in, wherever on the district it looks', () => {
    for (const s of SECTORS) {
      const sites = DEFAULT_ROSTER[s.id].flatMap((ticker, plot) => {
        if (!ticker) return [];
        const [x, z] = lotCenter(s.id, plot);
        // the middle, the corners, and the ground behind a tall building whose top is in the middle of the screen
        return [[0, 0], [7, 7], [-7, 7], [7, -7], [-7, -7], [-8, -8]].map(([dx, dz]) => [x + dx, z + dz]);
      });
      const open = Array.from({ length: LOT_COUNT }, (_, plot) => plot).filter((plot) => !DEFAULT_ROSTER[s.id][plot]).map((plot) => lotCenter(s.id, plot));
      const gain = ([x, z]: number[], zoom: number) => loud(siteMix({ x, z, zoom }, DEFAULT_ROSTER, all), s.id);
      for (const zoom of [3.4, 4.5, 6, 10, 16]) {
        for (const p of sites) expect(gain(p, zoom), `${s.id} ${p} at ${zoom}`).toBeGreaterThan(0.4);
        // over open ground the nearest company may be the next district's, across the avenue
        for (const p of [...open, center(parkRect(s.id))]) {
          const mix = siteMix({ x: p[0], z: p[1], zoom }, DEFAULT_ROSTER, all);
          expect(Math.max(...SECTORS.map((o) => loud(mix, o.id))), `${s.id} open ground ${p} at ${zoom}`).toBeGreaterThan(0.25);
        }
      }
    }
  });

  it('puts sounds on the side of the screen they come from', () => {
    const l = { x: 0, z: 0, zoom: 2 };
    expect(hear(l, 20, -20).pan).toBeGreaterThan(0.3);
    expect(hear(l, -20, 20).pan).toBeLessThan(-0.3);
    expect(hear(l, 20, 20).pan).toBeCloseTo(0, 10);
  });

  it('leaves out events that are out of earshot and prefers the near one', () => {
    const s = [quiet, shot(company('A', [event('A', 'BIG_UP', 0.9)]), company('B', [event('B', 'BIG_UP', 0.3)]))];
    const from = (a: number, b: number) => newCues({ snapshots: s, index: 0, overrides: {} }, { snapshots: s, index: 1, overrides: {} }, ['A', 'B'], (t) => ({ gain: t === 'A' ? a : b, pan: 0 }));
    expect(from(0, 1)).toEqual([{ type: 'BIG_UP', magnitude: 0.3, gain: 1, pan: 0 }]);
    expect(from(0.3, 1)[0].magnitude).toBe(0.3);
    expect(from(0, 0)).toEqual([]);
  });

  it('plays kitchens at a gas network and pumps at a petrol station', () => {
    for (const ticker of DEFAULT_ROSTER.fuel) {
      if (!ticker) continue;
      const mix = siteMix(at('fuel', DEFAULT_ROSTER.fuel.indexOf(ticker), 3.4), DEFAULT_ROSTER, all);
      const [own, other] = soundOf(ticker) === 'gas' ? [mix.gas, mix.fuel] : [mix.fuel, mix.gas];
      expect(own.gain, ticker).toBeGreaterThan(0.9);
      expect(other.gain, ticker).toBeLessThan(0.05);
    }
    expect(['SNGP', 'SSGC', 'PSO', 'HBL'].map(soundOf)).toEqual(['gas', 'gas', 'fuel', 'banks']);
  });

  it('lets cows be heard only up close, and only where they stand', () => {
    const cows = (t: string) => t === 'NESTLE';
    const [x, z] = lotCenter('food', DEFAULT_ROSTER.food.indexOf('NESTLE'));
    expect(herdMix({ x, z, zoom: 3.4 }, DEFAULT_ROSTER, cows).gain).toBe(1);
    expect(herdMix(OPENING, DEFAULT_ROSTER, cows).gain).toBe(0);
    const [ox, oz] = lotCenter('food', DEFAULT_ROSTER.food.indexOf('MUREB'));
    expect(herdMix({ x: ox, z: oz, zoom: 3.4 }, DEFAULT_ROSTER, cows).gain).toBeLessThan(0.05);
  });

  it('has cows at a dairy with a built, tended field, and nowhere else', () => {
    const slots = [0, 1, 2].map(() => ({ stage: 'COMPLETE' })) as unknown as CompanyState['slots'];
    const c = { slots, health: 'STEADY', halted: false } as unknown as CompanyState;
    expect(hasCows('milk', c)).toBe(true);
    expect(hasCows('oil', c)).toBe(false);
    expect(hasCows(undefined, c)).toBe(false);
    expect(hasCows('milk', { ...c, health: 'STRUGGLING' })).toBe(false);
    expect(hasCows('milk', { ...c, halted: true })).toBe(false);
    expect(hasCows('milk', { ...c, slots: slots.slice(0, 2) })).toBe(false);
  });

  it('moos a few times a loop, with quiet in between', () => {
    let seed = 1;
    const loop = herdLoop(8000, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const loud = Array.from({ length: Math.floor(loop.length / 800) }, (_, i) => loop.subarray(i * 800, (i + 1) * 800).reduce((m, v) => Math.max(m, Math.abs(v)), 0));
    expect(Math.max(...loud)).toBeGreaterThan(0.4);
    expect(Math.max(...loud)).toBeLessThan(1);
    expect(loud.filter((v) => v < 0.01).length / loud.length).toBeGreaterThan(0.4);
  });

  it('draws loops that are audible, never clip and join up without a click', () => {
    for (const id of SOUNDS) {
      let seed = 1;
      const loop = siteLoop(id, 8000, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
      const peak = loop.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak).toBeGreaterThan(0.2);
      expect(peak).toBeLessThan(2);
      let step = 0;
      for (let i = 1; i < loop.length; i++) step = Math.max(step, Math.abs(loop[i] - loop[i - 1]));
      expect(Math.abs(loop[0] - loop[loop.length - 1])).toBeLessThanOrEqual(step);
    }
  });

  /** The loudest single tone from 400 to 2,200 Hz in half a second of a sector's loop. */
  const loudestIn = (id: 'oil' | 'power' | 'fertilizer' | 'autos' | 'textiles' | 'food' | 'pharma' | 'steel' | 'fuel' | 'gas' | 'sugar' | 'refinery') => {
    const rate = 8000;
    let seed = 1;
    const loop = siteLoop(id, rate, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const strength = (from: number, hz: number) => {
      let re = 0;
      let im = 0;
      for (let i = 0; i < rate / 2; i++) {
        re += loop[from * rate + i] * Math.cos((2 * Math.PI * hz * i) / rate);
        im += loop[from * rate + i] * Math.sin((2 * Math.PI * hz * i) / rate);
      }
      return (Math.hypot(re, im) * 4) / rate;
    };
    return (from: number) => Math.max(...Array.from({ length: 900 }, (_, k) => strength(from, 400 + k * 2)));
  };

  it('leaves only a low motor between the pumpjack squeals, with no whine', () => {
    // the pause after each squeal, then the middle of a squeal
    const loudest = loudestIn('oil');
    expect(loudest(3)).toBeLessThan(0.01);
    expect(loudest(6)).toBeLessThan(0.01);
    expect(loudest(1.5)).toBeGreaterThan(0.05);
  });

  it('hums low at the power station, with no whine or buzz at any moment', () => {
    const loudest = loudestIn('power');
    for (let from = 0; from < 12; from += 1) expect(loudest(from), `${from} s`).toBeLessThan(0.02);
  });

  it('pours loose pellets at the fertilizer plant, with no whine at any moment', () => {
    const loudest = loudestIn('fertilizer');
    for (let from = 0; from < 14; from += 1) expect(loudest(from), `${from} s`).toBeLessThan(0.02);
  });

  it('has no whine at the car plant but for the horn', () => {
    const loudest = loudestIn('autos');
    const horn = HORN * 22;
    for (let from = 0; from < 21; from += 1) if (from + 0.5 < horn || from > horn + 0.4) expect(loudest(from), `${from} s`).toBeLessThan(0.02);
  });

  it('has no whine at the textile mill', () => {
    const loudest = loudestIn('textiles');
    for (let from = 0; from < 18; from += 1) expect(loudest(from), `${from} s`).toBeLessThan(0.03);
  });

  it('has no whine at the food plant', () => {
    const loudest = loudestIn('food');
    for (let from = 0; from < 16; from += 1) expect(loudest(from), `${from} s`).toBeLessThan(0.03);
  });

  it('has no whine at the pharmaceutical plant', () => {
    const loudest = loudestIn('pharma');
    for (let from = 0; from < 20; from += 1) expect(loudest(from), `${from} s`).toBeLessThan(0.03);
  });

  it('rings only as the hammer lands at the steel mill: the ring stays short of a bell, and no whine is held between blows', () => {
    const loudest = loudestIn('steel');
    const heard = Array.from({ length: 21 }, (_, from) => loudest(from));
    expect(Math.max(...heard)).toBeLessThan(0.06);
    expect(heard.sort((a, b) => a - b)[5]).toBeLessThan(0.02);
  });

  it('makes the steel mill the loudest site, on speakers that play nothing deep', () => {
    // what is left above about 250 Hz
    const loud = (id: SoundId) => {
      let seed = 1;
      let x: Float32Array = siteLoop(id, 8000, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
      const k = Math.exp((-2 * Math.PI * 250) / 8000);
      for (let pass = 0; pass < 2; pass++) {
        const y = new Float32Array(x.length);
        for (let i = 1; i < x.length; i++) y[i] = k * (y[i - 1] + x[i] - x[i - 1]);
        x = y;
      }
      return Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
    };
    const steel = loud('steel');
    for (const id of SOUNDS) if (id !== 'steel') expect(loud(id), id).toBeLessThan(steel);
  });

  it.each([['petrol station', 'fuel', 19], ['gas network', 'gas', 22], ['sugar mill', 'sugar', 23], ['refinery', 'refinery', 22]] as const)('has no whine at the %s', (_, id, seconds) => {
    const loudest = loudestIn(id);
    for (let from = 0; from < seconds; from += 1) expect(loudest(from), `${from} s`).toBeLessThan(0.03);
  });

  it.each(['autos', 'textiles', 'food', 'pharma', 'steel', 'fuel', 'gas', 'sugar', 'refinery'] as const)('keeps a soft background going at %s, made of low notes and not of static', (id) => {
    let seed = 1;
    const loop = siteLoop(id, 8000, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
    const loud = Array.from({ length: loop.length / 800 }, (_, i) => rms(loop.subarray(i * 800, (i + 1) * 800)));
    const quietest = Math.min(...loud);
    expect(quietest).toBeGreaterThan(0.03);
    // hiss is what changes from one sample to the next: next to none in the quietest moment
    const at = loud.indexOf(quietest) * 800;
    const bed = loop.subarray(at, at + 800);
    expect(rms(bed.map((v, i) => (i ? v - bed[i - 1] : 0)))).toBeLessThan(quietest * 0.2);
  });

  it('has no steady beat in the sites that once sounded like a train', () => {
    for (const id of ['banks', 'oil', 'cement', 'tech', 'power', 'fertilizer', 'autos', 'textiles', 'food', 'pharma', 'steel', 'fuel', 'gas', 'sugar', 'refinery'] as const)
      for (const start of [1, 77, 4242]) {
        let seed = start;
        expect(beat(siteLoop(id, 8000, () => (seed = (seed * 16807) % 2147483647) / 2147483647), 8000), `${id} ${start}`).toBeLessThan(0.35);
      }
  });
});

/** How strongly loudness repeats at any steady 1–8 beats a second, 0–1: loudness in 20 ms steps against itself, later. */
function beat(loop: Float32Array, rate: number): number {
  const step = rate / 50;
  const loud = Array.from({ length: Math.floor(loop.length / step) }, (_, i) => Math.sqrt(loop.subarray(i * step, (i + 1) * step).reduce((s, v) => s + v * v, 0) / step));
  const mean = loud.reduce((a, b) => a + b, 0) / loud.length;
  const d = loud.map((v) => v - mean);
  const own = d.reduce((a, v) => a + v * v, 0);
  const alike = (lag: number) => d.reduce((a, v, i) => a + v * d[(i + lag) % d.length], 0) / own;
  // a beat dips between repeats; one long swell does not
  let most = 0;
  for (let lag = 6; lag <= 50; lag++) most = Math.max(most, alike(lag) - Math.max(0, alike(Math.round(lag / 2))));
  return most;
}
