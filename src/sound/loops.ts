import type { SectorId } from '../config/sectors';

/** Every sound a site can make: its sector's, but for the gas networks, which stand among the petrol stations and sell to kitchens. */
export type SoundId = SectorId | 'gas';

/*
 * The sound of each kind of site, as a loop drawn sample by sample. Tones fit
 * the loop a whole number of times, and noise and single sounds wrap around its
 * end, so there is no click where it repeats.
 *
 * Never pulse noise at a steady few beats a second: it sounds like a train.
 * Steady beds stay steady, and the details on top come at uneven moments.
 */

/** Long enough that the uneven details don't become a pattern of their own. */
const LOOP_SECONDS: Record<SoundId, number> = { banks: 21, oil: 2 * 6.36, cement: 12, tech: 24, power: 13, fertilizer: 15, autos: 22, textiles: 19, food: 17, pharma: 21, steel: 22, fuel: 20, sugar: 24, refinery: 23, gas: 23 };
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

/** A banking hall: a machine counting notes, coins dropped and poured out, a little typing and now and then the counter bell, over soft air. */
function bank(out: Float32Array, rate: number, seconds: number, random: Random) {
  const air = noise(out.length, rate, 320, random);
  for (let i = 0; i < out.length; i++) out[i] = air[i] * 0.16;
  // one coin touching the counter; metal rings at uneven multiples of its pitch
  const clink = (at: number, f: number, level: number, fade = 15) =>
    strike(out, rate, at, 0.45, (s) => level * Math.min(1, s * 900) * Math.exp(-s * fade) * (Math.sin(TAU * f * s) + 0.5 * Math.sin(TAU * f * 1.51 * s) + 0.25 * Math.sin(TAU * f * 2.27 * s)));

  // a coin dropped: it bounces lower and lower, quicker and quicker, and settles
  for (const at of [0.07, 0.36, 0.83].map((p) => (p + random() * 0.03) * seconds)) {
    const f = 2500 + random() * 700;
    let gap = 0.26 + random() * 0.06;
    let level = 0.2;
    for (let t = at; gap > 0.022; t += gap, gap *= 0.74, level *= 0.8) clink(t, f * (0.985 + random() * 0.03), level, 13);
  }
  // a handful poured into a tray, thick at first and then the last few
  const pour = (0.62 + random() * 0.02) * seconds;
  for (let k = 0; k < 20; k++) clink(pour + (k / 20) ** 1.6 * 1.3 + random() * 0.03, 2100 + random() * 1500, 0.05 + random() * 0.07, 20);

  // the note counter: a soft motor runs up, the notes flick past one by one, and it stops
  for (const [p, length] of [
    [0.17, 2.6],
    [0.46, 1.7],
    [0.71, 2.3],
  ]) {
    const at = (p + random() * 0.02) * seconds;
    const run = (s: number) => Math.min(1, s / 0.3) * Math.min(1, Math.max(0, length + 0.25 - s) / 0.25);
    let turn = 0;
    strike(out, rate, at, length + 0.25, (s) => {
      turn += (TAU * (90 + 75 * run(s))) / rate;
      return 0.045 * run(s) * (Math.sin(turn) + 0.4 * Math.sin(turn * 2));
    });
    for (let t = 0.18; t < length; t += 1 / (10 + 9 * run(t)) + (random() - 0.5) * 0.008) {
      // each a short dry flick of paper, no two alike
      const level = 0.3 + random() * 0.22;
      burst(out, rate, at + t, 0.035, 1900 + random() * 900, ringing(1500, rate), random, (s) => level * Math.min(1, s * 700) * Math.exp(-s * 130));
    }
    // the stack tapped square on the counter
    for (const [after, level] of [[0.55, 0.13], [0.8, 0.09]]) strike(out, rate, at + length + after, 0.12, (s) => level * Math.min(1, s * 600) * Math.exp(-s * 45) * Math.sin(TAU * 210 * s));
  }

  for (const at of scattered(3, seconds, random)) {
    const keys = 4 + Math.floor(random() * 5);
    for (let k = 0, t = at; k < keys; k++, t += 0.07 + random() * 0.2) {
      const f = 900 + random() * 500;
      const level = 0.04 + random() * 0.04;
      strike(out, rate, t, 0.04, (s) => level * Math.exp(-s * 190) * (Math.sin(TAU * f * s) + (random() - 0.5)));
    }
  }
  strike(out, rate, 0.94 * seconds, 2, (s) => 0.11 * Math.min(1, s * 500) * Math.exp(-s * 2.6) * (Math.sin(TAU * 1568 * s) + 0.35 * Math.sin(TAU * 4233 * s)));
}

/** Noise struck once through a resonance: a knock, a rattle or a puff of air, with no ringing pitch unless `ring` is close to 1. */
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

/** Straight lines between [time, value] points. */
function between(points: readonly (readonly number[])[], t: number, column = 1): number {
  let i = 1;
  while (i < points.length - 1 && points[i][0] < t) i++;
  const [a, b] = [points[i - 1], points[i]];
  const p = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])));
  return a[column] + (b[column] - a[column]) * p;
}

/*
 * A pumpjack's turn, measured from a real one (freesound.org/s/203990, CC0; only
 * these numbers are used, not the recording). Its voice is singing metal, not
 * thumps: a long squeal on one half of the turn and a shorter, higher
 * one on the other.
 */
const TURN = 6.36;
/** The squeals: seconds, pitch in Hz, then the loudness in dB of the pitch and its next four overtones. */
const DOWNSTROKE = [
  [0, 552, -50, -65, -65, -68, -72], [0.1, 560, -14, -32, -39, -38, -55], [0.2, 558, -11, -36, -46, -46, -54], [0.3, 577, -14, -24, -34, -45, -56],
  [0.4, 590, -7, -16, -25, -44, -48], [0.5, 592, -10, -17, -30, -36, -40], [0.6, 609, -6, -19, -24, -35, -41], [0.7, 616, -9, -21, -34, -30, -46],
  [0.8, 616, -9, -32, -42, -41, -46], [0.9, 618, -13, -37, -46, -53, -55], [1, 622, -21, -48, -58, -62, -67], [1.2, 640, -36, -60, -68, -70, -73], [1.35, 650, -60, -80, -80, -80, -80],
];
const UPSTROKE = [
  [0, 672, -50, -63, -66, -68, -76], [0.12, 675, -21, -39, -55, -57, -65], [0.22, 677, -15, -34, -45, -53, -50], [0.4, 678, -16, -32, -44, -48, -46],
  [0.5, 698, -11, -29, -31, -45, -42], [0.6, 700, -7, -24, -29, -34, -40], [0.7, 702, -6, -31, -32, -32, -50], [0.8, 703, -10, -38, -43, -46, -58],
  [0.9, 705, -16, -55, -53, -60, -66], [1.05, 705, -27, -62, -66, -72, -78], [1.3, 705, -60, -80, -80, -80, -80],
];

