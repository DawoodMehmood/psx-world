import { Cyl } from '../kit';
import { PLINTH } from './parkPlan';

/** The round paving every district landmark stands on: two steps, the same size in every park. Use it inside `<Static>`; the landmark stands at `PLINTH.top`. */
export function Plinth({ edge, top }: { edge: string; top: string }) {
  return (
    <>
      <Cyl r={PLINTH.r} h={PLINTH.top / 2} color={edge} />
      <Cyl r={PLINTH.floor} h={PLINTH.top / 2} at={[0, PLINTH.top / 2, 0]} color={top} />
    </>
  );
}
