import type { SectorId } from '../config/sectors';

/*
 * The sound of each kind of site, as a loop drawn sample by sample. Tones fit
 * the loop a whole number of times, and noise and single sounds wrap around its
 * end, so there is no click where it repeats.
 *
 * Never pulse noise at a steady few beats a second: it sounds like a train.
 * Steady beds stay steady, and the details on top come at uneven moments.
 */

/** Long enough that the uneven details don't become a pattern of their own. */
const LOOP_SECONDS: Record<SectorId, number> = { banks: 14, oil: 12, cement: 12, tech: 4 };
const TAU = Math.PI * 2;

/** Low-passed noise that joins up with its own start, about 0.3 rms whatever the cutoff. */
function noise(n: number, rate: number, cutoff: number, random: Random): Float32Array {
  const white = Float32Array.from({ length: n }, () => random() * 2 - 1);
  const out = new Float32Array(n);
  const k = 1 - Math.exp((-TAU * cutoff) / rate);
  let a = 0;
  let b = 0;
  // the first lap only warms the filter up
  for (let lap = 0; lap < 2; lap++)
    for (let i = 0; i < n; i++) {
      a += (white[i] - a) * k;
      b += (a - b) * k;
      out[i] = b;
    }
  const rms = Math.sqrt(out.reduce((s, v) => s + v * v, 0) / n);
  return out.map((v) => (v / rms) * 0.3);
}

type Random = () => number;

/** Adds one sound of `seconds` starting at `at`, running on past the loop's end into its start. `sound` gets the seconds since it began. */
function strike(out: Float32Array, rate: number, at: number, seconds: number, sound: (s: number) => number) {
  const from = Math.floor(at * rate);
  const length = Math.floor(seconds * rate);
  for (let i = 0; i < length; i++) out[(from + i) % out.length] += sound(i / rate);
}

/** `count` moments spread over the loop, each shifted at random so they never fall into a beat. */
const scattered = (count: number, seconds: number, random: Random) => Array.from({ length: count }, (_, i) => ((i + random() * 0.95) / count) * seconds);

/** A quiet banking hall: soft air, coins, bursts of typing and now and then the counter bell. */
function bank(out: Float32Array, rate: number, seconds: number, random: Random) {
  const air = noise(out.length, rate, 320, random);
  for (let i = 0; i < out.length; i++) out[i] = air[i] * 0.16;
  for (const at of scattered(6, seconds, random)) {
    // two to four coins dropped on the counter; metal rings at uneven multiples of its pitch
    const pitch = 2300 + random() * 900;
    const coins = 2 + Math.floor(random() * 3);
    for (let c = 0, t = at; c < coins; c++, t += 0.06 + random() * 0.13) {
      const f = pitch * (0.94 + random() * 0.12);
      const level = 0.1 + random() * 0.06;
      strike(out, rate, t, 0.4, (s) => level * Math.min(1, s * 900) * Math.exp(-s * 15) * (Math.sin(TAU * f * s) + 0.5 * Math.sin(TAU * f * 1.51 * s)));
    }
  }
  for (const at of scattered(5, seconds, random)) {
    const keys = 4 + Math.floor(random() * 6);
    for (let k = 0, t = at; k < keys; k++, t += 0.07 + random() * 0.2) {
      const f = 900 + random() * 500;
      const level = 0.05 + random() * 0.05;
      strike(out, rate, t, 0.04, (s) => level * Math.exp(-s * 190) * (Math.sin(TAU * f * s) + (random() - 0.5)));
    }
  }
  strike(out, rate, 0.4 * seconds, 2, (s) => 0.13 * Math.min(1, s * 500) * Math.exp(-s * 2.6) * (Math.sin(TAU * 1568 * s) + 0.35 * Math.sin(TAU * 4233 * s)));
}

/** Noise struck once through a resonance: a knock, a slam or a puff of air, with no ringing pitch unless `ring` is close to 1. */
function burst(out: Float32Array, rate: number, at: number, seconds: number, hz: number, ring: number, random: Random, level: (s: number) => number) {
  const a = 2 * ring * Math.cos((TAU * hz) / rate);
  const b = -ring * ring;
  let y1 = 0;
  let y2 = 0;
  const air = Float32Array.from({ length: Math.ceil(seconds * rate) }, () => {
    const y = random() * 2 - 1 + a * y1 + b * y2;
    y2 = y1;
    y1 = y;
    return y;
  });
  // a tighter resonance builds up far louder, so bring every one to the same strength
  const rms = Math.sqrt(air.reduce((sum, v) => sum + v * v, 0) / air.length);
  strike(out, rate, at, seconds, (s) => ((air[Math.floor(s * rate)] ?? 0) / rms) * 0.35 * level(s) * Math.min(1, (seconds - s) * 50));
}

/** A resonance's `ring` for a bandwidth in Hz, the same at any sample rate. */
const ringing = (width: number, rate: number) => Math.exp((-Math.PI * width) / rate);

/** Rounds off the sharpest instants, as heavy metal and loud air do by themselves. */
const soften = (out: Float32Array) => out.forEach((v, i) => (out[i] = Math.tanh(v * 1.2) / 1.2));

