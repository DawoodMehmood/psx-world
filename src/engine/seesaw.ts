import type { Lead } from './types';

/*
 * How the seesaw in front of the Exchange moves. The one the market favours,
 * the bull when the index is above its last close and the bear when it is
 * below, goes up and stays up; the other pushes off now and then but never
 * gets level. When it is too close to call, the plank rocks a little around
 * level. Pure numbers, so it can be tested.
 */

/** The furthest the plank tips, in radians: an end then touches the ground. */
export const TIP = 0.24;
/** How fast it tips, in radians per second per second: slow and heavy. */
const PULL = 0.55;
/** Speed kept, turned round, when an end meets the ground. */
const BOUNCE = 0.3;
/** Seconds between pushes by the one on the ground, and how hard they are. */
export const PUSH_EVERY = 6;
const PUSH = 0.3;
/** Rocking when nobody leads: seconds a round, and how far of the full tip. */
const EVEN_ROUND = 6;
const EVEN_REACH = 0.3;

export interface Seesaw {
  /** Seconds since the last push, or into the even rocking. */
  clock: number;
  /** Positive when the bull is up. */
  tilt: number;
  speed: number;
}

export const createSeesaw = (): Seesaw => ({ clock: 0, tilt: 0, speed: 0 });

/** Moves it on by `dt` seconds. */
export function rock(s: Seesaw, lead: Lead, dt: number) {
  s.clock += dt;
  if (lead === 0) {
    const to = Math.sin((s.clock / EVEN_ROUND) * Math.PI * 2) * TIP * EVEN_REACH;
    s.speed += ((to - s.tilt) * 4 - s.speed * 4) * dt;
    s.tilt += s.speed * dt;
    return;
  }
  const down = s.tilt * lead >= TIP - 1e-6 && s.speed === 0;
  if (down && s.clock < PUSH_EVERY) return;
  if (down) {
    s.speed = -lead * PUSH;
    s.clock = 0;
  }
  s.speed += lead * PULL * dt;
  s.tilt += s.speed * dt;
  if (s.tilt * lead >= TIP) {
    s.tilt = lead * TIP;
    // too slow to bounce: it rests there
    s.speed = Math.abs(s.speed) < 0.06 ? 0 : -s.speed * BOUNCE;
  }
  s.tilt = Math.max(-TIP, Math.min(TIP, s.tilt));
}

/** With reduced motion nothing rocks or bounces: it leans to the winner, level when it is too close to call. */
export function lean(s: Seesaw, lead: Lead, dt: number) {
  s.tilt += (lead * TIP - s.tilt) * (1 - Math.exp(-dt * 1.5));
  s.speed = 0;
}