function pumpjack(out: Float32Array, rate: number, _seconds: number, random: Random) {
  const n = out.length;
  // the motor: low and soft, working a little harder during the long squeal. The real one also whines at 700 Hz, but held for a whole loop that is a siren.
  const body = noise(n, rate, 170, random);
  const hum = (hz: number, i: number) => Math.sin((TAU * Math.round((hz * n) / rate) * i) / n);
  for (let i = 0; i < n; i++) {
    const load = 1 + 0.25 * Math.sin((TAU * i) / rate / TURN);
    out[i] = load * (0.09 * hum(52, i) + 0.08 * hum(104, i) + 0.05 * hum(155, i) + 0.02 * hum(207, i) + 0.28 * body[i]);
  }
  const squeal = (at: number, shape: number[][], detune: number, level: number) => {
    const length = shape[shape.length - 1][0];
    // metal never holds a note: the loudness and pitch shiver a little, unevenly
    let shiver = 0;
    let aim = 0;
    let turn = 0;
    let count = 0;
    strike(out, rate, at, length, (s) => {
      if (count++ % Math.round(rate / 28) === 0) aim = random() * 2 - 1;
      shiver += (aim - shiver) * (90 / rate);
      turn += (between(shape, s) * detune * (1 + shiver * 0.013)) / rate;
      let v = 0;
      let loudest = 0;
      for (let h = 1; h <= 5; h++) {
        const a = 10 ** (between(shape, s, h + 1) / 20);
        v += a * Math.sin(TAU * h * turn);
        loudest = Math.max(loudest, a);
      }
      return level * (1 + shiver * 0.45) * (v + loudest * 0.05 * (random() * 2 - 1));
    });
  };
  const turns = Math.round(n / rate / TURN);
  for (let k = 0; k < turns; k++) {
    const at = k * TURN;
    squeal(at + 1, DOWNSTROKE, 1 + (random() - 0.5) * 0.02, 0.6);
    squeal(at + 4.45, UPSTROKE, 1 + (random() - 0.5) * 0.02, 0.5);
  }
}

/**
 * A factory floor: motors droning at the pitches measured in a real one
 * (freesound.org/s/176797, CC0; numbers only), the air of a big hall, and now
 * and then something knocked in the distance.
 */
function factory(out: Float32Array, rate: number, seconds: number, random: Random) {
  const hall = noise(out.length, rate, 600, random);
  const MOTORS = [[69, 0.11], [86, 0.02], [100, 0.06], [138, 0.08], [189, 0.07], [300, 0.06], [378, 0.04]];
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    let v = hall[i] * 0.28;
    // each motor swells and sinks slowly, at its own time
    MOTORS.forEach(([hz, level], m) => (v += level * (1 + 0.3 * Math.sin((TAU * ((m % 3) + 1) * t) / seconds + m * 2)) * Math.sin(TAU * hz * t + m)));
    out[i] = v;
  }
  for (const at of scattered(5, seconds, random)) {
    const size = 0.35 + random() * 0.65;
    // a dull knock, then its echo dying away in the hall
    burst(out, rate, at, 1.1, 420 + random() * 350, ringing(600, rate), random, (s) => size * Math.min(1, s * 250) * (0.6 * Math.exp(-s * 16) + 0.3 * Math.exp(-s * 3.5)));
  }
}

/**
 * A tech office: people typing over the fans and the hum of the servers, with a
 * few soft blips. They type in words of uneven length and stop to think, so it
 * never falls into a beat.
 */
function servers(out: Float32Array, rate: number, seconds: number, random: Random) {
  const fans = noise(out.length, rate, 500, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    out[i] = fans[i] * 0.3 + Math.sin(TAU * 110 * t) * 0.09 + Math.sin(TAU * 220 * t) * 0.04;
  }
  // a key: a dry click going down, a low thock as it lands, and a lighter click as it comes back up
  const key = (at: number, tone: number, level: number) => {
    const v = level * (0.7 + random() * 0.6);
    const f = tone * (0.85 + random() * 0.3);
    burst(out, rate, at, 0.02, 3000 * f, ringing(1800, rate), random, (s) => v * 0.6 * Math.min(1, s * 2500) * Math.exp(-s * 320));
    burst(out, rate, at + 0.004, 0.06, 620 * f, ringing(420, rate), random, (s) => v * Math.min(1, s * 1200) * Math.exp(-s * 75));
    burst(out, rate, at + 0.07 + random() * 0.05, 0.02, 3600 * f, ringing(2000, rate), random, (s) => v * 0.25 * Math.min(1, s * 2500) * Math.exp(-s * 350));
  };
  // one person near by and another further off, on a duller keyboard
  for (const [tone, level, start] of [
    [1, 0.62, 0.3],
    [0.78, 0.3, 1.7],
  ]) {
    let t = start;
    while (t < seconds - 1.2 + start * 0.4) {
      const words = 2 + Math.floor(random() * 4);
      for (let w = 0; w < words; w++) {
        const letters = 2 + Math.floor(random() * 7);
        for (let k = 0; k < letters; k++, t += 0.075 + random() ** 2 * 0.17) key(t, tone, level);
        // the space bar is bigger and deeper
        key(t, tone * 0.68, level * 1.15);
        t += 0.13 + random() * 0.22;
      }
      // enter, firmly, and a moment to read it over
      key(t + 0.12, tone * 0.75, level * 1.5);
      t += 0.8 + random() * 1.5;
    }
  }
  scattered(6, seconds, random).forEach((at, i) => {
    const hz = [880, 1175, 988, 1319][i % 4];
    strike(out, rate, at, 0.2, (s) => 0.09 * Math.min(1, s * 200) * Math.exp(-s * 26) * Math.sin(TAU * hz * s));
  });
}

