import type { EngineCompany } from '../engine/company';
import type { MarketData } from '../engine/market';
import { TICKS_PER_DAY, type IndexPoint } from '../engine/types';

/** Where the made-up index starts. */
const START = 100_000;

/**
 * A stand-in for the KSE-100, for simulated data only: the value of every
 * company together, so it never contradicts the city. Real data brings the
 * index's own level and last close and does not use this.
 */
export function demoIndex(data: MarketData, companies: EngineCompany[]): IndexPoint[] {
  const shares = new Map(companies.map((c) => [c.ticker, c.sharesOutstanding]));
  const start = companies.reduce((a, c) => a + data.history[c.ticker].closes[data.history[c.ticker].closes.length - 1] * c.sharesOutstanding, 0);
  let prevClose = START;
  return data.observations.map((row, i) => {
    const level = (START * row.reduce((a, o) => a + o.price * shares.get(o.ticker)!, 0)) / start;
    const point = { level, prevClose };
    if (i % TICKS_PER_DAY === TICKS_PER_DAY - 1) prevClose = level;
    return point;
  });
}
