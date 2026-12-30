import { STATUE_AT } from '../config/layout';
import type { Lead } from '../engine/types';

/*
 * What the two bronze animals by the Exchange's doors say when you come up
 * close, drawn sample by sample like the loops. Each has a line for its own
 * kind of day, one for the other's, and a plain one when the market is even:
 * a smug moo and a cash register, or a sorry moo and a sad trombone; a deep
 * belly laugh, or a yawn and snoring.
 */

type Random = () => number;
export type Statue = 'bull' | 'bear';

const TAU = Math.PI * 2;
/** The sounds were tuned at this rate; at others the filters are adjusted to match. */
const TUNED = 44100;

function smooth(v: number): number {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
}
const mix = (a: number, b: number, q: number) => a + (b - a) * q;

/** A curve through points [share of the sound's length, value]. */
type Points = [number, number][];
const path = (points: Points) => (q: number) => {
  let i = 1;
  while (i < points.length - 1 && q > points[i][0]) i++;
  const [a, x] = points[i - 1];
  const [b, y] = points[i];
  return mix(x, y, smooth((q - a) / (b - a)));
};

interface Voice {
  /** Pitch in Hz, how open the mouth is (0–1) and loudness (0–1), over the sound's length. */
  pitch: (q: number) => number;
  open: (q: number) => number;
  loud: (q: number) => number;
  /** What the mouth lets through: [pitch shut, pitch open, width, share shut, share open]. */
  mouth: [number, number, number, number, number][];
  /** How much weaker every other beat of the throat is. */
  rough?: number;
  /** Breath in the voice, steady or over the sound's length, and how bright it is (0–1). */
  breath?: number | ((q: number) => number);
  bright?: number;
  /** How much the throat buzzes (0–1): 0 is only breath, as in an "h". */
  buzz?: (q: number) => number;
  /** Unsteadiness of the pitch, and a regular waver of it with its speed in Hz. */
  shake?: number;
  quaver?: number;
  quaverHz?: number;
  /** How much of the low end the lips hold back (0–1). */
  lips?: number;
  /** Where the throat gets duller, in Hz. */
  soft?: number;
}

/** A throat behind a mouth: a buzz shaped by a few resonances. Its loudest point is 1. */
function voice(rate: number, seconds: number, random: Random, v: Voice): Float32Array {
  const out = new Float32Array(Math.floor(seconds * rate));
  const { rough = 0, breath = 0, bright = 0.12, buzz = () => 1, shake = 0.006, quaver = 0, quaverHz = 5.5, lips = 0.93, soft = 9000 } = v;
  const step = TUNED / rate;
  const dull = 1 - Math.exp((-TAU * soft) / rate);
  const airy = 1 - (1 - bright) ** step;
  const hold = 1 - (1 - lips) * step;
  const parts = v.mouth.map((m) => ({ m, ring: Math.exp((-Math.PI * m[2]) / rate), y1: 0, y2: 0 }));
  let turn = 0;
  let odd = false;
  let drift = 0;
  let air = 0;
  let s1 = 0;
  let s2 = 0;
  let last = 0;
  for (let i = 0; i < out.length; i++) {
    const q = i / out.length;
    drift += (random() - 0.5) * shake * Math.sqrt(step) - drift * 0.01 * step;
    turn += (v.pitch(q) * (1 + drift) * (1 + quaver * Math.sin((TAU * quaverHz * i) / rate))) / rate;
    if (turn >= 1) {
      turn -= 1;
      odd = !odd;
    }
    const open = v.open(q);
    air += (random() * 2 - 1 - air) * airy;
    s1 += ((1 - 2 * turn) * (odd ? 1 - rough : 1) * buzz(q) + air * (typeof breath === 'number' ? breath : breath(q)) - s1) * dull;
    s2 += (s1 - s2) * dull;
    let sum = 0;
    for (const p of parts) {
      const [shutHz, openHz, , shut, wide] = p.m;
      const y = s2 * (1 - p.ring) + 2 * p.ring * Math.cos((TAU * mix(shutHz, openHz, open)) / rate) * p.y1 - p.ring * p.ring * p.y2;
      p.y2 = p.y1;
      p.y1 = y;
      sum += y * mix(shut, wide, open);
    }
    out[i] = (sum - hold * last) * v.loud(q);
    last = sum;
  }
  const peak = out.reduce((most, s) => Math.max(most, Math.abs(s)), 0) || 1;
  return out.map((s) => s / peak);
}