/**
 * A power station: the deep hum of transformers on 50 Hz mains, the rumble of a
 * turbine hall and, now and then, a sigh of steam. The hum stops at 200 Hz: any
 * higher and it buzzes.
 */
function station(out: Float32Array, rate: number, seconds: number, random: Random) {
  const hall = noise(out.length, rate, 210, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const swell = 1 + 0.15 * Math.sin((TAU * 2 * t) / seconds);
    out[i] = hall[i] * 0.34 + swell * (0.07 * Math.sin(TAU * 50 * t) + 0.13 * Math.sin(TAU * 100 * t + 1) + 0.025 * Math.sin(TAU * 200 * t + 2));
  }
  const steam = noise(out.length, rate, 1500, random);
  for (const at of scattered(3, seconds, random)) {
    const long = 1.6 + random() * 1.2;
    const level = 0.16 + random() * 0.12;
    const from = Math.floor(random() * steam.length);
    strike(out, rate, at, long, (s) => level * Math.sin(Math.PI * Math.sqrt(s / long)) ** 2 * steam[(from + Math.floor(s * rate)) % steam.length]);
  }
}

/**
 * A fertilizer plant: the soft air of a blower, dry pellets pouring like rice
 * into a sack, and full sacks landing on a pallet. The pellets are thousands of
 * separate small ticks, not hiss, which would sound like static.
 */
function bagging(out: Float32Array, rate: number, seconds: number, random: Random) {
  const air = noise(out.length, rate, 240, random);
  for (let i = 0; i < out.length; i++) out[i] = air[i] * 0.36;
  for (const at of scattered(4, seconds, random)) {
    const long = 1.5 + random() * 0.9;
    const grains = Math.round(long * 90);
    for (let g = 0; g < grains; g++) {
      const p = random();
      const f = 1500 + random() * 1700;
      const level = (0.03 + random() * 0.05) * Math.sin(Math.PI * p);
      strike(out, rate, at + p * long, 0.02, (s) => level * Math.min(1, s * 3000) * Math.exp(-s * 260) * Math.sin(TAU * f * s));
    }
    // the sack drops a moment after it is full
    const size = 0.7 + random() * 0.4;
    burst(out, rate, at + long + 0.25 + random() * 0.3, 0.5, 130 + random() * 40, ringing(160, rate), random, (s) => size * Math.min(1, s * 200) * Math.exp(-s * 14));
  }
}

/**
 * An engine: one thump for every cylinder that fires, ringing in the exhaust.
 * `fires` gives the thumps a second and `level` the loudness, over `seconds`.
 */
function engine(out: Float32Array, rate: number, at: number, seconds: number, random: Random, fires: (s: number) => number, level: (s: number) => number) {
  const pipe = [
    [95, 45, 1],
    [185, 60, 0.8],
    [310, 90, 0.35],
  ].map(([hz, width, gain]) => {
    const ring = ringing(width, rate);
    return { a: 2 * ring * Math.cos((TAU * hz) / rate), b: -ring * ring, gain: gain * (hz / rate) * 3.6, y1: 0, y2: 0 };
  });
  let turn = 0;
  strike(out, rate, at, seconds, (s) => {
    turn += fires(s) / rate;
    let push = 0;
    if (turn >= 1) {
      turn -= 1;
      // no two thumps are quite alike, or it hums like a motor
      push = 0.7 + random() * 0.6;
    }
    let y = 0;
    for (const p of pipe) {
      const v = push * p.gain + p.a * p.y1 + p.b * p.y2;
      p.y2 = p.y1;
      p.y1 = v;
      y += v;
    }
    return y * level(s) * Math.min(1, (seconds - s) * 30);
  });
}

/**
 * A car plant: the low drone of the line's motors, always there, and over it a
 * metal part set down now and then, a door shutting, an engine started, revved
 * and driven off, and one short double toot as a horn is tested. The drone is
 * notes, with only a little deep air: more air, or brighter, is heard as
 * static. No quick runs of clicks either: a ratchet came out as a frog.
 */
function assembly(out: Float32Array, rate: number, seconds: number, random: Random) {
  const hall = noise(out.length, rate, 160, random);
  const MOTORS = [[58, 0.07], [87, 0.06], [116, 0.07], [147, 0.035], [174, 0.045], [233, 0.025]];
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    let v = hall[i] * 0.16;
    MOTORS.forEach(([hz, level], m) => (v += level * (1 + 0.25 * Math.sin((TAU * ((m % 3) + 1) * t) / seconds + m * 2)) * Math.sin(TAU * hz * t + m)));
    out[i] = v;
  }
  const part = (at: number) => {
    const hz = 480 + random() * 260;
    // one end lands, then the other, and the hall answers
    for (const [t, size] of [[0, 0.75], [0.11 + random() * 0.06, 0.45]])
      burst(out, rate, at + t, 0.9, hz, ringing(420, rate), random, (s) => size * Math.min(1, s * 300) * (0.7 * Math.exp(-s * 20) + 0.2 * Math.exp(-s * 4)));
  };
  const door = (at: number) => {
    burst(out, rate, at, 0.35, 105, ringing(70, rate), random, (s) => 1.1 * Math.min(1, s * 500) * Math.exp(-s * 20));
    // the latch, just before and just after the thud
    for (const [t, f] of [[0, 1250], [0.045, 900]]) strike(out, rate, at + t, 0.04, (s) => 0.09 * Math.exp(-s * 170) * Math.sin(TAU * f * s));
  };
  const drive = (at: number, pitch: number) =>
    engine(
      out,
      rate,
      at,
      5.6,
      random,
      // the starter turns it over four or five times, it catches, revs, idles, then pulls away
      (s) => pitch * between([[0, 11], [0.75, 12], [0.85, 48], [1.15, 74], [1.7, 34], [3.0, 28], [3.4, 40], [4.4, 78], [5.6, 62]], s),
      (s) => between([[0, 0.55], [0.75, 0.6], [0.95, 0.9], [1.2, 1], [1.8, 0.65], [3.0, 0.55], [3.8, 0.85], [4.5, 0.7], [5.6, 0]], s),
    );
  part(0.03 * seconds);
  door(0.12 * seconds);
  drive(0.15 * seconds, 1);
  part(0.45 * seconds);
  part(0.56 * seconds);
  door(0.63 * seconds);
  drive(0.66 * seconds, 0.86);
  for (const t of [0, 0.2])
    strike(out, rate, HORN * seconds + t, 0.15, (s) => 0.055 * Math.min(1, s * 120, (0.15 - s) * 60) * [420, 525, 840, 1050].reduce((v, f, i) => v + Math.sin(TAU * f * s) / (1 + i * 0.6), 0));
}

