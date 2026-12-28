import { afterEach, describe, expect, it, vi } from 'vitest';
import { ambient, blink, CALM_EFFECT_SPEED, CALM_PACE, effectTime, forceCalm, isCalm, particles, wobble } from '../src/world/calm';

describe('reduced motion', () => {
  afterEach(() => forceCalm(null));

  it('is off without a system setting, and changes nothing then', () => {
    expect(isCalm()).toBe(false);
    expect([ambient(2), effectTime(2), wobble(0.7), blink(false), blink(true), particles(30, false)]).toEqual([2, 2, 0.7, false, true, 30]);
  });

  it('slows movement, stops wobbles and holds blinking lights on', () => {
    forceCalm(true);
    expect(ambient(2)).toBe(2 * CALM_PACE);
    expect(effectTime(2)).toBe(2 * CALM_EFFECT_SPEED);
    expect(wobble(0.7)).toBe(0);
    expect([blink(false), blink(true)]).toEqual([true, true]);
  });

  it('thins particles but always leaves one, so no event disappears', () => {
    expect(particles(60, true)).toBeLessThan(30);
    expect(particles(1, true)).toBe(1);
  });

  it('follows the system setting, including when it changes while the app is open', async () => {
    const query = { matches: true, addEventListener: () => {}, removeEventListener: () => {} };
    const matchMedia = vi.fn(() => query);
    vi.stubGlobal('window', { matchMedia });
    vi.resetModules();
    const calm = await import('../src/world/calm');
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    expect(calm.isCalm()).toBe(true);
    query.matches = false;
    expect(calm.isCalm()).toBe(false);
    vi.unstubAllGlobals();
  });
});
