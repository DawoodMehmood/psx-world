import { lotCenter, OPENING_HALF, VIEW_HALF } from '../config/layout';
import type { Roster } from '../config/roster';
import { COMPANY_BY_TICKER } from '../config/companies';
import { SECTORS } from '../config/sectors';
import type { SoundId } from './loops';

/*
 * Proximity: what is heard depends on where the camera looks and how far it is
 * zoomed in. Zoomed out it is the whole city, softly; over a district only its
 * companies; close to one company, only that one. Pure numbers, no audio.
 */

export interface Listener {
  /** The point on the ground at the middle of the screen. */
  x: number;
  z: number;
  /** Camera zoom as a multiple of zoom 1 (VIEW_HALF in layout.ts): about 1.1 when the app opens, 3.4 at a company. */
  zoom: number;
}

export const OPENING: Listener = { x: 0, z: 0, zoom: VIEW_HALF / OPENING_HALF };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => v * v * (3 - 2 * v);

/** 0 in the opening view and wider, 1 once a single district fills the view. */
export const closeness = (l: Listener) => smooth(clamp01((l.zoom - OPENING.zoom) / (2 - OPENING.zoom)));

/** The least that can be heard, in tiles from a lot's centre: one lot and its corners. Zooming in further must not shrink it, or a site falls silent under the camera. */
const ONE_LOT = 17.3;
/** Over open ground it stretches up to this far: from the park past empty lots on both sides to the nearest company. */
const NEXT_LOTS = 51;

/** How far away something can still be heard, in tiles: a district at zoom 2, one lot from about 2.8 on. */
export const earshot = (l: Listener) => Math.max(ONE_LOT, 140 / (l.zoom * l.zoom));

/** The same, but far enough to take in the nearest company when the camera is over a park or an empty lot. */
export function earshotIn(l: Listener, roster: Roster): number {
  const nearest = Math.min(...SECTORS.flatMap((s) => roster[s.id].map((ticker, plot) => {
    if (!ticker) return Infinity;
    const [x, z] = lotCenter(s.id, plot);
    return Math.hypot(x - l.x, z - l.z);
  })));
  return Math.max(earshot(l), Math.min(NEXT_LOTS, nearest * 1.5));
}

export interface Heard {
  /** 0 (out of earshot) to 1. */
  gain: number;
  /** −1 (left) to 1 (right), as on screen. */
  pan: number;
}

/** How something standing at (x, z) sounds. Zoomed out, distance stops mattering. */
export function hear(l: Listener, x: number, z: number, reach = earshot(l)): Heard {
  const dx = x - l.x;
  const dz = z - l.z;
  const near = 1 - smooth(clamp01((Math.hypot(dx, dz) / reach - 0.3) / 0.7));
  // x runs to the lower right of the screen and z to the lower left
  const right = (dx - dz) / Math.SQRT2 / reach;
  return { gain: 1 - (1 - near) * closeness(l), pan: Math.max(-1, Math.min(1, right)) * 0.7 };
}

/** The loudest of the companies with cows, as heard from here. Only from close by: from high up the city would moo. */
export function herdMix(l: Listener, roster: Roster, hasCows: (ticker: string) => boolean): Heard {
  const reach = earshotIn(l, roster);
  let best: Heard = { gain: 0, pan: 0 };
  for (const s of SECTORS)
    roster[s.id].forEach((ticker, plot) => {
      if (!ticker || !hasCows(ticker)) return;
      const h = hear(l, ...lotCenter(s.id, plot), reach);
      const gain = h.gain * closeness(l);
      if (gain > best.gain) best = { gain, pan: h.pan };
    });
  return best;
}

/** What a company sounds like: its sector, but a gas network has kitchens and no petrol station. */
export const soundOf = (ticker: string): SoundId => (COMPANY_BY_TICKER[ticker]?.fuel === 'gas' ? 'gas' : COMPANY_BY_TICKER[ticker].sectorId);

export const SOUNDS: SoundId[] = [...SECTORS.map((s) => s.id), 'gas'];

/**
 * How loud each kind of site is and where it comes from: its companies'
 * activity (0–1), each counted by how well it is heard. A halted company
 * should be passed as 0, so zooming in on one is silent.
 */
export function siteMix(l: Listener, roster: Roster, intensity: (ticker: string) => number): Record<SoundId, Heard & { pace: number }> {
  const level = 0.2 + 0.8 * closeness(l);
  const reach = earshotIn(l, roster);
  const mix = Object.fromEntries(SOUNDS.map((id) => [id, { gain: 0, pan: 0, pace: 0 }])) as Record<SoundId, Heard & { pace: number }>;
  for (const s of SECTORS) {
    const heard = roster[s.id].flatMap((ticker, plot) => (ticker ? [{ ticker, sound: soundOf(ticker), ...hear(l, ...lotCenter(s.id, plot), reach) }] : []));
    // an average over the district, not a sum, so it is no louder than one company; under one company's worth it fades out
    const total = Math.max(1, heard.reduce((sum, h) => sum + h.gain, 0));
    for (const id of new Set(heard.map((h) => h.sound))) {
      const its = heard.filter((h) => h.sound === id);
      const weight = its.reduce((sum, h) => sum + h.gain, 0);
      const busy = its.reduce((sum, h) => sum + h.gain * intensity(h.ticker), 0);
      if (weight > 0) mix[id] = { gain: (level * busy) / total, pan: its.reduce((sum, h) => sum + h.gain * h.pan, 0) / weight, pace: busy / weight };
    }
  }
  return mix;
}
