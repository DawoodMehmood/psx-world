import type { EngineCompany } from '../engine/company';
import type { MarketData } from '../engine/market';
import { TICKS_PER_DAY, type Observation } from '../engine/types';

/*
 * The adapter for real PSX data (SPEC §13): a snapshot of daily prices in, the
 * engine's MarketData out. Pure, and not connected to any feed or to the app.
 * The snapshot format is described in DESIGN.md §10.
 */

/** One company's trading day, as published: not adjusted for splits or bonus issues. */
export interface PsxBar {
  /** Trading day, YYYY-MM-DD. */
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  /** Shares traded. */
  volume: number;
  /** Ticks (0–7, inclusive) during which trading was halted. */
  halt?: [number, number];
  /** A dividend was announced this day. */
  dividend?: boolean;
}

export interface PsxCompany {
  /** Shares in issue now, after every split below. */
  shares: number;
  /** Oldest first. A trading day with no bar means nothing traded: the last close stands. */
  bars: PsxBar[];
  /** Splits and bonus issues: from `date` on, each old share is `factor` shares (a 20% bonus is 1.2). */
  splits?: { date: string; factor: number }[];
}

export interface PsxSnapshot {
  format: 1;
  /** Who the data came from, for the credit line. */
  source: string;
  companies: Record<string, PsxCompany>;
}

const BILLION = 1e9;
const isDate = (s: unknown) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isPositive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** What is wrong with one company's data; empty when it can be used. */
function problemsOf(ticker: string, c: PsxCompany | undefined): string[] {
  if (!c) return [`${ticker}: missing`];
  const out: string[] = [];
  if (!isPositive(c.shares)) out.push(`${ticker}: shares must be above 0`);
  c.splits?.forEach((s) => {
    if (!isDate(s.date) || !isPositive(s.factor)) out.push(`${ticker}: bad split on ${s.date}`);
  });
  c.bars.forEach((b, i) => {
    const at = `${ticker} ${b.date}`;
    if (!isDate(b.date)) out.push(`${at}: bad date`);
    if (i > 0 && b.date <= c.bars[i - 1].date) out.push(`${at}: bars must be oldest first, one per day`);
    if (![b.open, b.high, b.low, b.close].every(isPositive)) out.push(`${at}: prices must be above 0`);
    else if (b.low > Math.min(b.open, b.close) || b.high < Math.max(b.open, b.close)) out.push(`${at}: open and close must be between low and high`);
    if (!(Number.isFinite(b.volume) && b.volume >= 0)) out.push(`${at}: volume must be 0 or more`);
    if (b.halt && !(b.halt[0] >= 0 && b.halt[0] <= b.halt[1] && b.halt[1] < TICKS_PER_DAY)) out.push(`${at}: halt must be ticks 0 to ${TICKS_PER_DAY - 1}`);
  });
  return out;
}

/** Restates the bars in today's shares, so a split is not a crash. */
function adjusted(c: PsxCompany): PsxBar[] {
  return c.bars.map((b) => {
    const f = (c.splits ?? []).reduce((x, s) => (b.date < s.date ? x * s.factor : x), 1);
    return { ...b, open: b.open / f, high: b.high / f, low: b.low / f, close: b.close / f, volume: b.volume * f };
  });
}

/**
 * A day's prices tick by tick. Daily data only has four prices, so the order
 * and timing in between are assumed: open, the extreme against the day's
 * move, the other extreme, close.
 */
export function pathOf({ open, high, low, close }: Pick<PsxBar, 'open' | 'high' | 'low' | 'close'>): number[] {
  const stops: [number, number][] = [[0, open], [2, close >= open ? low : high], [5, close >= open ? high : low], [TICKS_PER_DAY - 1, close]];
  return Array.from({ length: TICKS_PER_DAY }, (_, tick) => {
    const i = Math.max(1, stops.findIndex(([t]) => t >= tick));
    const [t0, p0] = stops[i - 1];
    const [t1, p1] = stops[i];
    return p0 + ((p1 - p0) * (tick - t0)) / (t1 - t0);
  });
}

function dayOf(ticker: string, day: number, bar: PsxBar | undefined, prevClose: number): Observation[] {
  const path = bar ? pathOf(bar) : null;
  const isHalted = (tick: number) => !!bar?.halt && tick >= bar.halt[0] && tick <= bar.halt[1];
  const open = Array.from({ length: TICKS_PER_DAY }, (_, t) => t).filter((t) => !isHalted(t)).length;
  let price = prevClose;
  return Array.from({ length: TICKS_PER_DAY }, (_, tick) => {
    const halted = isHalted(tick);
    if (path && !halted) price = path[tick];
    return { ticker, day, tick, price, volume: bar && !halted ? bar.volume / open : 0, halted, dividend: !!bar?.dividend && tick === 0 };
  });
}

/**
 * Replays the last `days` trading days of a snapshot; everything before them
 * is history. Returns the companies too, with the snapshot's share counts, to
 * pass to runMarket. Throws with the list of problems if any data is unusable.
 */
export function psxMarket(snapshot: PsxSnapshot, companies: EngineCompany[], days: number): { data: MarketData; companies: EngineCompany[] } {
  if (snapshot.format !== 1) throw new Error(`PSX snapshot: unknown format ${String(snapshot.format)}`);
  const problems = companies.flatMap((c) => problemsOf(c.ticker, snapshot.companies[c.ticker]));

  const calendar = [...new Set(companies.flatMap((c) => snapshot.companies[c.ticker]?.bars.map((b) => b.date) ?? []))].sort();
  if (!Number.isInteger(days) || days < 1 || days >= calendar.length) problems.push(`cannot replay ${days} of ${calendar.length} trading days`);
  const first = calendar[calendar.length - days];
  companies.forEach((c) => {
    const bars = snapshot.companies[c.ticker]?.bars;
    if (bars && !(bars[0]?.date < first)) problems.push(`${c.ticker}: no price before the replay starts on ${first}`);
  });
  if (problems.length) throw new Error(`PSX snapshot: ${problems.slice(0, 10).join('; ')}${problems.length > 10 ? `; and ${problems.length - 10} more` : ''}`);

  const data: MarketData = { days, history: {}, capHistory: {}, observations: Array.from({ length: days * TICKS_PER_DAY }, () => []) };
  for (const { ticker } of companies) {
    const c = snapshot.companies[ticker];
    const byDate = new Map(adjusted(c).map((b) => [b.date, b]));
    const closes: number[] = [];
    const volumes: number[] = [];
    let day = 0;
    for (const date of calendar) {
      const bar = byDate.get(date);
      if (date >= first) {
        const row = dayOf(ticker, ++day, bar, closes[closes.length - 1]);
        row.forEach((o) => data.observations[(day - 1) * TICKS_PER_DAY + o.tick].push(o));
        closes.push(row[TICKS_PER_DAY - 1].price);
      } else if (bar || closes.length) {
        closes.push(bar?.close ?? closes[closes.length - 1]);
        volumes.push(bar?.volume ?? 0);
      }
    }
    const before = closes.slice(0, -days);
    data.history[ticker] = { closes: before, volumes };
    data.capHistory[ticker] = before.map((p) => (p * c.shares) / BILLION);
  }
  return { data, companies: companies.map((c) => ({ ...c, sharesOutstanding: snapshot.companies[c.ticker].shares })) };
}
