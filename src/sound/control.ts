import { useEffect } from 'react';
import { COMPANY_BY_TICKER } from '../config/companies';
import { lotCenter, SQUARE_HALF } from '../config/layout';
import { placedTickers, plotOf } from '../config/roster';
import { ACTIVITY_INTENSITY } from '../engine/visual';
import { useRosterStore } from '../store/useRosterStore';
import { effectiveCompany, useSimStore } from '../store/useSimStore';
import { useWorldStore } from '../store/useWorldStore';
import { ambience, hasCows, newCues } from './cues';
import { createEngine, FADE, type Engine } from './engine';
import { closeness, earshot, earshotIn, hear, herdMix, OPENING, sectorMix, type Heard, type Listener } from './spatial';

/*
 * Turns sound on and off. Off on every visit: browsers only allow audio after
 * a click or key press, and nobody expects a chart to make noise.
 */

let ctx: AudioContext | null = null;
let engine: Engine | null = null;
let suspendTimer: ReturnType<typeof setTimeout> | undefined;

const isOn = () => useWorldStore.getState().sound;

let listener: Listener = OPENING;

function setAmbience() {
  if (!engine) return;
  const s = useSimStore.getState();
  const { city, rain } = ambience(s.snapshots[s.index].market);
  const sectors = sectorMix(listener, useRosterStore.getState().roster, (ticker) => {
    const c = effectiveCompany(s, ticker);
    return c.halted ? 0 : ACTIVITY_INTENSITY[c.activity];
  });
  const herd = herdMix(listener, useRosterStore.getState().roster, (ticker) => hasCows(COMPANY_BY_TICKER[ticker].packs, effectiveCompany(s, ticker)));
  // the city's hum steps back as you get close to something, except the Exchange, where the whole market is what you hear; rain falls everywhere
  const elsewhere = 1 - hear(listener, 0, 0, Math.max(earshot(listener), SQUARE_HALF * 1.5)).gain;
  engine.ambience({ city: city * (1 - 0.85 * closeness(listener) * elsewhere), rain, sectors, herd });
}

/** How a company sounds from where the camera is. */
function hearing(ticker: string): Heard {
  const { roster } = useRosterStore.getState();
  const plot = plotOf(roster, ticker);
  if (plot === null) return { gain: 0, pan: 0 };
  return hear(listener, ...lotCenter(COMPANY_BY_TICKER[ticker].sectorId, plot), earshotIn(listener, roster));
}

/** Tells the sound where the camera is; called a few times a second, and does nothing if it hasn't moved. */
export function listenFrom(next: Listener) {
  if (next.x === listener.x && next.z === listener.z && next.zoom === listener.zoom) return;
  listener = next;
  if (isOn() && !document.hidden) setAmbience();
}

/** Runs or pauses the audio to match the switch and whether the page is showing. */
function sync() {
  if (!ctx || !engine) return;
  clearTimeout(suspendTimer);
  if (isOn() && !document.hidden) {
    // rejected only if the browser still wants a click; the next toggle tries again
    ctx.resume().catch(() => {});
    setAmbience();
    engine.fade(true);
  } else {
    engine.fade(false);
    suspendTimer = setTimeout(() => void ctx?.suspend(), FADE * 6 * 1000);
  }
}

/** Call from a click or key press: iOS only starts audio inside one. */
export function toggleSound() {
  if (!ctx) {
    if (typeof AudioContext === 'undefined') return;
    ctx = new AudioContext();
    engine = createEngine(ctx);
    document.addEventListener('visibilitychange', sync);
    useSimStore.subscribe((next, prev) => {
      if (!isOn() || document.hidden) return;
      if (next.index !== prev.index || next.snapshots !== prev.snapshots || next.overrides !== prev.overrides) setAmbience();
      newCues(prev, next, placedTickers(useRosterStore.getState().roster), hearing).forEach((c) => engine?.play(c));
    });
    if (import.meta.env.DEV) (window as unknown as { __audio: AudioContext }).__audio = ctx;
  }
  useWorldStore.getState().setSound(!isOn());
  sync();
}

/** M turns sound on and off. */
export function useSoundKey() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key === 'm' || e.key === 'M') toggleSound();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
