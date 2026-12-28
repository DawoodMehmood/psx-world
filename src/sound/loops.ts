import type { SectorId } from '../config/sectors';

/*
 * The sound of each kind of site, as a four-second loop drawn sample by sample.
 * Every rhythm and tone fits the loop a whole number of times and the noise
 * wraps around, so there is no click where it repeats.
 */

export const LOOP_SECONDS = 4;
const TAU = Math.PI * 2;

/** Low-passed noise that joins up with its own start, about 0.3 rms whatever the cutoff. */
function noise(n: number, rate: number, cutoff: number, random: () => number): Float32Array {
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

export function sectorLoop(id: SectorId, rate: number, random: () => number = Math.random): Float32Array {
  const n = Math.round(rate * LOOP_SECONDS);
  const out = new Float32Array(n);
  const low = noise(n, rate, id === 'cement' ? 110 : id === 'tech' ? 500 : 260, random);
  const high = noise(n, rate, id === 'banks' ? 750 : 2600, random);
  /** Seconds since the last of `beats` even beats, and which one it was. */
  const beat = (i: number, beats: number): [number, number] => {
    const p = (i / n) * beats;
    return [((p % 1) * LOOP_SECONDS) / beats, Math.floor(p)];
  };
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const tone = (hz: number) => Math.sin(TAU * hz * t);
    if (id === 'banks') {
      // a murmuring hall, with a counting machine's quick ticks now and then
      const talk = 0.5 + 0.28 * tone(3.25) * tone(0.75) + 0.22 * tone(4.75) * tone(0.5);
      const [s, k] = beat(i, 32);
      const tick = k % 16 < 5 ? Math.exp(-s * 160) * tone(1900) * 0.12 : 0;
      out[i] = (high[i] - low[i] * 0.4) * talk + tick;
    } else if (id === 'oil') {
      // pumpjacks: a heavy thump and a softer return stroke, over the hiss of the flare
      const [s, k] = beat(i, 6);
      const thump = Math.exp(-s * 11) * Math.sin(TAU * (62 * s + 5 * (1 - Math.exp(-s * 30)))) * (k % 2 ? 0.28 : 0.6);
      const clank = Math.exp(-s * 45) * (tone(410) + 0.6 * tone(655)) * (k % 2 ? 0.05 : 0.13);
      out[i] = thump + clank + (high[i] - low[i]) * 0.2 + low[i] * 0.2;
    } else if (id === 'cement') {
      // a kiln turning: a low rumble that swells with each turn, and grinding stone
      const turn = 0.65 + 0.35 * tone(1.5);
      out[i] = low[i] * 0.7 * turn + (high[i] - low[i] * 0.3) * 0.5 * (0.5 + 0.5 * tone(6)) * turn;
    } else {
      // servers: fans, a mains hum and sparse soft blips
      const [s, k] = beat(i, 16);
      const blip = [2, 3, 9, 14].includes(k) ? Math.min(1, s * 200) * Math.exp(-s * 26) * tone([880, 1175, 988, 1319][k % 4]) * 0.14 : 0;
      out[i] = low[i] * 0.4 + tone(110) * 0.13 + tone(220) * 0.06 + blip;
    }
  }
  return out;
}