/** Where in the car plant's loop the horn is tested, as a share of it. */
export const HORN = 0.94;

/**
 * A textile mill: three machines thudding, clacking and pattering across the
 * hall, each at its own speed, a sewing machine that runs in
 * bursts, and long cloth flapping in the wind. Each stitch is two sounds, the
 * needle's dull thunk going down and a lighter tick as the arm comes back up,
 * with a clank of loose metal on them.
 * It must not be one low note that flutters: that is a person blowing "brrr".
 */
function weaving(out: Float32Array, rate: number, seconds: number, random: Random) {
  // the floor's rumble, and only a trace of motor under it: notes alone are a hum, not a factory
  const floor = noise(out.length, rate, 210, random);
  const MOTORS = [[1237, 0.02], [1865, 0.024], [2468, 0.018]].map(([turns, level]) => [turns / seconds, level]);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    let v = floor[i] * 0.3;
    MOTORS.forEach(([hz, level], m) => (v += level * (1 + 0.3 * Math.sin((TAU * (m + 2) * t) / seconds + m * 1.7)) * Math.sin(TAU * hz * t + m)));
    out[i] = v;
  }
  // three machines across the hall, a heavy, a middling and a light one. Each turn is a few different sounds:
  // [share of the turn, pitch, width, loudness, how fast it dies]. Their speeds share no beat, and no two turns are quite alike
  const MACHINES: { turns: number; parts: [number, number, number, number, number][] }[] = [
    { turns: 31, parts: [[0, 105, 110, 0.62, 17], [0.41, 165, 140, 0.36, 24]] },
    { turns: 53, parts: [[0, 270, 200, 0.3, 34], [0.57, 215, 170, 0.22, 30]] },
    { turns: 79, parts: [[0, 480, 320, 0.13, 60], [0.36, 560, 360, 0.09, 70], [0.7, 430, 300, 0.11, 60]] },
  ];
  for (const { turns, parts } of MACHINES) {
    const turn = seconds / turns;
    for (let k = 0; k < turns; k++)
      for (const [share, hz, width, level, fade] of parts) {
        const at = (k + share + random() * 0.16) * turn;
        const size = level * (0.65 + random() * 0.6);
        burst(out, rate, at, 0.24, hz * (0.95 + random() * 0.1), ringing(width, rate), random, (s) => size * Math.min(1, s * 220) * Math.exp(-s * fade));
      }
  }
  // loose metal parts knocking together: pitches that don't agree with each other, gone too fast to ring like a chime
  const clank = (at: number, size: number) => {
    const loose = 0.97 + random() * 0.06;
    strike(out, rate, at, 0.12, (s) =>
      size * Math.min(1, s * 1200) * [[587, 1, 38], [941, 0.9, 45], [1530, 0.7, 55], [2270, 0.45, 70], [3190, 0.25, 90]].reduce((v, [hz, level, fade], p) => v + level * Math.exp(-s * fade) * Math.sin(TAU * hz * loose * s + p * 1.3), 0),
    );
  };
  // four seams, of uneven length, with a pause after each
  for (let k = 0; k < 4; k++) {
    const from = ((k + random() * 0.3) / 4) * seconds;
    const length = 1.6 + random() * 1.4;
    const top = 7.4 + random() * 1.6;
    for (let t = 0; t < length; ) {
      // stitches a second: the foot goes down, wavers, and lets go
      const speed = Math.min(1, 0.4 + t / 0.7, 0.35 + (length - t) / 0.7);
      const gap = 1 / (top * speed * (1 + 0.08 * Math.sin(t * 4.1 + k)) * (0.96 + random() * 0.08));
      const size = (0.75 + 0.25 * speed) * (0.85 + random() * 0.3);
      burst(out, rate, from + t, 0.07, 380 + random() * 40, ringing(320, rate), random, (s) => 0.8 * size * Math.min(1, s * 500) * Math.exp(-s * 55));
      burst(out, rate, from + t + gap * 0.46, 0.035, 1500 + random() * 200, ringing(900, rate), random, (s) => 0.3 * size * Math.min(1, s * 900) * Math.exp(-s * 120));
      // clanky, but not the same every time: some stitches rattle harder, and some rattle again on the way up
      clank(from + t + 0.006, size * (random() < 0.25 ? 0.17 : 0.1));
      if (random() < 0.4) clank(from + t + gap * 0.46, size * 0.06);
      t += gap;
    }
    // the motor: a faint even hum that rises and falls with the speed
    let turn = 0;
    strike(out, rate, from, length, (s) => {
      const speed = Math.min(1, 0.4 + s / 0.7, 0.35 + (length - s) / 0.7);
      turn += (150 * speed) / rate;
      return 0.035 * Math.min(1, s * 8, (length - s) * 5) * (Math.sin(TAU * turn) + 0.4 * Math.sin(TAU * turn * 2 + 1));
    });
  }
  for (const at of scattered(3, seconds, random)) {
    // one length of cloth: two or three soft folds of air, each lower than the last
    let t = at;
    for (let k = 0; k < 2 + Math.floor(random() * 2); k++, t += 0.2 + random() * 0.22) {
      const size = 0.5 - k * 0.12;
      burst(out, rate, t, 0.3, 260 - k * 40, ringing(420, rate), random, (s) => size * Math.sin(Math.PI * Math.min(1, s / 0.3)) ** 2);
    }
  }
}

/** One bubble: a round "blup" that slides up as it breaks. High enough for a laptop's speakers. */
const bubbles = (out: Float32Array, rate: number) => (at: number, from: number, length: number, size: number) => {
  let turn = 0;
  strike(out, rate, at, length, (s) => {
    const q = s / length;
    turn += (from * (1 + 0.9 * q * q)) / rate;
    return size * Math.min(1, s * 110) * (1 - q) ** 1.6 * (Math.sin(TAU * turn) + 0.18 * Math.sin(TAU * turn * 2));
  });
};

/**
 * A food plant: a cauldron bubbling over a wood fire, and a cook chopping on a
 * board. Nothing here may have a note of its own that changes from one hit to
 * the next: soft tuned knocks at different pitches play a tune.
 */
