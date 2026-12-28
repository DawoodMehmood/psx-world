import { useSyncExternalStore } from 'react';

/*
 * Reduced motion (SPEC §15). When the system asks for it, nothing flashes,
 * sweeps or wobbles, bursts and showers are sparse and slow, everything on the
 * ground moves at half speed and the camera jumps instead of gliding. What the
 * city says stays the same: the same number of people and vehicles, the same
 * light, and a quieter version of every event.
 */

/** Speed of people, vehicles and machines, as a share of normal. */
export const CALM_PACE = 0.5;
/** Speed of event effects and rain, as a share of normal. */
export const CALM_EFFECT_SPEED = 0.35;
/** Share of an effect's particles that is kept. */
export const CALM_PARTICLES = 0.35;

const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
let forced: boolean | null = null;
const listeners = new Set<() => void>();

/** Whether motion is reduced right now. Cheap: safe to call every frame. */
export const isCalm = (): boolean => forced ?? query?.matches ?? false;

/** Follow a value other than the system's (tests and the dev console); null goes back to the system setting. */
export function forceCalm(value: boolean | null) {
  forced = value;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  query?.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    query?.removeEventListener('change', listener);
  };
}

/** `isCalm` for components: re-renders when the setting changes. */
export const useCalm = (): boolean => useSyncExternalStore(subscribe, isCalm, () => false);

/** Frame time for what lives on the ground. */
export const ambient = (dt: number) => (isCalm() ? dt * CALM_PACE : dt);
/** Clock for event effects. */
export const effectTime = (t: number) => (isCalm() ? t * CALM_EFFECT_SPEED : t);
/** A decorative wobble, flicker or sway around zero: gone when calm. */
export const wobble = (v: number) => (isCalm() ? 0 : v);
/** A blinking light: steadily on when calm. */
export const blink = (on: boolean) => isCalm() || on;
/** How many particles of `n` to draw. */
export const particles = (n: number, calm: boolean) => (calm ? Math.max(1, Math.round(n * CALM_PARTICLES)) : n);

if (import.meta.env?.DEV && typeof window !== 'undefined') (window as unknown as { __calm: typeof forceCalm }).__calm = forceCalm;