/** A pumpjack and nothing else: a rusty creak as the beam rises, a clunk at the top, a lower creak on the way down and a heavier clunk, over a low motor. */
function pumpjack(out: Float32Array, rate: number, seconds: number, random: Random) {
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    out[i] = 0.05 * Math.sin(TAU * 75 * t) + 0.035 * Math.sin(TAU * 150 * t) + 0.012 * Math.sin(TAU * 225 * t);
  }
  /**
   * Rusty metal sticks and slips: a stream of tiny uneven knocks, tens of times
   * a second, each ringing the steel for a moment. Speeding them up is what
   * makes a creak rise.
   */
  const creak = (at: number, length: number, from: number, to: number, level: number) => {
    for (let s = 0; s < length; ) {
      const p = s / length;
      const loud = level * Math.sin(Math.PI * Math.min(1, p * 1.02)) ** 0.7 * (0.7 + random() * 0.6);
      const bend = 1 + 0.35 * p;
      strike(out, rate, at + s, 0.03, (u) => loud * Math.min(1, u * 4000) * Math.exp(-u * 170) * (Math.sin(TAU * 520 * bend * u) + 0.8 * Math.sin(TAU * 1130 * bend * u) + 0.45 * Math.sin(TAU * 2070 * bend * u)));
      s += (1 / (from + (to - from) * p)) * (0.85 + random() * 0.3);
    }
  };
  const clunk = (at: number, level: number) => {
    strike(out, rate, at, 0.4, (s) => level * Math.min(1, s * 400) * Math.exp(-s * 16) * (Math.sin(TAU * 85 * s) + 0.5 * Math.sin(TAU * 170 * s)));
    burst(out, rate, at, 0.12, 380, ringing(260, rate), random, (s) => level * 2.6 * Math.exp(-s * 40));
  };
  const STROKE = 4;
  for (let at = 0; at < seconds; at += STROKE) {
    creak(at + 0.15, 1.45, 38, 105, 0.34);
    clunk(at + 1.75, 0.3);
    creak(at + 2.15, 1.25, 80, 34, 0.26);
    clunk(at + 3.6, 0.45);
  }
  soften(out);
}

/** A factory floor: big motors droning, a press that slams down every few seconds, and the hiss of compressed air as it lifts. */
function factory(out: Float32Array, rate: number, seconds: number, random: Random) {
  const belts = noise(out.length, rate, 380, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    // two machines not quite in tune, rich in overtones so small speakers carry them too
    let drone = 0;
    for (let h = 1; h <= 10; h++) drone += (Math.sin(TAU * 50 * h * t) + 0.7 * Math.sin(TAU * 58.25 * h * t + h)) / h ** 0.85;
    out[i] = drone * 0.075 + belts[i] * 0.2;
  }
  for (let at = 0.4; at < seconds; at += 3) {
    // the slam: weight, then steel on steel, with a smaller rebound
    for (const [later, size] of [[0, 1], [0.13, 0.3]]) {
      strike(out, rate, at + later, 0.5, (s) => 0.6 * size * Math.min(1, s * 500) * Math.exp(-s * 11) * Math.sin(TAU * (48 * s + 3 * (1 - Math.exp(-s * 25)))));
      burst(out, rate, at + later, 0.3, 260, ringing(300, rate), random, (s) => 1.7 * size * Math.exp(-s * 18));
      burst(out, rate, at + later, 0.18, 1150, ringing(900, rate), random, (s) => 1.1 * size * Math.exp(-s * 26));
    }
    burst(out, rate, at + 1.15, 0.8, 3600, ringing(3800, rate), random, (s) => 0.42 * Math.min(1, s * 35) * Math.exp(-s * 5));
  }
  soften(out);
}

/** Servers: fans, a mains hum and sparse soft blips. */
function servers(out: Float32Array, rate: number, seconds: number, random: Random) {
  const fans = noise(out.length, rate, 500, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const tone = (hz: number) => Math.sin(TAU * hz * t);
    const p = (i / out.length) * 16;
    const k = Math.floor(p);
    const s = ((p % 1) * seconds) / 16;
    const blip = [2, 3, 9, 14].includes(k) ? Math.min(1, s * 200) * Math.exp(-s * 26) * tone([880, 1175, 988, 1319][k % 4]) * 0.14 : 0;
    out[i] = fans[i] * 0.4 + tone(110) * 0.13 + tone(220) * 0.06 + blip;
  }
}

/** Evens the sites out: the hall is mostly quiet, the factory never is. */
const LEVEL: Record<SectorId, number> = { banks: 1.6, oil: 1.2, cement: 1, tech: 1 };

const SITES: Record<SectorId, typeof bank> = { banks: bank, oil: pumpjack, cement: factory, tech: servers };

export function sectorLoop(id: SectorId, rate: number, random: Random = Math.random): Float32Array {
  const out = new Float32Array(Math.round(rate * LOOP_SECONDS[id]));
  SITES[id](out, rate, LOOP_SECONDS[id], random);
  return out.map((v) => v * LEVEL[id]);
}
