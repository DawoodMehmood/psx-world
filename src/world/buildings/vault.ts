import { BANK } from './siteFootprints';

/*
 * The bank's vault as plain numbers, so tests can check it: coins roll out of
 * the counting machine and line up, the door's wheel spins, the door swings
 * open, they roll in, and it shuts again. One round takes p from 0 to 1.
 */

export const COINS = 7;
export const COIN_R = 0.27;
/** How far apart they roll. */
const GAP = 0.6;
/** Radius of the bend from the track along the front to the one into the vault. */
const BEND = 0.45;

const { sorter, track, strongroom } = BANK;
const VAULT_X = strongroom.at[0];
const START = sorter.at[0] - sorter.w / 2;
const STRAIGHT = START - (VAULT_X + BEND);
const ARC = (Math.PI / 2) * BEND;
/** The coins roll this far into the vault: by then its front wall hides them from the camera. */
export const INSIDE_Z = strongroom.at[1] + strongroom.d / 2 - 1.1;
export const TRACK_LENGTH = STRAIGHT + ARC + (track.z - BEND - INSIDE_Z);
/** Where the first coin waits: clear of the bend. */
const WAIT = STRAIGHT - 0.1;

const smooth = (f: number) => {
  const c = Math.min(1, Math.max(0, f));
  return c * c * (3 - 2 * c);
};
const between = (p: number, a: number, b: number) => smooth((p - a) / (b - a));

/** Ground position and heading (turn about y of a coin whose faces point along z) after `s` along the track. */
export function trackAt(s: number): { x: number; z: number; turn: number } {
  if (s <= STRAIGHT) return { x: START - s, z: track.z, turn: 0 };
  if (s <= STRAIGHT + ARC) {
    const a = (s - STRAIGHT) / BEND;
    return { x: VAULT_X + BEND - Math.sin(a) * BEND, z: track.z - BEND + Math.cos(a) * BEND, turn: -a };
  }
  return { x: VAULT_X, z: track.z - BEND - (s - STRAIGHT - ARC), turn: -Math.PI / 2 };
}

/** How far coin `i` has rolled at `p`: below 0 it is still in the machine, past the track's end it is in the vault. */
export function coinAt(i: number, p: number): number {
  const out = between(p, 0, 0.34) * (WAIT + 0.3) - 0.3 - i * GAP;
  return out + between(p, 0.5, 0.86) * (TRACK_LENGTH - WAIT + (COINS - 1) * GAP + 0.1);
}

/** How far the door is open, 0 to 1. */
export const doorAt = (p: number) => between(p, 0.42, 0.52) - between(p, 0.87, 0.97);
/** Turns of the wheel on it: it unlocks before the door opens and locks after. */
export const wheelAt = (p: number) => between(p, 0.33, 0.43) * 1.5 - between(p, 0.95, 1) * 1.5;
