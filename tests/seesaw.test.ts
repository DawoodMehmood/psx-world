import { describe, expect, it } from 'vitest';
import { bullShare, createSeesaw, lean, rock, TIP } from '../src/engine/seesaw';

/** Share of ten minutes the bull spends higher than the bear. */
function timeUp(breadth: number, dt = 1 / 60) {
  const s = createSeesaw();
  let up = 0;
  const steps = Math.round(600 / dt);
  for (let i = 0; i < steps; i++) {
    rock(s, breadth, dt);
    expect(Math.abs(s.tilt)).toBeLessThanOrEqual(TIP);
    if (s.tilt > 0) up++;
  }
  return up / steps;
}

describe('the bull and bear seesaw', () => {
  it('shares the time evenly when the market is even', () => {
    expect(timeUp(0)).toBeCloseTo(0.5, 1);
  });

  it('keeps the bull up longer the more companies are up, and the bear when they are down', () => {
    const shares = [-1, -0.3, 0, 0.3, 1].map((b) => timeUp(b));
    expect([...shares].sort((a, b) => a - b)).toEqual(shares);
    expect(timeUp(0.5)).toBeGreaterThan(0.8);
    expect(timeUp(-0.5)).toBeLessThan(0.2);
  });

  it('gives both a turn even in a broad rally or selloff', () => {
    expect(bullShare(1)).toBeLessThan(1);
    expect(bullShare(-1)).toBeGreaterThan(0);
  });

  it('comes to rest at the end of each turn instead of trembling', () => {
    const s = createSeesaw();
    for (let i = 0; i < 4.8 * 60; i++) rock(s, 0, 1 / 60);
    expect(s.tilt).toBeCloseTo(TIP, 3);
  });

  it('rocks the same on a slow computer', () => {
    expect(timeUp(0.3, 0.1)).toBeCloseTo(timeUp(0.3), 1);
  });

  it('with reduced motion settles leaning toward the winner', () => {
    for (const [breadth, sign] of [[0.6, 1], [0, 0], [-0.6, -1]]) {
      const s = createSeesaw();
      for (let i = 0; i < 600; i++) lean(s, breadth, 1 / 60);
      expect(s.tilt).toBeCloseTo(sign * TIP, 3);
    }
  });
});