function add(out: Float32Array, rate: number, at: number, sound: Float32Array, level: number) {
  const from = Math.floor(at * rate);
  for (let i = 0; i < sound.length && from + i < out.length; i++) out[from + i] += sound[i] * level;
}
const drawn = (rate: number, seconds: number, f: (s: number) => number) => Float32Array.from({ length: Math.floor(seconds * rate) }, (_, i) => f(i / rate));

const moo = (rate: number, seconds: number, random: Random, pitch: Points, open: Points, loud: Points, more: Partial<Voice>) =>
  voice(rate, seconds, random, {
    pitch: path(pitch),
    open: path(open),
    loud: path(loud),
    mouth: [[255, 270, 80, 1, 0.35], [390, 450, 100, 0.25, 1.3], [720, 860, 130, 0.06, 2], [2250, 2300, 300, 0, 0.9]],
    rough: 0.2,
    breath: 0.2,
    lips: 0.8,
    ...more,
  });

/** An old cash register: the key's clack, two bells close together, and the drawer. */
function register(rate: number, random: Random): Float32Array {
  const out = new Float32Array(Math.floor(1.7 * rate));
  const k = 1 - 0.7 ** (TUNED / rate);
  let a = 0;
  add(out, rate, 0, drawn(rate, 0.09, (s) => {
    a += (random() * 2 - 1 - a) * k;
    return a * Math.exp(-s * 70) + 0.7 * Math.sin(TAU * 210 * s) * Math.exp(-s * 45);
  }), 0.5);
  for (const [at, level] of [[0.13, 0.275], [0.2, 0.23]])
    add(out, rate, at, drawn(rate, 1.4, (s) => Math.min(1, s * 700) * Math.exp(-s * 4.2) * (Math.sin(TAU * 1760 * s) + 0.5 * Math.exp(-s * 3) * Math.sin(TAU * 2637 * s) + 0.22 * Math.exp(-s * 7) * Math.sin(TAU * 4110 * s))), level);
  add(out, rate, 0.34, drawn(rate, 0.16, (s) => Math.sin(TAU * (150 - s * 300) * s) * Math.exp(-s * 28) * Math.min(1, s * 300)), 0.5);
  return out;
}

/** One "wah" of a muted trombone; the last one hangs on and wobbles. */
const wah = (rate: number, random: Random, hz: number, seconds: number, last: boolean) =>
  voice(rate, seconds, random, {
    pitch: path(last ? [[0, hz * 0.97], [0.08, hz], [0.6, hz], [1, hz * 0.9]] : [[0, hz * 0.96], [0.2, hz], [1, hz * 0.985]]),
    open: last ? (q) => smooth(q / 0.12) * (0.62 + 0.38 * Math.cos(TAU * q * seconds * 2.5)) * (1 - 0.5 * q) : path([[0, 0], [0.35, 1], [1, 0]]),
    loud: path([[0, 0], [0.06, 1], [last ? 0.65 : 0.7, 0.85], [1, 0]]),
    mouth: [[330, 650, 110, 1, 1], [620, 1300, 150, 0.5, 2.2], [2300, 2600, 300, 0.05, 1]],
    quaver: last ? 0.018 : 0,
    quaverHz: 5,
    shake: 0.002,
    lips: 0.8,
  });

const proudMoo = (rate: number, random: Random) =>
  moo(rate, 2.9, random, [[0, 92], [0.18, 104], [0.42, 150], [0.6, 138], [0.82, 142], [1, 118]], [[0, 0], [0.16, 0], [0.34, 1], [0.86, 1], [1, 0.35]], [[0, 0], [0.08, 0.45], [0.34, 1], [0.82, 0.9], [1, 0]], { quaver: 0.022, quaverHz: 4.6 });

const hum = (rate: number, random: Random) =>
  voice(rate, 1.7, random, {
    pitch: path([[0, 78], [0.25, 98], [0.55, 84], [1, 64]]),
    open: path([[0, 0], [1, 0.12]]),
    loud: path([[0, 0], [0.2, 1], [0.6, 0.7], [1, 0]]),
    mouth: [[240, 250, 80, 1, 1], [430, 440, 120, 0.8, 0.9], [1100, 1100, 250, 0.3, 0.3]],
    rough: 0.12,
    breath: 0.2,
    soft: 4000,
  });

