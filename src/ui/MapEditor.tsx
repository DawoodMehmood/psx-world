import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { COMPANY_BY_TICKER } from '../config/companies';
import { lotOnMap, parkOnMap, STEPS } from '../config/layout';
import { candidatesOf, countIn, DEFAULT_CITY, isDefaultCity, LOTS_PER_DISTRICT, movePark, moveSector, moveTo, takeOff, type City } from '../config/roster';
import { SECTOR_BY_ID, SECTORS, type SectorDefinition, type SectorId } from '../config/sectors';
import { useRosterStore } from '../store/useRosterStore';
import { useWorldStore } from '../store/useWorldStore';

/*
 * The map editor: the city flat from above, one square per lot. Drag a company
 * or the park to another lot of its sector, or a sector's name to another block; or click
 * one and then the place it should go. Nothing changes in the city until Save.
 */

type Held = { kind: 'company'; ticker: string } | { kind: 'sector'; id: SectorId } | { kind: 'park'; id: SectorId };
type Target = { kind: 'lot'; sector: SectorId; plot: number } | { kind: 'park'; sector: SectorId } | { kind: 'block'; cell: [number, number] } | { kind: 'off' };

const nameOf = (h: Held) => (h.kind === 'company' ? h.ticker : h.kind === 'park' ? `${SECTOR_BY_ID[h.id].name} park` : SECTOR_BY_ID[h.id].name);

/** The city after dropping something, or why it can't go there. */
function drop(city: City, held: Held, target: Target): City | string {
  if (held.kind === 'sector') {
    if (target.kind !== 'block') return 'A sector goes on a whole block.';
    if (target.cell[0] === 0 && target.cell[1] === 0) return 'The middle block belongs to the Exchange.';
    return moveSector(city, held.id, target.cell);
  }
  if (held.kind === 'park') {
    if (target.kind === 'park' && target.sector === held.id) return city;
    if (target.kind !== 'lot' || target.sector !== held.id) return `The park has to stay in ${SECTOR_BY_ID[held.id].name}.`;
    return movePark(city, held.id, target.plot);
  }
  const { sectorId } = COMPANY_BY_TICKER[held.ticker];
  const sector = SECTOR_BY_ID[sectorId].name;
  if (target.kind === 'off') {
    if (!city.roster[sectorId].includes(held.ticker)) return city;
    const roster = takeOff(city.roster, held.ticker);
    return roster === city.roster ? `${sector} needs at least one company on the map.` : { ...city, roster };
  }
  if (target.kind === 'park' && target.sector === sectorId) {
    const from = city.roster[sectorId].indexOf(held.ticker);
    return from < 0 ? `The park is there. Move it first, or drop ${held.ticker} on another lot.` : movePark(city, sectorId, from);
  }
  if (target.kind !== 'lot' || target.sector !== sectorId) return `${held.ticker} can only stand on a lot in ${sector}.`;
  return { ...city, roster: moveTo(city.roster, target.plot, held.ticker) };
}

/** Reads the drop target under a point from the page's data attributes. */
function targetAt(x: number, y: number, held: Held): Target | null {
  const el = document.elementFromPoint(x, y);
  if (el?.closest('[data-off]')) return { kind: 'off' };
  const park = el?.closest<HTMLElement>('[data-park]');
  if (park && held.kind !== 'sector') return { kind: 'park', sector: park.dataset.park as SectorId };
  const lot = el?.closest<HTMLElement>('[data-lot]');
  if (lot && held.kind !== 'sector') return { kind: 'lot', sector: lot.dataset.sector as SectorId, plot: Number(lot.dataset.lot) };
  const block = el?.closest<HTMLElement>('[data-block]');
  if (!block) return null;
  return { kind: 'block', cell: block.dataset.block!.split(',').map(Number) as [number, number] };
}

export function MapButton() {
  const setShow = useWorldStore((s) => s.setShowMap);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'e' || e.key === 'E') setShow(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setShow]);
  return (
    <button className="legend-button map-button" onClick={() => setShow(true)} title="Move companies, parks and sectors (E)">
      Edit map
    </button>
  );
}

export function MapEditor() {
  return useWorldStore((s) => s.showMap) ? <Editor /> : null;
}

