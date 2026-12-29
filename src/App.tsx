import { WorldCanvas } from './world/scene/WorldCanvas';
import { lazy, Suspense, useEffect } from 'react';
import { InfoPanel, OverrideBanner } from './ui/InfoPanel';
import { useSimStore } from './store/useSimStore';
import { useWorldStore } from './store/useWorldStore';
import { LabelLayer } from './ui/LabelLayer';
import { DemoBar, Playback } from './ui/DemoBar';
import { Legend, LegendButton } from './ui/Legend';
import { DistrictPanel } from './ui/DistrictPanel';
import { MapButton, MapEditor } from './ui/MapEditor';
import { useCityKey } from './store/useRosterStore';
import { useLabKey } from './ui/LabPanel';
import { SoundButton } from './ui/SoundButton';
import { useSoundKey } from './sound/control';
import { PERF } from './perf/flag';

const PerfCard = lazy(() => import('./perf/PerfCard').then((m) => ({ default: m.PerfCard })));

export default function App() {
  useLabKey();
  useSoundKey();
  const city = useCityKey();
  const focus = useSimStore((s) => s.scenario.focus);
  // Open on the scenario's star company so the demo has a subject.
  useEffect(() => {
    if (focus) useWorldStore.getState().select(focus);
  }, [focus]);
  return (
    <div className="app">
      <WorldCanvas />
      <LabelLayer key={city} />
      <header className="panel brand">
        <div className="logo">PSX World</div>
        <span className="badge">Simulated data</span>
      </header>
      <LegendButton />
      <MapButton />
      <SoundButton />
      <Legend />
      <InfoPanel />
      <DistrictPanel />
      <OverrideBanner />
      {PERF ? (
        <Suspense>
          <PerfCard />
        </Suspense>
      ) : (
        <DemoBar />
      )}
      <Playback />
      {!PERF && <div className="hint">Drag to pan · scroll or pinch to zoom · click a company or a district park</div>}
      <MapEditor />
    </div>
  );
}
