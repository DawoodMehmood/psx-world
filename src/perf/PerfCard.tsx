import { useEffect, useRef, useState } from 'react';
import type { RootState } from '@react-three/fiber';
import type { DirectionalLight, Object3D } from 'three';
import { isDefaultCells, isDefaultRoster } from '../config/roster';
import { CITY_HALF, lotCenter, VIEW_HALF } from '../config/layout';
import { TICKS_PER_DAY } from '../engine/types';
import { useRosterStore } from '../store/useRosterStore';
import { useSimStore } from '../store/useSimStore';
import { useWorldStore } from '../store/useWorldStore';
import { isCalm } from '../world/calm';
import { fitZoom, startZoom } from '../world/scene/WorldCanvas';
import { report, summarize, throttled, type Sample, type StepResult } from './stats';

/*
 * The ?perf benchmark: takes the city through a few views and measures each,
 * so a phone can report on itself. Nothing is sent anywhere; the result is
 * only shown, with a button to copy it. The last two steps are diagnostic:
 * if one is much faster than "Opening view", pixels or shadows are the limit.
 */

interface Step {
  name: string;
  /** Zoom as a multiple of zoom 1 (VIEW_HALF in layout.ts); unset is the opening view. */
  zoom?: number;
  at?: [number, number];
  /** Scenario tick to show. */
  index?: number;
  /** Pan around and play the scenario at 4×, as someone using it would. */
  moving?: boolean;
  dpr?: number;
  shadows?: boolean;
}

const tick = (day: number, t = 0) => (day - 1) * TICKS_PER_DAY + t;

const STEPS: Step[] = [
  { name: 'Opening view' },
  { name: 'Whole city', zoom: VIEW_HALF / CITY_HALF },
  { name: 'Close up', zoom: 3.4, at: lotCenter('cement', 0) },
  { name: 'Storm, day 15', index: tick(15, 6) },
  { name: 'Day 40', index: tick(40) },
  { name: 'Panning and playing', index: tick(5), zoom: 2, moving: true },
  { name: 'Low resolution', dpr: 1 },
  { name: 'No shadows', shadows: false },
];
const SETTLE_MS = 1500;
const MEASURE_MS = 3000;

const world = () => (window as unknown as { __psx?: RootState }).__psx;

function deviceLines(s: RootState): string[] {
  const gl = s.gl.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) as string;
  return [
    navigator.userAgent,
    `GPU: ${gpu}`,
    `Screen: ${window.innerWidth}×${window.innerHeight} at ${window.devicePixelRatio}× (drawn at ${s.gl.getPixelRatio()}×), ${navigator.hardwareConcurrency ?? '?'} cores`,
    `Reduced motion: ${isCalm() ? 'on' : 'off'}; companies: ${isDefaultRoster(useRosterStore.getState().roster) && isDefaultCells(useRosterStore.getState().cells) ? 'default' : 'swapped'}`,
  ];
}

/** Runs every step in turn. Rejects when `signal` aborts or the page is hidden, since a hidden page draws nothing. */
async function runAll(s: RootState, onStep: (i: number) => void, signal: AbortSignal): Promise<StepResult[]> {
  const sim = useSimStore.getState();
  const suns: DirectionalLight[] = [];
  s.scene.traverse((o: Object3D) => {
    if ((o as DirectionalLight).isDirectionalLight) suns.push(o as DirectionalLight);
  });
  const nextFrame = () =>
    new Promise<number>((resolve, reject) => {
      const stop = () => reject(new Error(signal.aborted ? 'stopped' : 'hidden'));
      if (signal.aborted || document.hidden) return stop();
      const id = requestAnimationFrame((t) => {
        document.removeEventListener('visibilitychange', stop);
        signal.removeEventListener('abort', stop);
        resolve(t);
      });
      const cancel = () => {
        cancelAnimationFrame(id);
        stop();
      };
      document.addEventListener('visibilitychange', cancel, { once: true });
      signal.addEventListener('abort', cancel, { once: true });
    });

  const dpr = s.gl.getPixelRatio();
  let sample: Sample | null = null;
  const render = s.gl.render;
  s.gl.render = function (...args: Parameters<typeof render>) {
    const t0 = performance.now();
    render.apply(s.gl, args);
    if (!sample) return;
    sample.renderMs.push(performance.now() - t0);
    sample.calls.push(s.gl.info.render.calls);
    sample.triangles.push(s.gl.info.render.triangles);
  };

  /** Hold the step's camera: called every frame, so a resize or a stray touch can't change the test. */
  const aim = (step: Step, seconds: number) => {
    const { width, height } = s.size;
    const zoom = step.zoom ? fitZoom(width, height) * step.zoom : startZoom(width, height);
    let [x, z] = step.at ?? [0, 0];
    if (step.moving) {
      x += Math.sin(seconds) * 22;
      z += Math.cos(seconds * 0.8) * 22;
    }
    const target = (world()?.controls as unknown as { target?: { set: (x: number, y: number, z: number) => void } } | null)?.target;
    target?.set(x, 0, z);
    s.camera.position.set(x + 100, 100, z + 100);
    s.camera.zoom = zoom;
    s.camera.updateProjectionMatrix();
  };

  const results: StepResult[] = [];
  try {
    for (const [i, step] of STEPS.entries()) {
      onStep(i);
      sim.setPlaying(false);
      sim.setSpeed(4);
      sim.setIndex(step.index ?? 0);
      if (step.moving) sim.setPlaying(true);
      s.setDpr(step.dpr ?? dpr);
      suns.forEach((l) => (l.castShadow = step.shadows ?? true));
      const start = await nextFrame();
      let last = start;
      const got: Sample = { frames: [], renderMs: [], calls: [], triangles: [] };
      while (last - start < SETTLE_MS + MEASURE_MS) {
        const now = await nextFrame();
        aim(step, (now - start) / 1000);
        if (now - start > SETTLE_MS) {
          if (sample) got.frames.push(now - last);
          sample = got;
        }
        last = now;
      }
      sample = null;
      results.push(summarize(step.name, got));
    }
  } finally {
    s.gl.render = render;
    s.setDpr(dpr);
    suns.forEach((l) => (l.castShadow = true));
    sim.reset();
    sim.setSpeed(1);
    aim(STEPS[0], 0);
  }
  return results;
}

