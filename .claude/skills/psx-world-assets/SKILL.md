---
name: psx-world-assets
description: "Goals, performance budgets and measured baseline for PSX World's 3D scene. Use when adding or changing buildings, props, agents, effects, lighting or shadows, or when optimizing performance."
---

# PSX World: visual goals and budgets

These are goals, not implementation rules. The current approach (`src/world/kit.tsx`: shared unit geometries plus cached flat-color materials, assembled per building) is replaceable. If a popular, maintained alternative (drei `Instances`/`Merged`, three `BatchedMesh`, geometry merging, a CC0 GLB kit) beats it on the same scene, measure both and propose the switch.

## Visual goals
- Flat-shaded, saturated, cartoon low-poly isometric city. No realism, no PBR detail, no photo textures.
- Every building reads at a glance: sector and archetype from silhouette and color, activity from motion and light.
- New assets must sit next to existing ones without looking out of place: same palette family, same proportions, same level of detail.
- Price never changes building height (SPEC §7).

## Performance goals (proposed, not yet validated on a phone)
| Metric | Baseline 2026-11-01 | Target |
|---|---|---|
| Draw calls / frame (incl. shadow pass) | ~4,000 with 12 lots (now, with 24 lots: ~960 averaged at tick 0, ~1,180 at day 40; with 30 lots: ~1,130 and ~1,490) | under 1,000 |
| Triangles / frame | ~370,000 with 12 lots (now, with 24 lots: ~550,000 averaged at tick 0; with 30 lots: ~657,000) | under 150,000 |
| Frame rate in the dev browser pane | ~34 fps | 60 fps; 30+ on a mid-range phone |
| Shadow map | 4096×4096, 1,656 casters | 2048 or smaller, only large objects cast |

Baseline scene: default scenario at tick 0, 1024×768 viewport, devicePixelRatio 2, dev server (not a production build), run in the in-app browser pane. 3,378 meshes, 254 geometries, 215 materials, 1 instanced mesh (0 instances at tick 0), 1 directional and 1 hemisphere light. Turning the directional light's shadows off dropped calls to ~2,700 and triangles to ~215,000 but did not change fps, so the limit looks like per-draw-call CPU cost, not the GPU.

## Progress log
- 2026-12-29 (desktop, a ninth district, food, and an outer ring of 16 blocks: 51 companies on the map, 76 simulated): same setup as the entry below. 60 fps in all eight views, no hitches. Opening view 1,934 draw calls, 1,430k triangles, 10.2 ms to draw; whole city 2,109 calls, 1,562k; day 15 storm 3,330 calls, 1,945k, 12.6 ms. The frame budget at 60 fps is 16.7 ms, so the next sectors need savings first: packs on the belts, cartons and round halls here, rolls and thread cones in textiles.
- 2026-12-29 (desktop, an eighth district, textiles: 45 companies on the map, 66 simulated): same setup as the entry below. 60 fps in all eight views, no hitches. Opening view 1,750 draw calls, 1,148k triangles, 7.5 ms to draw; whole city 1,855 calls, 1,206k; day 15 storm 3,068 calls, 1,575k, 10.9 ms. Textiles is the heaviest district so far (~250k triangles); the round rolls, thread cones and trucks are the first place to save.
- 2026-12-29 (desktop, a seventh district, automobiles: 39 companies on the map, 56 simulated): same setup as the entry below. 60 fps in all eight views, no hitches. Opening view 1,477 draw calls, 883k triangles, 5.6 ms to draw; whole city 1,558 calls, 927k; day 15 storm 2,665 calls, 1,221k, 7.6 ms.
- 2026-12-28 (desktop, a sixth district, fertilizer: 36 lots, 56 companies simulated): same setup as the entry below. 60 fps in all eight views, no hitches. Opening view 1,183 → 1,305 draw calls, 709k → 766k triangles, 4.2 → 4.6 ms to draw; whole city 1,443 calls, 862k; day 15 storm 2,295 calls, 1,007k, 6.5 ms.
- 2026-12-28 (desktop, Exchange in its own centre block, 30 lots): production build, headless Chrome on the Mac, 1440×900 at devicePixelRatio 2, `?perf`. 60 fps in all eight views, no hitches. Opening view 1,183 draw calls, 709k triangles, 4.2 ms to draw; whole city 1,255 calls, 761k; day 15 storm 2,119 calls, 918k, 5.9 ms. The app is desktop first, so compare against these.
- 2026-12-28: a fifth district, power (30 lots, 46 companies simulated). Production builds before and after, same Mac, one run each, `?perf` in headless Chrome at 375×667, devicePixelRatio 3, CPU slowed 4×. Opening view 996 → 1,128 draw calls, 576k → 657k triangles, 20.6 → 24.8 ms to draw, 43 → 36 fps. Whole city 1,035 → 1,199 calls, 42 → 34 fps. Day 15 storm (the heaviest view) 1,876 → 2,087 calls, 28 → 24 fps. Reason for the rise: six more working sites; about 22 calls each. Still not measured on a phone. Levers if a phone needs them: skip the steam, fans and sparks of plots that are far away, or instance them per district.

