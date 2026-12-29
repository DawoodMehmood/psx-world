import { describe, expect, it } from 'vitest';
import { BUSHES, behindLamp } from '../src/world/scene/parkPlan';

describe('park plan', () => {
  it('knows that the corner straight behind the back lamp is covered by it', () => {
    expect(behindLamp(-4.5, -4.5)).toBe(true);
    expect(behindLamp(4.5, 4.5)).toBe(false);
  });

  it('keeps every bush out from behind the lamp posts', () => {
    for (const [x, z] of BUSHES) expect(behindLamp(x, z), `${x}, ${z}`).toBe(false);
  });
});
