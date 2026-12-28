/* Pure helpers for the ?perf benchmark, so the numbers can be tested. */

export interface Sample {
  /** Milliseconds between frames. */
  frames: number[];
  /** Milliseconds spent issuing each frame's draw calls (CPU, not GPU). */
  renderMs: number[];
  calls: number[];
  triangles: number[];
}

export interface StepResult {
  name: string;
  fps: number;
  /** Frame rate of the slowest 5% of frames: how the stutters feel. */
  low: number;
  /** Frames that took over 50 ms: visible hitches. */
  hitches: number;
  renderMs: number;
  calls: number;
  triangles: number;
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function summarize(name: string, s: Sample): StepResult {
  const sorted = [...s.frames].sort((a, b) => b - a);
  const worst = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.05)));
  const rate = (ms: number) => (ms > 0 ? 1000 / ms : 0);
  return {
    name,
    fps: rate(mean(s.frames)),
    low: rate(mean(worst)),
    hitches: s.frames.filter((ms) => ms > 50).length,
    renderMs: mean(s.renderMs),
    calls: Math.round(mean(s.calls)),
    triangles: Math.round(mean(s.triangles)),
  };
}

/**
 * Whether the browser, not the city, set the pace: frames far apart in every
 * view although drawing took only a fraction of the time. Browsers do this to
 * pages they consider in the background.
 */
export const throttled = (steps: StepResult[]) => steps.length > 0 && steps.every((r) => r.fps < 10 && r.renderMs * r.fps < 200);

/** Plain text to paste into a chat. */
export function report(device: string[], steps: StepResult[]): string {
  const rows = steps.map((r) => `${r.name}: ${r.fps.toFixed(0)} fps, low ${r.low.toFixed(0)}, ${r.hitches} hitches, draw ${r.renderMs.toFixed(1)} ms, ${r.calls} calls, ${Math.round(r.triangles / 1000)}k tris`);
  return ['PSX World performance', ...device, ...(throttled(steps) ? ['UNRELIABLE: the browser limited the frame rate'] : []), '', ...rows].join('\n');
}