/** Each "ha": when its "ah" starts, how long it lasts, its pitch and its loudness. */
type Ha = [number, number, number, number];
/**
 * "Ha ha ha": the mouth stays open and the pitch flat, since closing or sliding
 * makes it "ao". Each stops short, and a strong puff of breath leads into the
 * next: too weak, or run on from the last one, and the "h" is not heard.
 */
const laugh = (rate: number, random: Random, seconds: number, has: Ha[]) => {
  /** How far an "ah" is on at time `t`: quickly in, a little slower out. */
  const on = ([start, length]: Ha, t: number) => smooth((t - start) / 0.025) * (1 - smooth((t - start - length) / 0.04));
  const nearest = (t: number) => has[Math.max(0, has.filter((h) => t >= h[0] - 0.1).length - 1)];
  return voice(rate, seconds, random, {
    pitch: (q) => {
      const [start, length, hz] = nearest(q * seconds);
      return hz * (1 - 0.05 * smooth((q * seconds - start) / length));
    },
    open: () => 1,
    buzz: (q) => on(nearest(q * seconds), q * seconds),
    breath: (q) => 0.08 + 0.95 * (1 - on(nearest(q * seconds), q * seconds)),
    bright: 0.8,
    loud: (q) => {
      const t = q * seconds;
      const [start, length, , level] = nearest(t);
      return level * smooth((t - start + 0.1) / 0.07) * (1 - smooth((t - start - length) / 0.035));
    },
    mouth: [[700, 700, 110, 1, 1], [1180, 1180, 130, 1.1, 1.1], [2450, 2450, 200, 0.6, 0.6], [3400, 3400, 260, 0.7, 0.7]],
    rough: 0.08,
    soft: 7000,
    lips: 0.85,
  });
};

/** The bear's two laughs, taken in turn: from the belly, and slow and gloating like a villain. */
const LAUGHS: Ha[][] = [
  [
    [0.12, 0.13, 165, 1], [0.38, 0.11, 158, 0.95], [0.62, 0.11, 150, 0.95], [0.86, 0.11, 142, 0.9], [1.1, 0.12, 134, 0.85], [1.35, 0.12, 126, 0.75],
    [1.95, 0.14, 142, 0.9], [2.25, 0.14, 130, 0.8], [2.57, 0.15, 119, 0.7], [2.93, 0.19, 108, 0.6],
  ],
  [[0.12, 0.22, 128, 0.9], [0.62, 0.22, 128, 0.95], [1.12, 0.24, 124, 1], [1.7, 0.14, 138, 0.95], [1.99, 0.14, 130, 0.9], [2.28, 0.14, 122, 0.85], [2.58, 0.38, 112, 0.8]],
];

type Draw = (rate: number, random: Random, out: Float32Array, take: number) => void;

