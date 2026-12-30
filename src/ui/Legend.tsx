import { useEffect, type ReactNode } from 'react';
import { useWorldStore } from '../store/useWorldStore';

/** A sunlit patch and a cloud-shadow patch: the direction channel. */
function PoolIcon() {
  return (
    <svg viewBox="0 0 36 22" width="36" height="22" aria-hidden="true">
      <ellipse cx="10" cy="11" rx="9" ry="6" fill="#ffe27a" />
      <ellipse cx="26" cy="11" rx="9" ry="6" fill="#2b3a5c" opacity="0.55" />
    </svg>
  );
}

function Row({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="legend-row">
      <div className="legend-icon">{icon}</div>
      <div>
        <strong>{title}</strong>
        <p>{children}</p>
      </div>
    </div>
  );
}

const EVENTS: [string, string][] = [
  ['Confetti, gusher, drones, arcs, a beanstalk, a road in the sky, flying carpets or popcorn', 'big jump up, by sector'],
  ['Siren with rain, smoke, dust, gas, a power cut, breakdowns, torn cloth or pots boiling over', 'big drop, by sector'],
  ['Searchlights', 'volume spike'],
  ['Gold beam and ring', 'new 20-day high'],
  ['Rain cloud, no siren', 'new 20-day low'],
  ['Barrier tape', 'trading halted'],
  ['Green pulse', 'trading resumed'],
  ['Coin shower', 'dividend'],
];

/** What each visual means (SPEC §7): one channel per dimension, in plain words. */
export function Legend() {
  const show = useWorldStore((s) => s.showLegend);
  const setShow = useWorldStore((s) => s.setShowLegend);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'l' || e.key === 'L') setShow(!useWorldStore.getState().showLegend);
      if (e.key === 'Escape') setShow(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setShow]);

  if (!show) return null;
  return (
    <aside className="panel legend" aria-label="Legend">
      <button className="close" onClick={() => setShow(false)} aria-label="Close legend">
        ×
      </button>
      <h2>How to read the city</h2>

      <h3>Each company</h3>
      <Row icon={<PoolIcon />} title="Light on the ground: today">
        A warm sunlit patch over the plot when the price is up today, a cloud shadow when it is down, plain daylight when flat. The same light and shade appears over a district's park for how many of its companies are up, and over the Exchange plaza for the market index.
      </Row>
      <Row icon={<span className="glyph">»</span>} title="Movement: trading activity">
        More people, vehicles and machines, moving faster, when volume is high. Busy is not the same as up: a falling stock can be frantic.
      </Row>
      <Row icon={<span className="glyph">≈</span>} title="Rhythm: volatility">
        People, vehicles and machines run instead of stroll when the price swings around.
      </Row>
      <Row icon={<span className="glyph">▲</span>} title="The site: size and health">
        A bigger market cap builds: cranes, new buildings on reserved pads, then a bigger site; a falling one winds buildings down under tarps. Health is separate: a weak company idles machines, puts up TO LET boards, cones off bays and lets weeds grow.
      </Row>
      <div className="legend-events">
        {EVENTS.map(([what, means]) => (
          <span key={what}>
            <strong>{what}</strong> {means}
          </span>
        ))}
      </div>

      <h3>Each district (its park)</h3>
      <Row icon={<span className="glyph">✦</span>} title="Landmark and lamps">
        The landmark works harder when the sector is busy. Lamps shine bright when most of its companies are up and dim when most are down, with a sunlit or shaded patch over the park. Bunting goes up only when the whole sector rallies.
      </Row>

      <h3>The whole market</h3>
      <Row icon={<span className="glyph">☼</span>} title="Exchange and sky">
        The Exchange's dome light and the light over its plaza follow the market index, compared with yesterday's close; its plaza fills up when trading is busy. On the seesaw in its front garden, the bull is up when the index is higher, the bear when it is lower, and it rocks around level when it is too close to call. The sky warms when most companies are up, clouds over when most are down and rains when the market is stormy.
      </Row>

      <Row icon={<span className="glyph">♪</span>} title="Sound (the speaker, top right; off until you turn it on)">
        You hear what you look at. Zoomed out, the whole city hums softly, louder when trading is busy. Zoom in on a district or a company and only its own sound is left: coins and typing in a bank, a squeaking pumpjack, the drone of a cement works, humming servers, a power station's steam, pellets pouring into sacks, a bubbling cauldron with cows mooing in a dairy's field, pills rattling into bottles, a steel mill's roaring furnace and hammered anvil, fuel glugging into tanks at a petrol station, stoves lighting and pots bubbling at a gas company, cane cracking between the rollers of a sugar mill, or a refinery's furnace rumbling as fuel bubbles up its column. A halted company is silent. Events play a short sound as they start: rising for good news, falling for bad.
      </Row>

      <p className="legend-note">Building height comes from company size, never from price.</p>
    </aside>
  );
}

export function LegendButton() {
  const show = useWorldStore((s) => s.showLegend);
  const setShow = useWorldStore((s) => s.setShowLegend);
  return (
    <button className={`legend-button${show ? ' on' : ''}`} onClick={() => setShow(!show)} title="Legend (L)">
      Legend
    </button>
  );
}
