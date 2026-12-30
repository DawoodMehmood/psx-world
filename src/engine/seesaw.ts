/*
 * How the seesaw in front of the Exchange moves. It never stops rocking, and
 * the market decides who stays up longer: the bull when most companies are up,
 * the bear when most are down. Pure numbers, so it can be tested.
 */

/** One full rock, both turns together, in seconds. */
export const ROCK = 10;
/** The furthest the plank tips, in radians: an end then touches the ground. */
export const TIP = 0.24;
/** The loser still gets this share of the time in the air. */
const LEAST = 0.1;
/** How fast it tips, in radians per second per second: slow and heavy. */
const PULL = 0.55;
/** Speed kept, turned round, when an end meets the ground. */
const BOUNCE = 0.3;

/** Share of the time the bull is up, from the market's breadth (-1 to +1): half when even, nearly always in a broad rally. */
export const bullShare = (breadth: number) => Math.max(LEAST, Math.min(1 - LEAST, 0.5 + breadth * 0.8));

export interface Seesaw {
  /** Where in the rock it is, 0 to 1: the bull's turn first. */
  phase: number;
  /** Positive when the bull is up. */
  tilt: number;
  speed: number;
}

export const createSeesaw = (): Seesaw => ({ phase: 0, tilt: 0, speed: 0 });

/** Moves it on by `dt` seconds. */
export function rock(s: Seesaw, breadth: number, dt: number) {
  s.phase = (s.phase + dt / ROCK) % 1;
  const pull = s.phase < bullShare(breadth) ? PULL : -PULL;
  s.speed += pull * dt;
  s.tilt += s.speed * dt;
  if (Math.abs(s.tilt) >= TIP) {
    s.tilt = Math.sign(s.tilt) * TIP;
    // too slow to bounce: it rests there
    s.speed = Math.abs(s.speed) < 0.06 ? 0 : -s.speed * BOUNCE;
  }
}

/** With reduced motion it does not rock: it leans toward the winner, level when the market is even. */
export function lean(s: Seesaw, breadth: number, dt: number) {
  const to = Math.max(-1, Math.min(1, breadth * 2)) * TIP;
  s.tilt += (to - s.tilt) * (1 - Math.exp(-dt * 1.5));
  s.speed = 0;
}
