import { drawLoop, type LoopId } from './loops';
import { SOUNDS } from './spatial';

/** Samples a second in the loops: nothing in them is above 6 kHz, and half the usual rate is half the work. */
export const LOOP_RATE = 24000;

let waiting: Map<LoopId, Promise<Float32Array>> | null = null;

/**
 * Starts drawing every loop in the background, if that has not been done yet. Called soon
 * after the page opens, so that they are ready by the time anyone turns the sound on.
 */
export function drawLoops(): Map<LoopId, Promise<Float32Array>> {
  if (waiting) return waiting;
  const ids: LoopId[] = [...SOUNDS, 'herd'];
  const done = new Map<LoopId, (loop: Float32Array) => void>();
  waiting = new Map(ids.map((id) => [id, new Promise<Float32Array>((resolve) => done.set(id, resolve))]));
  const worker = new Worker(new URL('./loops.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<{ id: LoopId; loop: Float32Array }>) => {
    done.get(data.id)?.(data.loop);
    done.delete(data.id);
    if (!done.size) worker.terminate();
  };
  // no background thread to be had: draw what is left here, one at a time so that the page can breathe in between
  worker.onerror = () => {
    worker.terminate();
    const next = () => {
      const [id, resolve] = done.entries().next().value ?? [];
      if (!id || !resolve) return;
      done.delete(id);
      resolve(drawLoop(id, LOOP_RATE));
      setTimeout(next, 100);
    };
    next();
  };
  worker.postMessage({ ids, rate: LOOP_RATE });
  return waiting;
}