function kitchen(out: Float32Array, rate: number, seconds: number, random: Random) {
  // the fire's low breath, swelling and sinking, over a trace of motor
  const floor = noise(out.length, rate, 150, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const breath = 1 + 0.25 * Math.sin((TAU * 3 * t) / seconds) + 0.18 * Math.sin((TAU * 7 * t) / seconds + 2);
    out[i] = floor[i] * 0.3 * breath + 0.014 * Math.sin((TAU * 1003 * t) / seconds);
  }
  const bubble = bubbles(out, rate);
  // the cauldron: small bubbles all the time, crowding together and thinning out, at no steady pace
  for (let t = 0; t < seconds; ) {
    const crowd = 0.5 + 0.5 * Math.sin((TAU * 2 * t) / seconds + 1.3 * Math.sin((TAU * 3 * t) / seconds));
    bubble(t, 210 + random() ** 2 * 260, 0.065 + random() * 0.075, 0.2 + random() * 0.2);
    t += -Math.log(1 - random() * 0.98) * (0.215 - crowd * 0.12);
  }
  // and big thick ones that heave up through it, often with a small one at their heels
  for (const at of scattered(11, seconds, random)) {
    bubble(at, 135 + random() * 55, 0.185 + random() * 0.11, 0.62 + random() * 0.22);
    if (random() < 0.6) bubble(at + 0.13 + random() * 0.08, 230 + random() * 90, 0.09, 0.4);
  }
  // sparks: a tiny dry tick or two, far apart
  for (const at of scattered(15, seconds, random))
    for (let k = 0, t = at; k < 1 + Math.floor(random() * 3); k++, t += 0.02 + random() * 0.09) {
      const size = 0.08 + random() * 0.12;
      burst(out, rate, t, 0.012, 2300, ringing(2200, rate), random, (s) => size * Math.exp(-s * 420));
    }
  // the knife: it crunches through, then hits the board. The same dead knock every time, only harder or softer,
  // and gone in a few hundredths of a second, so it never sounds like a drum
  for (const at of scattered(4, seconds, random)) {
    const cuts = 6 + Math.floor(random() * 6);
    const pace = 0.17 + random() * 0.05;
    for (let k = 0, t = at; k < cuts; k++) {
      const size = 1 + random() * 0.45;
      burst(out, rate, t - 0.028 + seconds, 0.03, 2500, ringing(2400, rate), random, (s) => 0.13 * size * Math.min(1, s * 60));
      burst(out, rate, t, 0.012, 2700, ringing(2600, rate), random, (s) => 0.75 * size * Math.exp(-s * 420));
      burst(out, rate, t, 0.04, 950, ringing(1100, rate), random, (s) => 0.85 * size * Math.min(1, s * 2500) * Math.exp(-s * 150));
      burst(out, rate, t, 0.05, 210, ringing(420, rate), random, (s) => 0.7 * size * Math.min(1, s * 1500) * Math.exp(-s * 95));
      t += pace * (0.86 + random() * 0.28) * (random() < 0.12 ? 1.9 : 1);
    }
  }
}

/**
 * A pharmaceutical plant: pills pouring into bottles, a cap pressed on now and
 * then, and thick bubbles in a flask, over the low breath of the air system.
 * Every pill is the same dry plastic tick with no note in it, only harder or
 * softer, and they come thick and thin like rain, never evenly.
 */
function dispensary(out: Float32Array, rate: number, seconds: number, random: Random) {
  const floor = noise(out.length, rate, 150, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const breath = 1 + 0.2 * Math.sin((TAU * 2 * t) / seconds) + 0.15 * Math.sin((TAU * 5 * t) / seconds + 1);
    out[i] = floor[i] * 0.3 * breath + 0.016 * Math.sin((TAU * 1511 * t) / seconds);
  }
  // a pour: a few pills, then a rush of them, then the last few
  for (const at of scattered(6, seconds, random)) {
    const length = 1 + random() * 0.8;
    for (let t = 0; t < length; ) {
      const q = t / length;
      const rush = Math.sin(Math.PI * Math.min(1, q * 1.15)) ** 0.8;
      const size = 0.35 + random() * 0.65;
      // the tick of the pill, and the bottle's hollow answer
      burst(out, rate, at + t, 0.012, 2500, ringing(2300, rate), random, (s) => 0.34 * size * Math.exp(-s * 480));
      burst(out, rate, at + t, 0.026, 760, ringing(900, rate), random, (s) => 0.42 * size * Math.min(1, s * 2500) * Math.exp(-s * 190));
      t += -Math.log(1 - random() * 0.97) * (0.022 + (1 - rush) * 0.11);
    }
    // the cap: pressed down, then it snaps
    const cap = at + length + 0.3 + random() * 0.25;
    burst(out, rate, cap, 0.06, 240, ringing(420, rate), random, (s) => 0.75 * Math.min(1, s * 900) * Math.exp(-s * 75));
    burst(out, rate, cap + 0.05, 0.016, 1900, ringing(2000, rate), random, (s) => 0.6 * Math.exp(-s * 330));
  }
  // the flasks: a round bubble or two at a time, far apart
  for (const at of scattered(13, seconds, random))
    for (let k = 0, t = at; k < 1 + Math.floor(random() * 3); k++, t += 0.1 + random() * 0.14) {
      const from = 230 + random() * 150;
      const length = 0.07 + random() * 0.06;
      const size = 0.16 + random() * 0.14;
      let turn = 0;
      strike(out, rate, t, length, (s) => {
        const q = s / length;
        turn += (from * (1 + 0.9 * q * q)) / rate;
        return size * Math.min(1, s * 110) * (1 - q) ** 1.6 * Math.sin(TAU * turn);
      });
    }
}

/**
 * A steel mill, the noisiest place in the city: a furnace roaring under
 * everything, a smith hammering on an anvil, heavy steel dropped with a boom,
 * bars rattling over rollers, and a pour that swells and sinks.
 *
 * Every blow on the anvil has the same few pitches, which don't agree with each
 * other, so it is a hammer and not a tune or a bell; the smith lands a heavy
 * blow, a light tap, and pauses to turn the work, or it is a train.
 */
