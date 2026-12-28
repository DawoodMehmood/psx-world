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

/** A pumpjack: the motor's steady hum, and a beam that takes six seconds to rock up and back, creaking as it goes and settling with a soft clunk. */
function pumpjack(out: Float32Array, rate: number, seconds: number, random: Random) {
  const wind = noise(out.length, rate, 420, random);
  const STROKE = 6;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    // the motor strains a little on the way up
    const load = 1 + 0.18 * Math.sin((TAU * t) / STROKE);
    const motor = 0.1 * Math.sin(TAU * 75 * t) + 0.09 * Math.sin(TAU * 150 * t) + 0.055 * Math.sin(TAU * 300 * t) + 0.025 * Math.sin(TAU * 450 * t);
    out[i] = motor * load + wind[i] * 0.16;
  }
  /** Dry metal turning in its bearing: a wavering, slightly rough tone that slides from one pitch to another. */
  const creak = (at: number, length: number, from: number, to: number, level: number) => {
    let phase = 0;
    let waver = 0;
    strike(out, rate, at, length, (s) => {
      const p = s / length;
      waver += (random() - 0.5) * 0.02 - waver * 0.002;
      phase += (from + (to - from) * p) * (1 + waver * 0.12) / rate;
      const rough = 0.7 + 0.3 * Math.sin(TAU * 31 * s + 5 * waver);
      return level * Math.sin(Math.PI * p) ** 1.5 * rough * (Math.sin(TAU * phase) + 0.5 * Math.sin(TAU * 2 * phase) + 0.25 * Math.sin(TAU * 3 * phase));
    });
  };
  const clunk = (at: number, level: number) => strike(out, rate, at, 0.5, (s) => level * Math.min(1, s * 250) * Math.exp(-s * 13) * (Math.sin(TAU * 92 * s) + 0.35 * Math.sin(TAU * 247 * s)));
  for (let at = 0; at < seconds; at += STROKE) {
    creak(at + 0.5 + random() * 0.3, 1.7, 410, 560, 0.1);
    clunk(at + 2.8, 0.22);
    creak(at + 3.5 + random() * 0.3, 1.4, 500, 350, 0.07);
    clunk(at + 5.7, 0.14);
  }
}

/** A cement works: the kiln's deep, even rumble, and stones tumbling and knocking inside at no fixed time. */
function kiln(out: Float32Array, rate: number, seconds: number, random: Random) {
  const rumble = noise(out.length, rate, 130, random);
  const dust = noise(out.length, rate, 900, random);
  for (let i = 0; i < out.length; i++) out[i] = rumble[i] * 0.75 + dust[i] * 0.13;
  const stone = (at: number, big: number) => {
    const f = 1500 - big * 1050 + random() * 350;
    const level = (0.05 + 0.13 * big) * (0.5 + random() * 0.5);
    strike(out, rate, at, 0.14, (s) => level * Math.min(1, s * 1500) * Math.exp(-s * (75 - 35 * big)) * (Math.sin(TAU * f * s) + 0.6 * Math.sin(TAU * f * 1.73 * s)));
  };
  // a constant trickle of gravel, and a few small slides of bigger stones
  for (let k = 0; k < seconds * 13; k++) stone(random() * seconds, random() * 0.35);
  for (const at of scattered(5, seconds, random)) for (let k = 0; k < 14; k++) stone(at + (random() + random()) * 0.55, 0.3 + random() * 0.7);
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

/** Evens the sites out: the hall is mostly quiet, the kiln never is. */
const LEVEL: Record<SectorId, number> = { banks: 1.6, oil: 1.1, cement: 0.75, tech: 1 };

const SITES: Record<SectorId, typeof bank> = { banks: bank, oil: pumpjack, cement: kiln, tech: servers };

export function sectorLoop(id: SectorId, rate: number, random: Random = Math.random): Float32Array {
  const out = new Float32Array(Math.round(rate * LOOP_SECONDS[id]));
  SITES[id](out, rate, LOOP_SECONDS[id], random);
  return out.map((v) => v * LEVEL[id]);
}