- 2026-11-23: districts grew to 6 companies each (24 lots on the map, 36 companies simulated). Opening view, dev server, 1280×800, default scenario at tick 0: ~2,460 draw calls (about 1,730 main pass + 735 shadow pass), ~750,000 triangles, 60 fps in the pane; fully zoomed out ~2,530 calls, so frustum culling saves almost nothing. Roughly 2.5× the 12-lot baseline, over the 1,000-call target (see the perf pass entry below for the fix). A shadow camera that follows the view (`shadowFit.ts`) made no measurable difference. Next levers, not yet tried: a far-away version of each plot when zoomed out, hiding workers and vehicles beyond a distance, more `Static` merging (construction sites, `site.tsx` decor, Exchange), and a smaller shadow map.

- 2026-11-23 (perf pass, same session, same scenario and viewport as the entry above, 24 lots): opening view ~2,460 → **~960 draw calls per frame averaged over 3 s** (alternating frames cost ~1,265 with a shadow pass and ~650 without), triangles ~750,000 → ~550,000 averaged, 60 fps in the pane. Day 40: ~1,180 averaged (the old 12-lot figure was ~1,375); fully zoomed out ~1,230. Visible meshes 1,813 → ~880. What did it: (1) `StaticScope` (`Static.tsx`) merges every fixed `<Static>` in a plot, district or the Exchange into a few meshes together (~2,470 → ~1,760); a `<Static moving>` (people, vehicles, crane jib, grader) keeps its own merge and must say so, or it would freeze in place. (2) The ground (147 loose boxes), plot pads and tech cooling-fan bases wrapped in `Static` (→ ~1,265). (3) `<Static moving single>`: one mesh per person or vehicle whatever its shadow modes, and people skip the shadow pass. (4) The shadow map is redrawn every other frame (`SHADOW_EVERY` in `Weather.tsx`), which halves the shadow pass on average but means the *peak* frame is still ~1,265. The shadow camera following the view (`shadowFit.ts`) is kept but made no measurable difference. Still loose: ~470 meshes, mostly animated parts (server lights, kiln glow, flames, puffs, pumpjack beams, excavator, workers' moving groups) and ~130 instanced window meshes. Next levers if needed: instance the workers (one mesh for all of a plot's), instance server lights and window sets per plot, a far-away version of each plot when zoomed out. Not measured on a phone.