/** Seconds, and what to draw, by who leads: the bear (-1), nobody (0) or the bull (1). */
const LINES: Record<Statue, Record<Lead, [number, Draw]>> = {
  bull: {
    [1]: [4.7, (rate, random, out) => {
      add(out, rate, 0.05, proudMoo(rate, random), 0.62);
      add(out, rate, 2.95, register(rate, random), 0.75);
    }],
    [0]: [3, (rate, random, out) => add(out, rate, 0.05, proudMoo(rate, random), 0.55)],
    [-1]: [5.8, (rate, random, out) => {
      add(out, rate, 0.05, moo(rate, 1.75, random, [[0, 150], [0.25, 168], [0.6, 140], [1, 104]], [[0, 0], [0.22, 0], [0.42, 0.75], [0.7, 0.5], [1, 0]], [[0, 0], [0.12, 0.5], [0.4, 0.8], [0.75, 0.5], [1, 0]], { quaver: 0.03, quaverHz: 6, rough: 0.12 }), 0.4);
      [[2.2, 233, 0.42], [2.68, 220, 0.42], [3.16, 208, 0.42], [3.64, 196, 2.1]].forEach(([at, hz, length], i) => add(out, rate, at, wah(rate, random, hz, length, i === 3), 0.5));
    }],
  },
  bear: {
    [-1]: [3.7, (rate, random, out, take) => add(out, rate, 0, laugh(rate, random, 3.7, LAUGHS[take % LAUGHS.length]), 0.6)],
    [0]: [1.8, (rate, random, out) => add(out, rate, 0.05, hum(rate, random), 0.55)],
    [1]: [8.5, (rate, random, out) => {
      add(out, rate, 0.05, voice(rate, 2.7, random, {
        pitch: path([[0, 105], [0.3, 190], [0.5, 205], [0.75, 130], [1, 72]]),
        open: path([[0, 0], [0.35, 1], [0.6, 0.9], [1, 0]]),
        loud: path([[0, 0], [0.15, 0.35], [0.45, 1], [0.75, 0.6], [1, 0]]),
        mouth: [[300, 680, 120, 1, 1], [720, 1120, 150, 0.5, 1.1], [2300, 2450, 300, 0.05, 0.5]],
        rough: 0.15,
        breath: 0.6,
        shake: 0.012,
      }), 0.6);
      // in through the nose, out through the lips
      for (const at of [3.3, 5.95]) {
        add(out, rate, at, voice(rate, 1.15, random, {
          pitch: path([[0, 58], [0.6, 74], [1, 92]]),
          open: path([[0, 0], [0.7, 1], [1, 1]]),
          loud: path([[0, 0], [0.3, 0.55], [0.8, 1], [0.94, 0.8], [1, 0]]),
          mouth: [[260, 330, 90, 1, 0.9], [600, 820, 140, 0.6, 1.3], [1300, 1400, 250, 0.15, 0.6]],
          rough: 0.4,
          shake: 0.03,
          breath: 0.7,
          soft: 4000,
        }), 0.5);
        add(out, rate, at + 1.3, voice(rate, 1.1, random, {
          pitch: path([[0, 128], [1, 84]]),
          open: path([[0, 0.3], [1, 0]]),
          loud: path([[0, 0], [0.15, 1], [1, 0]]),
          mouth: [[300, 380, 120, 1, 1], [640, 760, 160, 0.4, 0.5]],
          breath: 3,
          soft: 2500,
        }), 0.3);
      }
    }],
  },
};

/** How many different ways a statue has of saying it. */
export const takesOf = (statue: Statue, lead: Lead) => (statue === 'bear' && lead === -1 ? LAUGHS.length : 1);

/** What a statue says when the market is led by `lead`. */
export function statueLine(statue: Statue, lead: Lead, rate: number, take = 0, random: Random = Math.random): Float32Array {
  const [seconds, draw] = LINES[statue][lead];
  const out = new Float32Array(Math.floor(seconds * rate));
  draw(rate, random, out, take);
  return out;
}

/** Close up: at least this zoom, about as near as flying to a company, and looking within this many tiles of one. Leaving takes a little more, so a nudge at the edge does not start it again. */
const CLOSE = { zoom: 3.4, tiles: 8 };
const LEAVE = { zoom: 3, tiles: 10 };
/** Seconds to stay before it speaks, so passing by is silent; between its lines while you stay; and before it speaks again to someone who left and came back. */
const SETTLE = 0.5;
const AGAIN = 20;
const BACK = 6;

export interface Visit {
  statue: Statue | null;
  since: number;
  /** When and in what market each last spoke. */
  spoke: Partial<Record<Statue, { at: number; lead: Lead }>>;
}

export const createVisit = (): Visit => ({ statue: null, since: 0, spoke: {} });

/** The statue the camera is up close to, if any. */
export function statueNear(l: { x: number; z: number; zoom: number }, current: Statue | null): Statue | null {
  for (const statue of ['bull', 'bear'] as const) {
    const { zoom, tiles } = statue === current ? LEAVE : CLOSE;
    const [x, z] = STATUE_AT[statue];
    if (l.zoom >= zoom && Math.hypot(x - l.x, z - l.z) <= tiles) return statue;
  }
  return null;
}

/** Follows the camera (`now` in seconds) and returns the statue that should speak at this moment, if any. */
export function visit(v: Visit, l: { x: number; z: number; zoom: number }, lead: Lead, now: number): Statue | null {
  const near = statueNear(l, v.statue);
  if (near !== v.statue) {
    v.statue = near;
    v.since = now;
  }
  if (!near || now - v.since < SETTLE) return null;
  const last = v.spoke[near];
  if (last) {
    // new since you arrived, or a new leader: soon; otherwise only now and then
    const fresh = last.at < v.since || last.lead !== lead;
    if (now - last.at < (fresh ? BACK : AGAIN)) return null;
  }
  v.spoke[near] = { at: now, lead };
  return near;
}