function steelworks(out: Float32Array, rate: number, seconds: number, random: Random) {
  const deep = noise(out.length, rate, 120, random);
  // high enough for a laptop's speakers, which can't play the deep part
  const fire = noise(out.length, rate, 190, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const breath = 1 + 0.2 * Math.sin((TAU * 3 * t) / seconds) + 0.13 * Math.sin((TAU * 7 * t) / seconds + 2);
    out[i] = 0.42 * breath * deep[i] + 0.48 * (1.6 - 0.6 * breath) * fire[i];
  }
  // steel on steel. The anvil: a hard crack, then a ring that is gone in a third of a second
  const ANVIL = [[1130, 0.7, 13], [1187, 0.45, 15], [1840, 1, 15], [1912, 0.5, 17], [2710, 0.8, 20], [3590, 0.5, 26], [4480, 0.3, 34]];
  const blow = (at: number, size: number) => {
    const bite = 0.92 + random() * 0.16;
    burst(out, rate, at, 0.09, 420, ringing(380, rate), random, (s) => 1.5 * size * Math.min(1, s * 900) * Math.exp(-s * 55));
    strike(out, rate, at, 0.4, (s) => 0.2 * size * Math.min(1, s * 1500) * Math.min(1, (0.4 - s) * 40) * ANVIL.reduce((v, [hz, level, fade], p) => v + level * Math.exp(-s * fade * bite) * Math.sin(TAU * hz * s + p * 1.7), 0));
  };
  for (const at of scattered(5, seconds, random)) {
    const blows = 3 + Math.floor(random() * 4);
    for (let k = 0, t = at; k < blows; k++) {
      blow(t, 0.75 + random() * 0.35);
      // the hammer bounces: a light tap beside the work before the next swing
      if (random() < 0.45) blow(t + 0.17 + random() * 0.1, 0.2 + random() * 0.12);
      t += 0.42 + random() * 0.38;
    }
  }
  const clank = (at: number, size: number) => {
    const loose = 0.96 + random() * 0.08;
    burst(out, rate, at, 0.2, 240, ringing(200, rate), random, (s) => size * Math.min(1, s * 300) * Math.exp(-s * 24));
    strike(out, rate, at, 0.26, (s) =>
      0.26 * size * Math.min(1, s * 900) * [[331, 1, 20], [547, 0.9, 24], [883, 0.8, 30], [1390, 0.6, 42], [2130, 0.4, 60]].reduce((v, [hz, level, fade], p) => v + level * Math.exp(-s * fade) * Math.sin(TAU * hz * loose * s + p * 1.3), 0),
    );
  };
  // a load of steel dropped: a boom that rolls away through the hall, and the pieces settling
  for (const at of scattered(5, seconds, random)) {
    const size = 0.75 + random() * 0.35;
    burst(out, rate, at, 1.2, 210, ringing(220, rate), random, (s) => 1.1 * size * Math.min(1, s * 250) * (0.7 * Math.exp(-s * 13) + 0.3 * Math.exp(-s * 3.6)));
    clank(at, size);
    for (let k = 0, t = at; k < 2 + Math.floor(random() * 3); k++) {
      t += 0.08 + random() * 0.2;
      clank(t, size * (0.6 - k * 0.12));
    }
  }
  // bars rattling over the rollers: knocks closer together and further apart again, each with a little steel in it
  for (const at of scattered(5, seconds, random)) {
    const length = 1.6 + random() * 1.4;
    for (let t = 0; t < length; t += 0.06 + random() * 0.14) {
      const size = Math.sin((Math.PI * t) / length) * (0.5 + random() * 0.5);
      burst(out, rate, at + t, 0.09, 380 + random() * 120, ringing(260, rate), random, (s) => 0.7 * size * Math.min(1, s * 500) * Math.exp(-s * 46));
      if (random() < 0.4) clank(at + t, 0.22 * size);
    }
  }
  // the pour: a rush that swells and sinks, low enough not to hiss
  for (const at of scattered(3, seconds, random)) {
    const length = 2.6 + random();
    burst(out, rate, at, length, 480, ringing(480, rate), random, (s) => 0.5 * Math.sin(Math.PI * Math.min(1, s / length)) ** 2);
  }
}

/**
 * A petrol station: pumps humming low, fuel glugging into a tank, the nozzle's
 * clunk going in and its clack as it stops, a car door now and then, and the
 * old "ding-ding" of a car rolling in. No engines: a synthesized one sounds
 * like someone blowing their lips.
 */
function forecourt(out: Float32Array, rate: number, seconds: number, random: Random) {
  const deep = noise(out.length, rate, 120, random);
  const pumps = noise(out.length, rate, 180, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const breath = 1 + 0.2 * Math.sin((TAU * 2 * t) / seconds) + 0.12 * Math.sin((TAU * 5 * t) / seconds + 1);
    out[i] = 0.24 * breath * deep[i] + 0.2 * (1.5 - 0.5 * breath) * pumps[i] + 0.012 * Math.sin((TAU * 1999 * t) / seconds);
  }
  const knock = (at: number, hz: number, size: number, fade: number) => burst(out, rate, at, 0.12, hz, ringing(hz * 1.1, rate), random, (s) => size * Math.min(1, s * 700) * Math.exp(-s * fade));
  // one glug: air rising through the fuel, so its pitch slides up as it breaks
  const glug = (at: number, from: number, length: number, size: number) => {
    let turn = 0;
    strike(out, rate, at, length, (s) => {
      const q = s / length;
      turn += (from * (1 + 0.75 * q * q)) / rate;
      return size * Math.min(1, s * 90) * (1 - q) ** 1.5 * (Math.sin(TAU * turn) + 0.3 * Math.sin(TAU * turn * 2));
    });
  };
  // a fill: clunk, glugs that climb as the tank fills, over a soft rush, then the clack of the nozzle
  for (const at of scattered(4, seconds, random)) {
    const length = 2.6 + random() * 1.1;
    knock(at, 420, 1.0, 60);
    knock(at + 0.09, 760, 0.55, 90);
    burst(out, rate, at + 0.3, length, 400, ringing(380, rate), random, (s) => 0.2 * Math.sin(Math.PI * Math.min(1, s / length)) ** 0.7);
    for (let t = 0.35; t < length; ) {
      const full = t / length;
      const long = 0.09 + random() * 0.07;
      glug(at + t, 205 + full * 130 + random() * 45, long, 0.4 + random() * 0.24);
      t += long * 0.75 + 0.03 + random() ** 2 * 0.24;
    }
    knock(at + length + 0.35, 950, 0.9, 110);
    knock(at + length + 0.42, 520, 0.6, 80);
  }
  // a car door: a soft, heavy thump
  for (const at of scattered(3, seconds, random)) {
    knock(at, 260, 1.0, 38);
    knock(at + 0.03, 520, 0.35, 70);
  }
  // ding-ding: two quick strokes of a small bell, soft and gone in half a second
  for (const at of scattered(2, seconds, random))
    for (const [later, size] of [[0, 1], [0.21, 0.8]])
      strike(out, rate, at + later, 0.6, (s) => 0.1 * size * Math.min(1, s * 900) * Math.min(1, (0.6 - s) * 20) * [[1245, 1, 9], [2510, 0.5, 13], [3390, 0.3, 18], [5120, 0.15, 26]].reduce((v, [hz, level, fade]) => v + level * Math.exp(-s * fade) * Math.sin(TAU * hz * s), 0));
}

