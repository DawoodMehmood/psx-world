import { describe, expect, it } from 'vitest';
import { report, summarize, throttled } from '../src/perf/stats';

describe('performance test numbers', () => {
  it('turns frame times into fps, a low that reflects the slowest frames, and a hitch count', () => {
    const frames = [...Array(95).fill(16), ...Array(5).fill(100)];
    const r = summarize('View', { frames, renderMs: [4, 6], calls: [900, 1100], triangles: [500_000] });
    expect(r.fps).toBeCloseTo(1000 / 20.2, 1);
    expect(r.low).toBeCloseTo(10, 5);
    expect(r.hitches).toBe(5);
    expect([r.renderMs, r.calls, r.triangles]).toEqual([5, 1000, 500_000]);
  });

  it('copes with a step that drew nothing', () => {
    const r = summarize('Empty', { frames: [], renderMs: [], calls: [], triangles: [] });
    expect([r.fps, r.hitches, r.calls]).toEqual([0, 0, 0]);
  });

  it('flags a run the browser throttled, but not a slow city', () => {
    const step = (gap: number, draw: number) => summarize('View', { frames: [gap, gap], renderMs: [draw], calls: [1], triangles: [1] });
    expect(throttled([step(600, 7), step(600, 7)])).toBe(true);
    expect(report([], [step(600, 7)])).toContain('UNRELIABLE');
    expect(throttled([step(150, 100)])).toBe(false);
    expect(throttled([step(600, 7), step(16, 7)])).toBe(false);
    expect(throttled([])).toBe(false);
  });

  it('writes one line per step under the device', () => {
    const r = summarize('Opening view', { frames: [20, 20], renderMs: [5], calls: [960], triangles: [550_000] });
    expect(report(['Phone'], [r]).split('\n')).toEqual(['PSX World performance', 'Phone', '', 'Opening view: 50 fps, low 50, 0 hitches, draw 5.0 ms, 960 calls, 550k tris']);
  });
});
