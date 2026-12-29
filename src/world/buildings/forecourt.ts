import { FUEL } from './siteFootprints';
import { STREET_X } from './sitePlan';

/*
 * The cars at a petrol station, as plain numbers (no React or Three), so tests
 * can check that they never touch. A car comes in from the side street, stops
 * at the furthest free pump, fills up, goes round the end of the island and
 * leaves the way it came. No one overtakes, so when all pumps are taken a
 * queue forms by itself.
 */

/** From the middle of one car to the middle of the next, at the least. */
export const CAR_GAP = 1.15;
const PACE = 1.5;
const PICK_UP = 2.2;
/** Seconds at the pump, and out of sight before the next visit. */
const FILL = [5, 9];
const AWAY = [1, 5];

const { front, back, turn, out } = FUEL.road;
const TURN_R = (front - back) / 2;
/** Where the way out swings over to the gap between the truck bays. */
const SWING = [9.3, 11.1];

/** The road as points a few hundredths apart: [x, z, distance from its start]. */
const ROAD: [number, number, number][] = (() => {
  const points: [number, number][] = [];
  for (let x = STREET_X; x > turn; x -= 0.05) points.push([x, front]);
  for (let a = 0; a < Math.PI; a += 0.06) points.push([turn - Math.sin(a) * TURN_R, front - TURN_R + Math.cos(a) * TURN_R]);
  for (let x = turn; x < STREET_X; x += 0.05) {
    const f = Math.max(0, Math.min(1, (x - SWING[0]) / (SWING[1] - SWING[0])));
    points.push([x, back + (out - back) * f * f * (3 - 2 * f)]);
  }
  let along = 0;
  return points.map(([x, z], i) => {
    if (i > 0) along += Math.hypot(x - points[i - 1][0], z - points[i - 1][1]);
    return [x, z, along];
  });
})();
export const ROAD_LENGTH = ROAD[ROAD.length - 1][2];
/** How far along the road each pump is, the first one reached first. */
export const PUMP_AT = FUEL.pumps.map((x) => STREET_X - x);

/** The place `s` along the road, and the way a car there faces (its nose is along +x at yaw 0). */
export function roadAt(s: number): { x: number; z: number; yaw: number } {
  let lo = 0;
  let hi = ROAD.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ROAD[mid][2] <= s) lo = mid;
    else hi = mid;
  }
  const [a, b] = [ROAD[lo], ROAD[hi]];
  const f = Math.max(0, Math.min(1, (s - a[2]) / (b[2] - a[2] || 1)));
  return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, yaw: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) };
}

export interface StationCar {
  state: 'away' | 'in' | 'fill' | 'out';
  s: number;
  v: number;
  /** Seconds left at the pump or away. */
  wait: number;
  /** Which pump it is at, while it fills. */
  pump: number;
  /** Visits so far, so that no two waits are the same. */
  visits: number;
}

export const newCars = (n: number): StationCar[] => Array.from({ length: n }, (_, i) => ({ state: 'away', s: 0, v: 0, wait: i * 0.9, pump: -1, visits: i * 7 }));

const between = ([a, b]: number[], k: number) => a + (b - a) * (((k * 0.618034) % 1 + 1) % 1);

/** Moves every car on by `dt` seconds. `want` is how many may be on the site; `pumps` how many of the pumps work, counted from the furthest. */
export function stepCars(cars: StationCar[], dt: number, want: number, pumps = PUMP_AT.length) {
  const on = cars.filter((c) => c.state !== 'away').sort((a, b) => b.s - a.s);
  const nearest = PUMP_AT.length - pumps;
  /** The furthest pump the next car back can still get to. */
  let free = PUMP_AT.length - 1;
  let ahead = Infinity;
  for (const c of on) {
    let stop = ahead - CAR_GAP;
    if (c.state === 'fill') {
      free = c.pump - 1;
      c.wait -= dt;
      if (c.wait <= 0) c.state = 'out';
    } else if (c.state === 'in') {
      // with no pump left it waits behind the cars ahead
      if (free >= nearest && c.s <= PUMP_AT[free] + 1e-6) stop = Math.min(stop, PUMP_AT[free]);
      else stop = Math.min(stop, PUMP_AT[nearest] - CAR_GAP);
      const mine = free;
      if (mine >= nearest) free--;
      if (mine >= nearest && PUMP_AT[mine] - c.s < 0.02) {
        c.state = 'fill';
        c.pump = mine;
        c.s = PUMP_AT[mine];
        c.v = 0;
        c.wait = between(FILL, c.visits);
      }
    }
    if (c.state === 'in' || c.state === 'out') {
      c.v = Math.min(PACE, c.v + PICK_UP * dt, Math.max(0, stop - c.s) * 2.6 + 0.02);
      c.s = Math.max(c.s, Math.min(c.s + c.v * dt, stop));
      if (c.s >= ROAD_LENGTH) {
        c.state = 'away';
        c.visits++;
        c.wait = between(AWAY, c.visits);
      }
    }
    if (c.state !== 'away') ahead = c.s;
  }
  let here = on.filter((c) => c.state !== 'away').length;
  for (const c of cars) {
    if (c.state !== 'away') continue;
    c.wait -= dt;
    if (c.wait > 0 || here >= want || ahead < CAR_GAP) continue;
    Object.assign(c, { state: 'in', s: 0, v: PACE, pump: -1 });
    ahead = 0;
    here++;
  }
}