- 2026-11-01: scattered scenery trees (150) now render as 3 instanced meshes (`Trees` in `kit.tsx`) instead of 450 meshes. Draw calls ~4,000 → ~3,200, meshes 3,378 → 2,931, triangles unchanged. Visually identical in the default view. Frame rate in the pane read 60 vs 34 before, but the pane's frame cap may have differed between runs; don't trust fps comparisons until measured twice in one session. The company-lot and Exchange trees still use the per-mesh `Tree`.
- 2026-11-01: added `<Static>` (`src/world/Static.tsx`): merges its children into one mesh per material and shadow mode, re-merging after each commit of the owner. Use it only around parts that never move on their own (no refs, no `useFrame`); keep animated parts (windows, vehicles, workers, flags) outside it. Applied to the bank archetype's towers, wings, hall, rotunda, fountain, ATM and plaza (windows stay separate). Tick 0: draw calls ~3,200 → ~2,550, triangles ~380,000 → ~308,000 (not understood; looked identical). Day 40 (after growth): ~3,100 calls, no baseline for that day before this change. Import merge helpers from `three-stdlib`, not `three/addons`, which duplicated three.js in dev. `resolve.dedupe: ['three']` added to the Vite config. 
- 2026-11-01: applied `<Static>` to cement, oil and tech archetypes (static parts only; windows, smoke, steam, flare flame, kiln glow, pumpjack beams, server lights, drones, pulses, beacon, workers and vehicles stay separate; textured `ToLet` boards are never merged). Same-session measurements (dev server, 1024×768): tick 0 ~4,000 → ~2,000 calls, triangles ~370,000 → ~290,000; day 40 ~2,900 calls, ~367,000 triangles. Day 40 is higher because construction sites, cranes, tarps and partial buildings are not merged yet. Not yet applied: Exchange, districts, ConstructionSlot, windows, lot-site decor (`site.tsx`), company-lot and Exchange trees.
- 2026-11-01: `Static` now bakes plain colors into vertex colors, so each merged group is a few meshes, not one per color. Also wrapped: workers, cars, vans, tankers and mixer trucks (the moving group is outside `Static`, the body inside), trees, tarps, construction sites, scaffolds, crane tower and jib, site expansions, the Exchange, district landmarks, lamps and parks. Lot trees use instanced `Trees`. Windows (`ActivityWindows`) are two instanced meshes (lit and dark) split by a per-frame count, so no per-window material swaps. Measured with the dev server at 1024×768: ~990 draw calls at tick 0 (from ~4,000), ~1,375 at day 40. Triangles barely changed (~308,000 at tick 0), so the next target is geometry detail: rounded boxes and high-segment cylinders, plus the 4096 shadow map. Never nest `Static`. Left alone: the derrick (own materials), glow materials, textured TO LET boards, bunting, jets, flames, kiln glow, flags, weather.

## Biggest known opportunity
Merging is done (`Static`, `StaticScope`); triangles are now the number furthest from its target. Next levers, from the 2026-11-23 perf pass: instance the workers, instance server lights and window sets per plot, and a far-away version of each plot when zoomed out. Measure on a real phone first; that has never been done. Open the site there with `?perf` (`src/perf/`), press Start and copy the result. The in-app browser pane throttles frames while hidden (the test then says UNRELIABLE).

Reference run, 2026-12-28, production build, headless Chrome on an M2 Max, 375×667 drawn at 2×: 60 fps (the display cap) in seven of eight views, close-up 56 with 2 hitches (one run, cause not known). Averaged calls: opening ~1,000, storm on day 15 ~1,880 (the heaviest), day 40 ~1,240. A Mac says nothing about phone speed; compare calls and triangles only.

Phone stand-ins, 2026-12-28 (neither is a phone; the Mac was heavily loaded, so treat both as rough):

- iPhone 16e simulator, iOS 26.3 Safari, live site: 59–60 fps in all eight views, no hitches, lowest 46 in the storm. It draws with the Mac's GPU, so this shows compatibility, not speed.
- Headless Chrome with the CPU slowed (`Emulation.setCPUThrottlingRate`; it does not slow the GPU). 4×: 43–60 fps, worst Day 40. 6×: 19–33 fps, worst the storm (19 fps, 25 hitches), then Day 40 (23). Lowering the resolution did not help and removing shadows helped little, so CPU time per draw call is the likely limit on a slow phone.
- **The simulator draws the city dark, with no sun or cast shadows.** Its WebGL returns 0 for every `sampler2DShadow` comparison (checked on a bare page without three.js; Chrome on the same Mac is correct), so everything counts as shaded. Probably a simulator limitation; not checked on a real iPhone. Don't judge lighting there.

## How to measure
Dev server exposes `window.__psx` (the R3F state). In the browser console or via the browser tool:
- `__psx.gl.info.render.calls` / `.triangles` (set `gl.info.autoReset = false` and call `gl.info.reset()` to average over many frames).
- `__psx.gl.info.memory` for geometries and textures.
- Traverse `__psx.scene` to count meshes, instanced meshes and shadow casters.
Re-measure the same scenario after every optimization, and record the new baseline in the table above. Use the `threejs-debug-profiler` and `threejs-performance` skills for method.

## Rules of thumb
- New repeated things (people, cars, trees, lamps, particles) use instancing from the start.
- Share geometries and materials; never create them inside render or `useFrame`.
- No new shadow casters for small props.
- A change that raises draw calls or triangles noticeably needs a stated reason.
- Phones use the same view as desktop, but they must stay playable: performance matters, responsive layout work does not.
