# PSX World

A cartoon isometric city that visualizes the Pakistan Stock Exchange. See [SPEC.md](SPEC.md) for the full design and [DESIGN.md](DESIGN.md) for the data rules behind it (sizes, the level ladder, construction) and build notes.

**Status: M3 done (full city), M4 polish under way.** The city has 79 companies on the map, up to six per district, picked from a pool of 120; you can swap any lot for another company of its sector. Each site climbs a 10-level ladder that follows the company's market cap, with its own art per sector (cement, banks, oil and gas, tech, power, fertilizer, automobiles, textiles, food, pharmaceuticals, steel, fuel, sugar, refineries), and winds down again when the cap falls. The default scenario, *Two months on the Exchange* (40 days), has rallies, a halt, a market-wide selloff, an uneven recovery, companies that grow and companies that wind down. *Lucky Cement in focus* (39 days) is in the scenario picker. Districts and the whole market react too: park landmarks, lamps, bunting and traffic follow each sector; the Exchange's dome light and plaza crowd follow the market; the sky clouds over in a selloff and rains when the market is stormy. Company names, share counts and starting market caps are real; every price, volume and event is simulated.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # engine, layout, site-plan and tool tests
npm run build    # typecheck + production build
```

Controls: drag to pan, scroll or pinch to zoom, click a company or a district park to inspect it, Esc to deselect, **L** or the Legend button for the legend, **B** for the lab, **E** or the Edit map button for the map editor.

The bottom dock starts folded into a small bar with play and the time. Click the day to open it, and the arrow in its corner to fold it again. It has two tabs:

- **Player** plays the scenario (one tick = 45 simulated minutes, 2.5 s at 1×). Step by tick or by day, change speed, scrub, or reset. The caption says what to watch for that day, and a "Sites:" line lists what was started, finished or wound down.
- **Edit map** shows the city flat from above. Drag a company or the park to another lot of its sector, a sector's name to another block, or a company on or off the map (up to eight per sector). Save applies it; it is kept in your browser only. *Default city* undoes everything.
- **Lab** forces any state on the selected company: level 1–10, any building or wind-down stage, health, activity, direction, volatility, a halt and any event. The arrows step through every state of the ladder in order. One button shows every company fully grown at once. Playback pauses while it is open.

A company's card also has **Company on this lot** (swap in another company of the sector, saved in your browser only) and **Force state (demo)**. A banner shows while anything is forced.

## What you see on a plot

| State | How it shows |
|---|---|
| Today's direction | Light on the ground: a warm sunlit patch over the plot when up, a cloud shadow when down, plain daylight when flat |
| Activity (volume vs normal) | Cement: trucks, conveyor, smoke, kiln glow. Banks: coins rolling into the vault, the lift, queues, vans, lit windows. Oil: pumpjack pace, flare size, tankers. Tech: people coding, server lights, signal rings, lit windows, shoppers. Power: steam, generator fans, sparks on the lines, coal trucks. Fertilizer: falling pellets, sacks on the belts, sack trucks. Automobiles: the assembly line, robots, tower lift, test drivers, transporters. Textiles: thread cones, the loom, cloth through the printer, models on the catwalk, cloth trucks. Food: stirred pots, packs riding down the cooling spiral, diners, food trucks. Pharmaceuticals: bubbling flasks, granules whirling in the capsule tower, pills on the belt, the pharmacy's queue, vans. Steel: the pouring ladle, the scrap hoist, glowing bars on the rolling line, the magnet crane, flatbed trucks. Fuel: cars queueing and filling at the pumps, the main tank's level, the car wash, arms swinging over the tankers. Sugar: cane riding up to the rollers, the boiling glass pan, the spinner, sugar on the belt, the juice stall's queue, trucks. Refineries: the furnace's fire, bubbles in the glass column, fuel running down the pipes, the flare, dials in the control room, tankers |
| Volatility | Style of movement: people, vehicles and machines stroll when calm and run when the price is wild |
| Health (20-day) | Decline idles existing capacity: kiln lines mothballed, pumpjacks shut in, generators shut down, buildings closed with TO LET boards, bays coned off, crews cut; struggling adds weeds and neglect. Health never builds or removes anything |
| Size and growth | Market cap sets a level from 1 to 10. Going up adds a building or an upgrade, one project at a time, and levels 4 and 7 enlarge the site (6 → 10 → 14 rows of its 14×14 lot, toward the camera). A falling cap winds levels down under tarps |
| District (park) | Landmark works harder when the sector is busy; lamps shine bright when most companies are up and dim when most are down; sunlit or shaded park; bunting when the whole sector rallies; cars on the district streets |
| Whole market | The index against its last close = Exchange dome light, the light on its plaza and the bull and bear seesaw in its garden (bull up when higher, bear up when lower); plaza crowd = activity; breadth = the sky: warm in a broad rally, overcast in a broad selloff, rain when stormy |
| Events | Big jump: a fountain of gold coins (banks), a gusher (oil), confetti and hot kilns (cement), a drone show (tech), arcs of electricity (power), a beanstalk (fertilizer), a race round a loop of road in the sky (automobiles), flying carpets (textiles), popcorn bursting out of the pots (food), giant capsules popping open in the air (pharmaceuticals), red-hot girders building a tower over the mill (steel), hot-air balloons lifting off (fuel), candyfloss spun over the boiling pan (sugar), stunt planes trailing the five fuels' colors round the column (refineries). Big drop: a siren, with banknotes blowing away (banks), error windows popping open (tech), a smoke column (oil), a dust cloud (cement), a power cut (power), a gas leak (fertilizer) or a yard of broken-down cars (automobiles) or cloth ripping off the tower (textiles) or pots boiling over (food) or pills pouring over the yard (pharmaceuticals) or molten metal running across it (steel), or pump hoses thrashing loose and spraying (fuel), or giant ants carrying off the sugar (sugar), or the glass column leaking all five fuels (refineries). Also searchlights (volume spike), a gold beam and ring (new high), a rain cloud (new low), barrier tape (halt), a green pulse (resume), a coin shower (dividend) |

Every archetype uses the same site plan (a vehicle strip along the side street, tall buildings on the back edges, low ones in front, a strip of land added at the front each time the site grows); it is described at the top of `src/world/buildings/shared.tsx`.

## Where things live

| Path | What |
|---|---|
| `src/config/` | Sectors, the pool of companies, the roster (who stands on which lot) and the city layout (tile grid, lots, roads) |
| `src/world/kit.tsx` | Low-poly building kit: shared geometries and flat-color materials |
| `src/world/buildings/` | The Exchange and one recipe per archetype (bank, oil, cement, tech, power, fertilizer), plus the site geometry as plain numbers (`sitePlan.ts`, `siteFootprints.ts`) that the tests check for overlaps |
| `src/world/scene/` | Canvas, isometric camera and controls, ground, roads, trees, districts, sky and weather |
| `src/world/Static.tsx` | Merges parts that never move into a few meshes; the main thing keeping draw calls down. The hidden originals are frozen, so they cost nothing per frame |
| `src/world/movers.tsx` | Draws moving things together across the whole city: every `<Static moving>` in one batch, and every small group of one shape (`<Many>`, `<Lone>`) in one crowd |
| `src/world/labels.tsx` | World-anchored DOM labels |
| `src/ui/` | Company and district cards, bottom dock (player and lab), legend, labels, map editor |
| `src/engine/` | State engine, pure TypeScript: levels with hysteresis, events, size and the level ladder, construction, sector and market moods, the market runner, and `visual.ts`, the tables that turn states into visual targets |
| `src/config/thresholds.ts` | Thresholds, margins, cooldowns and size rules (project durations are in `src/engine/construction.ts`) |
| `src/data/psxSource.ts` | Adapter that turns real daily PSX prices into the engine's input. Tested, not connected; format and licence notes in DESIGN.md §10 |
| `src/sim/` | Seeded price, volume and market-cap history generators, and scenario scripts (`scenarios/twoMonths.ts`, `scenarios/luckyInFocus.ts`) |
| `src/store/` | `useSimStore.ts`: playback state (snapshots, current tick, speed, overrides). `useRosterStore.ts`: your own city (sector blocks, parks and lots). `useWorldStore.ts`: selection and open panels |
| `src/world/motion.ts` | Per-plot animation state eased toward the company's levels |
| `src/world/effects/`, `src/world/construction/`, `src/world/agents.tsx` | Event effects, the building-site lifecycle, workers and trucks |
| `src/sound/` | Optional sound: `spatial.ts` (what is heard from where the camera is), `cues.ts` (which events play), `loops.ts` (each sector's sound), `engine.ts` (Web Audio) and `control.ts` (on/off) |
| `src/perf/` | Performance test, in the live build too: open the site with `?perf`, press Start, copy the result. About 36 s, eight views; nothing is sent anywhere |
| `src/gallery/`, `tools/` | Dev-only asset gallery and visual editor: run `npm run dev` and open `/psx-world/?assets` (add an asset in `src/gallery/assets.tsx`). Tick *Edit parts*, click a shape, change it, Save: the source file is rewritten. `tools/editorParts.ts` is the tested rewriter, `tools/assetEditor.ts` the Vite plugin |

## Add a company

1. Add an entry to `RAW_COMPANIES` in `src/config/companies.ts`: ticker, name, sector, market cap (Rs billions) and shares outstanding. An automobile company also needs `makes` (cars, bikes, tractors or trucks), a food company `packs` (milk, snacks, jars, drinks or oil), a pharmaceutical company `doses` (pills, capsules, syrup or vials), a steel company `steel` (coils, bars, pipes or beams), a fuel company `fuel` (petrol, gas, cylinders or oils), a sugar company `sugar` (what it makes besides sugar: molasses, ethanol, power or paper), and a refinery `refinery` (what it is known for: bitumen, crude, jet or oils). The accent color is optional (one is derived from the ticker), and `scale` and the archetype are computed.
2. It is now in its sector's pool, so it can be swapped in from a company's card. To put it in the default city, list it in `PICKS` in `src/config/roster.ts` (at most six per sector). Lots are given out by size, biggest at the back; the refineries are placed by hand in `REFINERIES`.
3. In `src/sim/capSeeds.ts`, give it a starting point in `CYCLES` (0–1, where it stands in its own 5-year range) and an unused number in `DRAWS`. Without them its size can't be computed. A part in the scenarios is optional; `twoMonths.ts` picks up new companies as followers in their sector.

Each district has eight lots. The default city uses at most six, to keep some open ground; the map editor can fill them all. The level ladder is in `src/engine/ladder.ts`, and each archetype's art and decline are in its file in `src/world/buildings/`.

Building height comes from company size (market cap, which moves slowly) and finished upgrades. A day's price move never changes height (SPEC §7).

## Add a sector

Refineries (`refinery`), the fourteenth, is the example to follow; TypeScript points out most of the places that need an entry.

1. **Land:** add the sector to `src/config/sectors.ts`, last, with a `cell`: its block in the city grid, where the Exchange is `[0, 0]`. The city has 24 blocks: the eight round the Exchange are taken, and 15 of the 16 outside them (a 2 or -2) are open ground waiting for a sector. Avenues, streets, trees, rain and the widest zoom all follow (`src/config/layout.ts`).
2. **Companies:** the sector's own in `companies.ts`, however few; don't fill it up from another PSX sector. Plus `ARCHETYPE_OF`, `SITE_TIERS`, the default roster, `CYCLES` and `DRAWS`.
3. **Art:** a file in `src/world/buildings/` with all ten levels and the decline, its footprints in `siteFootprints.ts` (and `FOOTPRINTS` in `effects/posts.ts`), its vehicle in `agents.tsx`, and the park landmark in a file of its own in `src/world/scene/`, like `OilGusher.tsx` (older ones are in `landmarks.tsx` and `District.tsx` there).
4. **Events, sound, words:** `SECTOR_EFFECTS` in `EventEffects.tsx`, a loop in `src/sound/loops.ts`, `src/ui/explain.ts`, the legend, and a gallery entry.
5. **Story and tests:** a part in `twoMonths.ts`, and the sector in the footprint, site-plan, sound and engine tests.

## Write a scenario

Add a file in `src/sim/scenarios/` and list it in `scenarios/index.ts` (the first one loads at start; the demo bar's picker switches between them). A scenario gives a seed, a number of days, a caption per day and a `plan(ticker, day)` that returns a `DayPlan` (`drift`, `gap`, `volume`, `noise`, `zigzag`, `halt`, `dividendTick`). Companies with no plan for a day wobble around their usual level. An optional `size` compresses the slow size clock, so growth and decline show within weeks. `twoMonths.ts` shows a compact way to script many companies: segments of days that apply a plan to a list of tickers. The scenario test in `tests/engine.test.ts` shows how to assert what the engine should produce.
