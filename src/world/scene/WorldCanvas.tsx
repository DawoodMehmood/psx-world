import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { MapControls, OrthographicCamera } from '@react-three/drei';
import type { MapControls as MapControlsImpl } from 'three-stdlib';
import { MOUSE, TOUCH } from 'three';
import { COMPANY_BY_TICKER } from '../../config/companies';
import { LOTS_PER_DISTRICT, plotOf } from '../../config/roster';
import { SECTORS } from '../../config/sectors';
import { useCityKey, useRosterStore } from '../../store/useRosterStore';
import { LAND, lotCenter, OPENING_HALF, VIEW_HALF } from '../../config/layout';
import { useWorldStore } from '../../store/useWorldStore';
import { Exchange } from '../buildings/Exchange';
import { CompanyPlot } from '../CompanyPlot';
import { Ground } from './Ground';
import { Scenery } from './Scenery';
import { Weather } from './Weather';
import { isCalm, useCalm } from '../calm';
import { listenFrom } from '../../sound/control';
import { PERF } from '../../perf/flag';
import { LabelProjector } from '../labels';
import { MoverBatches } from '../movers';

/** Camera sits on the (1, 1, 1) diagonal: a true isometric view. */
const CAM_DIST = 150;
/** The middle of the city's land, and how far from it the view can go: a little inside the outer edges. */
const span = (values: number[]) => ({ mid: (Math.min(...values) + Math.max(...values)) / 2, half: (Math.max(...values) - Math.min(...values)) / 2 });
const PAN_X = span([LAND.minX, LAND.maxX]);
const PAN_Z = span([LAND.minZ, LAND.maxZ]);
const PAN_INSET = 6;

/** Zoom 1: the measure for every other zoom, so new blocks don't change them. At this angle a square's screen footprint is about 2.9 × 1.85 half-widths. */
export const fitZoom = (width: number, height: number) => Math.min(width / (VIEW_HALF * 2.9), height / (VIEW_HALF * 1.85));

/** All the land on screen, in world units: x runs to the lower right and z to the lower left. The height has room for the tallest buildings. */
const CITY_WIDTH = (LAND.maxX - LAND.minZ - (LAND.minX - LAND.maxZ)) / Math.SQRT2;
const CITY_HEIGHT = (LAND.maxX + LAND.maxZ - (LAND.minX + LAND.minZ)) / Math.sqrt(6) + 13;
/** The closest zoom, as a multiple of fitZoom: a worker is about a quarter of the screen high, so small print on a landmark can be read. */
const CLOSEST_ZOOM = 30;

/** The widest zoom: every block in view with a margin round it, however many there are. */
const widestZoom = (width: number, height: number) => 0.82 * Math.min(width / CITY_WIDTH, height / CITY_HEIGHT);

export function WorldCanvas() {
  const select = useWorldStore((s) => s.select);
  const selectSector = useWorldStore((s) => s.selectSector);
  const city = useCityKey();
  return (
    <Canvas shadows="percentage" dpr={[1, 2]} gl={{ antialias: true, alpha: true }} onPointerMissed={() => {
        select(null);
        selectSector(null);
      }}>
      <OrthographicCamera makeDefault position={[CAM_DIST, CAM_DIST, CAM_DIST]} near={1} far={760} />
      <FitOnResize />
      {(import.meta.env.DEV || PERF) && <DebugHandle />}
      <IsoControls />
      <CameraFly />
      <Ears />
      <Weather />
      <MoverBatches>
        <Ground key={`ground ${city}`} />
        <Exchange />
        <Plots key={`plots ${city}`} />
        <Scenery key={`scenery ${city}`} />
      </MoverBatches>
      <LabelProjector />
    </Canvas>
  );
}

/** One plot per lot: the lot keeps its place and its meshes, whoever the roster puts on it. */
function Plots() {
  const roster = useRosterStore((s) => s.roster);
  return (
    <>
      {SECTORS.flatMap((sector, si) =>
        roster[sector.id].map((ticker, plot) => ticker && <CompanyPlot key={`${sector.id}-${plot}`} company={COMPANY_BY_TICKER[ticker]} plot={plot} index={si * LOTS_PER_DISTRICT + plot} />),
      )}
    </>
  );
}

/** The view the app opens on: the Exchange's square and the near side of the districts around it. */
export const startZoom = (width: number, height: number) => Math.min(width / (OPENING_HALF * 2.9), height / (OPENING_HALF * 1.85));