function Editor() {
  const close = () => useWorldStore.getState().setShowMap(false);
  const [saved] = useState<City>(() => {
    const { cells, parks, roster } = useRosterStore.getState();
    return { cells, parks, roster };
  });
  const [city, setCity] = useState(saved);
  const [held, setHeld] = useState<Held | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  const [note, setNote] = useState('');
  const dialog = useRef<HTMLDivElement>(null);
  /** Set by a drag, so the click that follows it is not taken as a second move. */
  const dragged = useRef(false);

  const put = (h: Held, target: Target) => {
    const next = drop(city, h, target);
    if (typeof next === 'string') setNote(next);
    else {
      setCity(next);
      setNote('');
    }
    setHeld(null);
  };

  /** A click on an item picks it up; a click anywhere it can go puts it there. */
  const click = (item: Held | null, target: Target) => {
    if (dragged.current) return;
    if (!held) {
      if (item) {
        setHeld(item);
        setNote(`${nameOf(item)} picked up. Now click where it should go.`);
      }
      return;
    }
    if (item && item.kind === held.kind && nameOf(item) === nameOf(held)) {
      setHeld(null);
      setNote('');
      return;
    }
    put(held, target);
  };

  const startDrag = (item: Held) => (e: ReactPointerEvent) => {
    dragged.current = false;
    if (e.button !== 0) return;
    const from = { x: e.clientX, y: e.clientY };
    const move = (ev: PointerEvent) => {
      if (!dragged.current && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 6) return;
      if (!dragged.current) {
        dragged.current = true;
        setHeld(item);
        setNote('');
      }
      setGhost({ x: ev.clientX, y: ev.clientY });
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      setGhost(null);
    };
    const cancel = () => {
      stop();
      setHeld(null);
    };
    const up = (ev: PointerEvent) => {
      stop();
      if (!dragged.current) return;
      const target = targetAt(ev.clientX, ev.clientY, item);
      if (target) put(item, target);
      else setHeld(null);
      // the browser sends the click right after this
      setTimeout(() => (dragged.current = false));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  };

  // keys stay in the editor while it is open: the city's own shortcuts would act behind it
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.focus();
    return () => before?.focus();
  }, []);

  const cellsNow = SECTORS.map((s) => city.cells[s.id]);
  const columns = share(cellsNow, 0);
  const rows = share(cellsNow, 1);
  const changed = JSON.stringify(city) !== JSON.stringify(saved);
  const isDefault = isDefaultCity(city);
  const heldSector = held?.kind === 'company' ? COMPANY_BY_TICKER[held.ticker].sectorId : held?.kind === 'park' ? held.id : null;

  return (
    <div
      className={`mapper${held ? ` holding-${held.kind}` : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Edit map"
      tabIndex={-1}
      ref={dialog}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== 'Escape') return;
        if (held) {
          setHeld(null);
          setNote('');
        } else close();
      }}
    >
      <header className="mapper-bar">
        <h2>Edit map</h2>
        <p role="status">{note || 'Drag a company or a park to another lot, or a sector’s name to another block. Clicking one, then its new place, works too.'}</p>
        <div className="mapper-actions">
          <button disabled={isDefault} onClick={() => setCity(DEFAULT_CITY)}>
            Default city
          </button>
          <button onClick={close}>Cancel</button>
          <button
            className="primary"
            disabled={!changed}
            onClick={() => {
              useRosterStore.getState().apply(city);
              close();
            }}
          >
            Save
          </button>
        </div>
      </header>
      <div className="mapper-body">
        <div className="mapper-map">
          <div className="mapper-grid" style={{ gridTemplateColumns: tracks(columns), gridTemplateRows: tracks(rows), aspectRatio: total(columns) / total(rows), '--ratio': total(columns) / total(rows) } as CSSProperties}>
            {STEPS.flatMap((row) =>
              STEPS.map((col) => {
                const cell: [number, number] = [col, row];
                const sector = SECTORS.find((s) => city.cells[s.id].join() === cell.join());
                const target: Target = { kind: 'block', cell };
                if (col === 0 && row === 0)
                  return (
                    <div key="exchange" className="mapper-block exchange" data-block="0,0">
                      Pakistan Stock Exchange
                    </div>
                  );
                if (!sector)
                  return (
                    <button key={cell.join()} className="mapper-block free" data-block={cell.join()} aria-label="Free block" onClick={() => click(null, target)}>
                      Free
                    </button>
                  );
                const item: Held = { kind: 'sector', id: sector.id };
                return (
                  <Block
                    key={cell.join()}
                    sector={sector}
                    cell={cell}
                    lots={city.roster[sector.id]}
                    park={city.parks[sector.id]}
                    held={held}
                    open={heldSector === sector.id}
                    onName={() => click(item, target)}
                    onNameDown={startDrag(item)}
                    onLot={(plot, ticker) => click(ticker ? { kind: 'company', ticker } : null, held?.kind === 'sector' ? target : { kind: 'lot', sector: sector.id, plot })}
                    onLotDown={(ticker) => startDrag({ kind: 'company', ticker })}
                    onPark={() => click({ kind: 'park', id: sector.id }, held?.kind === 'sector' ? target : { kind: 'park', sector: sector.id })}
                    onParkDown={startDrag({ kind: 'park', id: sector.id })}
                  />
                );
              }),
            )}
          </div>
          <p className="mapper-key">The top left corner is the back of the city, the bottom right is the front. Tall buildings hide short ones behind them, so big companies look best toward the top left.</p>
        </div>
        <Bench city={city} held={held} onItem={(t) => click({ kind: 'company', ticker: t }, { kind: 'off' })} onDown={(t) => startDrag({ kind: 'company', ticker: t })} onOff={() => held && put(held, { kind: 'off' })} />
      </div>
      {ghost && held && (
        <div className="mapper-ghost" style={{ left: ghost.x, top: ghost.y }}>
          {nameOf(held)}
        </div>
      )}
    </div>
  );
}

/** How wide a column (or how high a row) of blocks is drawn: narrow when it holds no sector, to leave the others room for their names. */
const share = (cells: [number, number][], axis: 0 | 1) => STEPS.map((step) => (step === 0 || cells.some((c) => c[axis] === step) ? 1 : 0.42));
const tracks = (shares: number[]) => shares.map((n) => `minmax(0, ${n}fr)`).join(' ');
const total = (shares: number[]) => shares.reduce((a, b) => a + b, 0);

const accentOf = (ticker: string) => ({ '--accent': COMPANY_BY_TICKER[ticker].accent }) as CSSProperties;
const isHeld = (held: Held | null, ticker: string) => held?.kind === 'company' && held.ticker === ticker;

interface BlockProps {
  sector: SectorDefinition;
  cell: [number, number];
  lots: (string | null)[];
  /** Where the park is (layout.ts). */
  park: number;
  held: Held | null;
  /** Whether the company or park being moved can go here. */
  open: boolean;
  onName: () => void;
  onNameDown: (e: ReactPointerEvent) => void;
  onLot: (plot: number, ticker: string | null) => void;
  onLotDown: (ticker: string) => (e: ReactPointerEvent) => void;
  onPark: () => void;
  onParkDown: (e: ReactPointerEvent) => void;
}

function Block({ sector, cell, lots, park, held, open, onName, onNameDown, onLot, onLotDown, onPark, onParkDown }: BlockProps) {
  // the lots in reading order, so the keyboard moves through them the way they look
  const places = useMemo(() => {
    const at = new Map(Array.from({ length: LOTS_PER_DISTRICT }, (_, plot) => [lotOnMap(cell, plot, park).join(), plot]));
    const parkAt = parkOnMap(cell, park).join();
    return [0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => ([col, row].join() === parkAt ? null : at.get([col, row].join())!)));
  }, [cell.join(), park]);
  const parkHeld = held?.kind === 'park' && held.id === sector.id;
  const lifted = held?.kind === 'sector' && held.id === sector.id;
  return (
    <section className={`mapper-block${open ? ' open' : ''}${lifted ? ' held' : ''}`} data-block={cell.join()} style={{ background: sector.ground }} aria-label={sector.name}>
      <button className="mapper-name" style={{ background: sector.color }} aria-pressed={lifted} onClick={onName} onPointerDown={onNameDown}>
        {sector.name}
      </button>
      <div className="mapper-lots">
        {places.map((plot) => {
          if (plot === null)
            return (
              <button key="park" className={`mapper-park${parkHeld ? ' held' : ''}`} data-park={sector.id} aria-label={`Park, ${sector.name}`} aria-pressed={parkHeld} onClick={onPark} onPointerDown={onParkDown}>
                Park
              </button>
            );
          const ticker = lots[plot] ?? null;
          if (!ticker) return <button key={plot} className="mapper-lot empty" data-lot={plot} data-sector={sector.id} aria-label={`Empty lot, ${sector.name}`} onClick={() => onLot(plot, null)} />;
          return (
            <button
              key={plot}
              className={`mapper-lot${isHeld(held, ticker) ? ' held' : ''}`}
              data-lot={plot}
              data-sector={sector.id}
              title={COMPANY_BY_TICKER[ticker].name}
              aria-pressed={isHeld(held, ticker)}
              style={accentOf(ticker)}
              onClick={() => onLot(plot, ticker)}
              onPointerDown={onLotDown(ticker)}
            >
              {ticker}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The companies that are not on the map, by sector. Dropping one here takes it off. */
function Bench({ city, held, onItem, onDown, onOff }: { city: City; held: Held | null; onItem: (ticker: string) => void; onDown: (ticker: string) => (e: ReactPointerEvent) => void; onOff: () => void }) {
  const canTakeOff = held?.kind === 'company' && city.roster[COMPANY_BY_TICKER[held.ticker].sectorId].includes(held.ticker);
  return (
    <aside className={`mapper-bench${canTakeOff ? ' open' : ''}`} data-off="" aria-label="Not on the map">
      <h3>Not on the map</h3>
      <p>Drag one onto a lot of its sector. Drop a company here to take it off. A sector has room for {LOTS_PER_DISTRICT}.</p>
      {canTakeOff && (
        <button className="mapper-off" onClick={onOff}>
          Take {nameOf(held!)} off the map
        </button>
      )}
      {SECTORS.map((s) => {
        const spare = candidatesOf(s.id).filter((c) => !city.roster[s.id].includes(c.ticker));
        return (
          <div key={s.id} className="mapper-spare">
            <h4 style={{ color: s.color }}>
              {s.name} <span>{countIn(city.roster, s.id)} on the map</span>
            </h4>
            {spare.length === 0 ? (
              <p>All of them are on the map.</p>
            ) : (
              <div>
                {spare.map((c) => (
                  <button key={c.ticker} className={`mapper-lot${isHeld(held, c.ticker) ? ' held' : ''}`} title={c.name} aria-pressed={isHeld(held, c.ticker)} style={accentOf(c.ticker)} onClick={() => onItem(c.ticker)} onPointerDown={onDown(c.ticker)}>
                    {c.ticker}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </aside>
  );
}