/**
 * Homes cooking on gas: a stove's knob and a soft "fwoomp" as it lights, a pot
 * that simmers and boils up, its lid knocking about, and naans slapped down on
 * a table, over the low breath of the flames. No hiss: it sounds like static.
 */
function stoves(out: Float32Array, rate: number, seconds: number, random: Random) {
  const deep = noise(out.length, rate, 130, random);
  const flames = noise(out.length, rate, 185, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const breath = 1 + 0.22 * Math.sin((TAU * 2 * t) / seconds) + 0.14 * Math.sin((TAU * 5 * t) / seconds + 2);
    out[i] = 0.24 * breath * deep[i] + 0.18 * (1.6 - 0.6 * breath) * flames[i];
  }
  const knock = (at: number, hz: number, size: number, fade: number) => burst(out, rate, at, 0.12, hz, ringing(hz * 1.1, rate), random, (s) => size * Math.min(1, s * 700) * Math.exp(-s * fade));
  const bubble = bubbles(out, rate);
  // the knob, a breath of gas, and the ring of flame catching
  for (const at of scattered(4, seconds, random)) {
    knock(at, 900, 0.6, 120);
    knock(at + 0.16 + random() * 0.1, 1150, 0.45, 150);
    const lit = at + 0.42 + random() * 0.15;
    for (const [hz, size, fade] of [[230, 1.2, 5], [470, 1.0, 6.5], [800, 0.35, 10]])
      burst(out, rate, lit, 0.8, hz, ringing(hz * 0.9, rate), random, (s) => size * smooth(s / 0.07) * Math.exp(-s * fade));
  }
  // the pot: it simmers all the time, and three times it boils up and lifts its lid
  const boils = scattered(3, seconds, random).map((at) => at + 0.8);
  for (let t = 0; t < seconds; ) {
    const boil = Math.max(...boils.map((b) => 1 - Math.min(1, Math.abs(((t - b + seconds * 1.5) % seconds) - seconds / 2) / 1.7)));
    bubble(t, 190 + random() * 150 + boil * 40, 0.06 + random() * 0.06, 0.17 + random() * 0.15 + boil * 0.13);
    t += -Math.log(1 - random() * 0.97) * (0.36 - boil * 0.24);
  }
  for (const b of boils)
    for (let k = 0, t = b - 0.7; k < 5; k++, t += 0.13 + random() ** 2 * 0.42) knock(t + seconds, 1300 + random() * 250, 0.3 + random() * 0.3, 75);
  // naans, slapped down one or two at a time
  for (const at of scattered(4, seconds, random))
    for (let k = 0; k < 1 + Math.floor(random() * 2); k++) {
      knock(at + k * (0.4 + random() * 0.2), 380, 1.0, 45);
      knock(at + k * 0.5, 1100, 0.18, 130);
    }
}

/**
 * A sugar mill: the low hum of the motors that turn the rollers, a bundle of
 * cane crunched between them, its juice trickling into a tank, and thick syrup
 * heaving in the pan. The first version had rollers of deep noise (static),
 * single snaps (popcorn) and sugar down a chute (a whoosh of air). So the hum
 * is notes, and a crunch is hundreds of tiny cracks run together, never a few
 * apart.
 */
function crushing(out: Float32Array, rate: number, seconds: number, random: Random) {
  const deep = noise(out.length, rate, 120, random);
  const MOTORS = [[49, 0.07], [73, 0.06], [98, 0.075], [147, 0.05], [196, 0.035]];
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    let v = deep[i] * 0.08;
    MOTORS.forEach(([hz, level], m) => (v += level * (1 + 0.25 * Math.sin((TAU * ((m % 3) + 1) * t) / seconds + m * 2.3)) * Math.sin(TAU * hz * t + m)));
    out[i] = v;
  }
  const bubble = bubbles(out, rate);
  for (const at of scattered(6, seconds, random)) {
    // the rollers bite, slip and bite again, two to four times and never evenly
    const bites: [number, number, number][] = [];
    let length = 0;
    for (let k = 0, n = 2 + Math.floor(random() * 3); k < n; k++) {
      const long = 0.35 + random() * 0.45;
      bites.push([length, long, 0.7 + random() * 0.3]);
      length += long * (0.75 + random() * 0.3);
    }
    for (const [from, long, size] of bites) {
      const swell = (q: number) => Math.min(1, q * 7) * (1 - q) ** 0.6;
      // the weight of it, under the cracks
      burst(out, rate, at + from, long, 240, ringing(260, rate), random, (s) => 0.32 * size * swell(Math.min(1, s / long)));
      // the fibres: most cracks are faint and a few are sharp
      for (let t = 0; t < long; t += -Math.log(1 - random() * 0.98) * 0.006) {
        const level = size * swell(t / long) * (0.12 + 0.75 * random() ** 4);
        burst(out, rate, at + from + t, 0.02, 700 + random() * 900, ringing(1300, rate), random, (s) => level * Math.min(1, s * 2500) * Math.exp(-s * 230));
      }
    }
    // the juice runs out while the cane is still going through, and thins to drips
    const run = length + 0.9;
    for (let t = 0.35; t < run; ) {
      const q = t / run;
      bubble(at + t, 380 + random() * 520, 0.03 + random() * 0.035, (0.07 + random() * 0.09) * Math.min(1, (t - 0.3) * 3) * (1 - q * 0.6));
      t += -Math.log(1 - random() * 0.98) * (0.028 + 0.13 * q ** 3);
    }
  }
  // the pan: big thick bubbles, slower and deeper than a cooking pot's, often with a smaller one behind
  for (const at of scattered(17, seconds, random)) {
    bubble(at, 125 + random() * 50, 0.21 + random() * 0.12, 0.42 + random() * 0.18);
    if (random() < 0.5) bubble(at + 0.17 + random() * 0.12, 185 + random() * 60, 0.13, 0.24);
  }
}