/** Zoom to the opening view (the whole city is one zoom-out away). */
function FitOnResize() {
  const { camera, size } = useThree();
  useEffect(() => {
    camera.zoom = startZoom(size.width, size.height);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

/** Pan and zoom only. Rotation is locked so the isometric angle never changes. The pan limit grows with zoom. */
function IsoControls() {
  const controls = useRef<MapControlsImpl>(null);
  const calm = useCalm();
  const { size } = useThree();
  const fit = fitZoom(size.width, size.height);
  const widest = widestZoom(size.width, size.height);
  return (
    <MapControls
      ref={controls}
      makeDefault
      enableRotate={false}
      enableDamping={!calm}
      dampingFactor={0.12}
      screenSpacePanning={false}
      minZoom={widest}
      maxZoom={fit * CLOSEST_ZOOM}
      zoomToCursor
      zoomSpeed={1.6}
      mouseButtons={{ LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }}
      touches={{ ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN }}
      onChange={() => {
        const c = controls.current;
        if (!c) return;
        const t = c.target;
        // The pan limit grows with zoom: fully zoomed out the city stays near the middle, closer in you can pan to any edge.
        const zoomed = ((c.object as { zoom: number }).zoom - widest) / (fit * 1.5 - widest);
        const share = 0.25 + 0.75 * Math.max(0, Math.min(1, zoomed));
        const within = (v: number, { mid, half }: { mid: number; half: number }) => mid + Math.max(-1, Math.min(1, (v - mid) / ((half - PAN_INSET) * share))) * (half - PAN_INSET) * share;
        const cx = within(t.x, PAN_X);
        const cz = within(t.z, PAN_Z);
        t.set(cx, 0, cz);
        // Keep the camera at its fixed isometric offset. Zoom-to-cursor also nudges an orthographic
        // camera's position, and over many zooms that drift carried the city past the far plane.
        c.object.position.set(cx + CAM_DIST, CAM_DIST, cz + CAM_DIST);
      }}
    />
  );
}

/** Dev and ?perf only: exposes the camera and controls as window.__psx for inspection. */
function DebugHandle() {
  const state = useThree();
  useEffect(() => {
    (window as unknown as { __psx: unknown }).__psx = state;
  }, [state]);
  return null;
}

/** Sound is heard from the middle of the view (sound/spatial.ts): passes the camera on, ten times a second. */
function Ears() {
  const last = useRef(0);
  useFrame(({ clock, camera, controls, size }) => {
    if (clock.elapsedTime - last.current < 0.1) return;
    last.current = clock.elapsedTime;
    const at = (controls as unknown as { target?: { x: number; z: number } } | null)?.target;
    if (at) listenFrom({ x: at.x, z: at.z, zoom: camera.zoom / fitZoom(size.width, size.height) });
  });
  return null;
}

/** How close the camera gets when it flies to a company, as a multiple of fitZoom. */
const FLY_ZOOM = 3.4;

/**
 * Flies the camera to a company when asked (the lab does): the view glides to
 * the lot and zooms in, and hands control back the moment you pan or zoom.
 */
function CameraFly() {
  const request = useWorldStore((s) => s.focus);
  const { camera, controls, size } = useThree();
  const goal = useRef<{ x: number; z: number; zoom: number } | null>(null);
  useEffect(() => {
    if (!request) return;
    const c = COMPANY_BY_TICKER[request.ticker];
    if (!c) return;
    const plot = plotOf(useRosterStore.getState().roster, request.ticker);
    if (plot === null) return;
    const [x, z] = lotCenter(c.sectorId, plot);
    goal.current = { x, z, zoom: fitZoom(size.width, size.height) * FLY_ZOOM };
  }, [request, size.width, size.height]);
  useEffect(() => {
    // the user taking the controls cancels the flight
    const el = (controls as unknown as { domElement?: HTMLElement } | null)?.domElement;
    if (!el) return;
    const stop = () => {
      goal.current = null;
    };
    el.addEventListener('pointerdown', stop);
    el.addEventListener('wheel', stop);
    return () => {
      el.removeEventListener('pointerdown', stop);
      el.removeEventListener('wheel', stop);
    };
  }, [controls]);
  useFrame((_, frameDt) => {
    const g = goal.current;
    const c = controls as unknown as MapControlsImpl | null;
    if (!g || !c) return;
    // reduced motion: straight there, no glide
    const k = isCalm() ? 1 : 1 - Math.exp(-Math.min(frameDt, 0.1) * 4);
    const t = c.target;
    const ortho = camera as unknown as { zoom: number; updateProjectionMatrix: () => void };
    const x = t.x + (g.x - t.x) * k;
    const z = t.z + (g.z - t.z) * k;
    t.set(x, 0, z);
    camera.position.set(x + CAM_DIST, CAM_DIST, z + CAM_DIST);
    ortho.zoom += (g.zoom - ortho.zoom) * k;
    ortho.updateProjectionMatrix();
    c.update();
    if (Math.hypot(g.x - x, g.z - z) < 0.05 && Math.abs(g.zoom - ortho.zoom) < 0.01 * g.zoom) goal.current = null;
  });
  return null;
}
