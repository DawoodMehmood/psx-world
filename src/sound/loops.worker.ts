import { drawLoop, type LoopId } from './loops';

/* Draws the sound loops away from the page, which would freeze for about two seconds if it did this itself. */

const page = self as unknown as { onmessage: (e: MessageEvent<{ ids: LoopId[]; rate: number }>) => void; postMessage: (m: unknown, give: Transferable[]) => void };

page.onmessage = ({ data: { ids, rate } }) => {
  for (const id of ids) {
    const loop = drawLoop(id, rate);
    page.postMessage({ id, loop }, [loop.buffer]);
  }
};