/** Seconds between one start of the herd's loop and the next: long, so the same moo is not soon heard again. */
/**
 * A refinery: a furnace that rumbles low and steady, and oil coming to the boil in the glass column. Every so often a slug of fuel
 * goes down a pipe: a run of gulps, each lower than the last.
 */
function distilling(out: Float32Array, rate: number, seconds: number, random: Random) {
  const deep = noise(out.length, rate, 110, random);
  const fire = noise(out.length, rate, 165, random);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    // slow and slight: a strong swell sounds like rushing air
    const draught = 1 + 0.12 * Math.sin((TAU * 2 * t) / seconds) + 0.07 * Math.sin((TAU * 5 * t) / seconds + 1.4);
    out[i] = (0.22 * deep[i] + 0.2 * fire[i]) * draught;
  }
  const bubble = bubbles(out, rate);
  // the column: bubbles of every size, thick for a while and then thin
  for (let t = 0; t < seconds; ) {
    const thick = 0.5 + 0.5 * Math.sin((TAU * 3 * t) / seconds + 0.8);
    const small = random() < 0.62;
    bubble(t, small ? 330 + random() * 260 : 170 + random() * 90, small ? 0.05 + random() * 0.05 : 0.14 + random() * 0.08, (small ? 0.1 : 0.24) * (0.6 + random() * 0.5) * (0.6 + 0.5 * thick));
    t += -Math.log(1 - random() * 0.97) * (0.3 - 0.17 * thick);
  }
  // fuel down a pipe
  for (const at of scattered(4, seconds, random)) {
    const gulps = 4 + Math.floor(random() * 4);
    const from = 300 + random() * 70;
    for (let k = 0, t = at; k < gulps; k++, t += 0.12 + random() * 0.13) bubble(t, from * 0.9 ** k * (0.95 + random() * 0.1), 0.13 + random() * 0.05, 0.36 * (1 - k / (gulps + 3)));
  }
}

const HERD_SECONDS = 26;

/**
 * Cows in a dairy's field: five moos a loop, from three cows, with quiet in
 * between. A moo is a rough throat behind a shut mouth for a good while
 * ("mmm"), then a steady "ooo" that stays open until the breath runs out, on
 * nearly one note. A mouth that opens and shuts again over a rising and
 * falling note says "wow".
 */
export function herdLoop(rate: number, random: Random = Math.random): Float32Array {
  const out = new Float32Array(Math.round(rate * HERD_SECONDS));
  const cows = [112, 126, 98];
  scattered(5, HERD_SECONDS, random).forEach((at, k) => {
    const length = 1.9 + random() * 0.8;
    const note = cows[k % cows.length] * (0.97 + random() * 0.06);
    const n = Math.floor(length * rate);
    const hum = 0.24 + random() * 0.1;
    // the mouth hardly moves: [pitch, width, share while shut, share once open]
    const mouth = [[255, 80, 1, 0.2], [390, 100, 0.2, 1], [760, 130, 0.04, 1], [2250, 300, 0, 0.25]].map((m) => ({ m, y1: 0, y2: 0 }));
    const voice = new Float32Array(n);
    let turn = 0;
    let odd = false;
    let shake = 0;
    for (let i = 0; i < n; i++) {
      const q = i / n;
      // slides up into the note, holds it, and sags as the breath goes
      const f = note * (0.93 + 0.07 * Math.min(1, q / hum) - 0.16 * Math.max(0, (q - 0.72) / 0.28) ** 2) * (1 + shake);
      shake += (random() - 0.5) * 0.006 - shake * 0.01;
      turn += f / rate;
      if (turn >= 1) {
        turn -= 1;
        odd = !odd;
      }
      const open = smooth((q - hum) / 0.14);
      // every other beat of the throat is weaker, which makes the voice rough
      const throat = (1 - 2 * turn) * (odd ? 1 - 0.3 * open : 1) + (random() - 0.5) * 0.16 * open;
      let v = 0;
      for (const part of mouth) {
        const [hz, width, shut, wide] = part.m;
        const ring = ringing(width, rate);
        const y = throat * (1 - ring) + 2 * ring * Math.cos((TAU * hz) / rate) * part.y1 - ring * ring * part.y2;
        part.y2 = part.y1;
        part.y1 = y;
        v += y * (shut + (wide - shut) * open);
      }
      voice[i] = v * (0.5 + 0.5 * open) * smooth(q / 0.08) * (1 - smooth((q - 0.78) / 0.22));
    }
    const peak = voice.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    const size = 0.5 + random() * 0.2;
    strike(out, rate, at, length, (s) => ((voice[Math.floor(s * rate)] ?? 0) / peak) * size);
  });
  return out;
}

/** From 0 to 1, starting and ending gently. */
function smooth(v: number): number {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
}

/** Evens the sites out: the hall is mostly quiet, the factory never is. */
const LEVEL: Record<SoundId, number> = { banks: 1.6, oil: 1.1, cement: 1, tech: 1, power: 1.1, fertilizer: 1.2, autos: 1.2, textiles: 1.2, food: 1, pharma: 1.1, steel: 1, fuel: 0.95, sugar: 1.1, refinery: 1.1, gas: 1.12 };

const SITES: Record<SoundId, typeof bank> = { banks: bank, oil: pumpjack, cement: factory, tech: servers, power: station, fertilizer: bagging, autos: assembly, textiles: weaving, food: kitchen, pharma: dispensary, steel: steelworks, fuel: forecourt, sugar: crushing, refinery: distilling, gas: stoves };

export function siteLoop(id: SoundId, rate: number, random: Random = Math.random): Float32Array {
  const out = new Float32Array(Math.round(rate * LOOP_SECONDS[id]));
  SITES[id](out, rate, LOOP_SECONDS[id], random);
  return out.map((v) => v * LEVEL[id]);
}

export type LoopId = SoundId | 'herd';

/** Any of the loops: a kind of site, or the cows. */
export const drawLoop = (id: LoopId, rate: number) => (id === 'herd' ? herdLoop(rate) : siteLoop(id, rate));