type Phase = { at: 'ready'; note?: string } | { at: 'running'; step: number } | { at: 'done'; results: StepResult[]; text: string };

/** Takes the player bar's place while ?perf is in the address. */
export function PerfCard() {
  const [phase, setPhase] = useState<Phase>({ at: 'ready' });
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const start = async () => {
    const s = world();
    if (!s) return setPhase({ at: 'ready', note: 'The city is still loading. Try again in a moment.' });
    useWorldStore.setState({ selectedTicker: null, selectedSector: null, showLegend: false, showLab: false });
    setCopied('no');
    const ctl = (abort.current = new AbortController());
    try {
      const device = deviceLines(s);
      const results = await runAll(s, (step) => setPhase({ at: 'running', step }), ctl.signal);
      setPhase({ at: 'done', results, text: report(device, results) });
    } catch (e) {
      const reason = (e as Error).message;
      if (reason !== 'stopped' && reason !== 'hidden') throw e;
      setPhase({ at: 'ready', note: reason === 'hidden' ? 'Stopped because the page was hidden. Keep it on screen while it runs.' : 'Stopped.' });
    }
  };
  const copy = (text: string) => {
    if (!navigator.clipboard) return setCopied('failed');
    navigator.clipboard.writeText(text).then(
      () => setCopied('yes'),
      () => setCopied('failed'),
    );
  };

  return (
    <div className="panel perf" role="region" aria-label="Performance test">
      {phase.at === 'ready' && (
        <>
          <strong>Performance test</strong>
          <p>{phase.note ?? `Takes about ${Math.round((STEPS.length * (SETTLE_MS + MEASURE_MS)) / 1000)} seconds. Turn off low power mode, keep this page on screen and don't touch the map. Nothing is sent anywhere.`}</p>
          <button onClick={() => void start()}>Start</button>
        </>
      )}
      {phase.at === 'running' && (
        <>
          <strong>
            {phase.step + 1} of {STEPS.length}: {STEPS[phase.step].name}
          </strong>
          <button onClick={() => abort.current?.abort()}>Stop</button>
        </>
      )}
      {phase.at === 'done' && (
        <>
          {throttled(phase.results) && <p>The browser limited the frame rate, so these numbers don't count. Bring the page to the front and run it again.</p>}
          <table>
            <thead>
              <tr>
                <th>View</th>
                <th>fps</th>
                <th>Low</th>
                <th>Hitches</th>
              </tr>
            </thead>
            <tbody>
              {phase.results.map((r) => (
                <tr key={r.name}>
                  <td>{r.name}</td>
                  <td>{r.fps.toFixed(0)}</td>
                  <td>{r.low.toFixed(0)}</td>
                  <td>{r.hitches}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {copied === 'failed' && <textarea readOnly value={phase.text} onFocus={(e) => e.target.select()} aria-label="Result to copy" />}
          <button onClick={() => copy(phase.text)}>{copied === 'yes' ? 'Copied' : copied === 'failed' ? 'Copy it from the box' : 'Copy result'}</button>
          <button onClick={() => void start()}>Run again</button>
        </>
      )}
    </div>
  );
}
