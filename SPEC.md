# PSX World — Spec v1

*Updated 28 December 2026 to match what is built. [DESIGN.md](DESIGN.md) has the detailed rules for size, the level ladder and construction. Parts not built yet say so.*

A stylized, isometric city that shows how the Pakistan Stock Exchange is behaving. Companies are buildings, sectors are districts, and market behavior changes what happens in the city. You learn what the market is doing by looking at the city, not by reading charts.

**The one test that matters:** when the simulated market changes, the city changes in a way you can read at a glance and that is fun to watch.

### Not in scope (for now)
Trading, portfolios, advice, accounts, multiplayer, live PSX feed, historical replay, game mechanics (resources, quests), every listed company, a dedicated mobile layout (phones get the same view with drag and pinch-zoom).

### Prior art and what we take from it

| Project | What it is | Lesson for us |
|---|---|---|
| [StockCity](https://newatlas.com/stockcity-fidelity-labs-oculus-rift-3d-investing/34868) (Fidelity Labs, ~2014) | Stocks as buildings, sectors as neighborhoods, building height follows price, weather = market mood | Confirms sectors-as-districts and weather-as-mood. But a skyline of moving heights is a bar chart in 3D and didn't stick. **We use behavior, not bar heights** |
| [CodeCity](https://www.inf.usi.ch/en/node/8674) / [CodeCharta](https://www.maibornwolff.de/en/know-how/code-visualisation-with-codecharta/) | Code as a city: classes are buildings, packages are districts | A [controlled study](https://www.inf.unibz.it/~rrobbes/p/ICSE2011-codecity.pdf) found the city layout made people faster and more accurate, but only with consistent mappings and click-to-inspect. **Keep one channel per dimension, and keep the legend and inspect panel** |
| [Git City](https://cdn.jsdelivr.net/gh/srizzon/git-city@main/README.md) | GitHub profiles as buildings in a shared city (React Three Fiber) | Same stack as ours, and the idea spread widely. Charm and a clear "that's my building" moment matter as much as accuracy |
| [TxStreets](https://checker.gitcoin.co/public/project/show/txstreets) | Crypto blocks as buses, transactions as people trying to board them | The closest to our spirit: activity shown as agents doing things. **Activity = agents in motion** |

**Our gap:** none of these separate long-term health from today's move, and none show growth as construction over time. That combination is what makes PSX World a living world rather than a chart.

---

## 1. Look and feel

- **Style:** chunky, cartoonish, low-poly. Think mobile city-builder: saturated colors, simple shapes, slightly exaggerated proportions, rounded silhouettes, soft shadows. No textures and no realism. Colors come from flat materials, and detail comes from shape.
- **Camera:** fixed isometric angle. Pan and zoom only, no rotation. On load the whole city fits on screen.
- **Lighting:** one sun direction, soft shadows, light ambient fill. Windows, lamps and the Exchange's dome light glow.
- **Calm by default:** a normal day is gentle and quiet. Motion and effects build up only when the data calls for them.
- **Original art:** the style belongs to the genre, but the buildings are our own designs. We don't copy any specific game's assets. We also don't use company logos; companies are told apart by architecture, accent color and size.

## 2. Tech stack

| Concern | Choice | Why |
|---|---|---|
| App | Vite + React + TypeScript | No existing repo, so no reason for Next.js |
| 3D | Three.js via `@react-three/fiber` + `drei` | An orthographic camera gives a true isometric look, plus free depth sorting, lighting and shadows |
| Per-frame animation | `useFrame` + refs; `Static` merges fixed parts, `movers.tsx` draws everything that moves together, city-wide | Keeps animation out of React re-renders and draw calls low |
| UI state | Zustand | Small store shared by the world and the panels |
| Tests | Vitest | State engine and simulation are pure TS and easy to test |
| Assets | Built in code from boxes, cylinders, cones and a few custom shapes | Fast to change, always consistent |
| Assets (M4) | Optional GLB kit modeled in Blender (by hand or via Blender MCP), same flat-color style | Only after the concept is proven |

Rules:
- The state engine (`/engine`) is plain TypeScript and never imports Three or React.
- The renderer reads state and never computes market signals itself.
- Same scenario + same seed = same city every time.

## 3. World layout

- A tile grid (1 tile = 1 world unit). Everything is placed on tile coordinates.
- The city is a grid of blocks with an avenue between neighbours: a double road, two lanes each way with painted lines. The **PSX Exchange** has the middle block to itself: a domed building on a square with a garden in each corner: a bull and a bear on a seesaw in the front one, a fountain in the others. A bronze charging bull and a bronze bear stand outside the two front doors.
- The **districts** take the blocks around it, one each. Banks, tech, oil and cement have the four sides; power, fertilizer, automobiles and textiles a corner each. Outside them is a second ring of sixteen blocks: food has the one past cement, pharmaceuticals the one past oil, steel the one past tech, oil and gas marketing the one past banks, sugar the one next to food, past automobiles, refineries the one between fertilizer and pharmaceuticals, and the other ten are open ground with trees and a few ponds, ready for later sectors:
  - Commercial Banks: tidy downtown, glass head offices, round-doored vaults, columned banking halls, branches, small gardens
  - Oil & Gas Exploration: dusty industrial yard, rigs, tanks, pipelines
  - Cement: quarry, kilns, silos, conveyors, truck yard
  - Tech & Communication: glass offices, people coding behind glass, data centers, phone towers, phone shops
  - Power (the corner between tech and cement): cooling towers, generator halls, pylons, coal yard
  - Fertilizer (the corner between banks and oil): prilling towers, ammonia spheres, bagging halls, a test field
  - Automobiles (the front corner, between oil and cement): glass vehicle towers, assembly halls and their lines, showrooms, test tracks
  - Textiles (the back corner, between banks and tech): brick mills, towers hung with drying cloth, dye vats, catwalks
  - Food (the outer ring, past cement): silos, steaming pots, cooling spirals with packs winding down them, fields and food terraces
  - Pharmaceuticals (the outer ring, past oil): white laboratories, giant glass capsules full of whirling granules, bubbling flasks, herb gardens and pharmacies
  - Steel & Engineering (the outer ring, past tech): furnaces in the companies' colors, ladles pouring melt, glowing bars on rolling lines, scrap heaps under magnet cranes, stacks of coils, bars and pipes
  - Oil & Gas Marketing (the outer ring, past banks): petrol stations with cars queueing at the pumps, round storage tanks with floating roofs, gasholders and streets of homes cooking on gas for the gas networks, tankers under loading arms, car washes, roadside tea shops
  - Sugar (the outer ring, next to food): glass boiling pans in which green juice turns to amber and then to sugar, rollers crushing cane, sugar cubes and sacks on a belt, cane fields, cane juice stalls with rope beds
  - Refineries (the outer ring, between fertilizer and pharmaceuticals): black tanks of crude oil, brick furnaces, tall glass columns with five colored fuels in layers, a pipe from each layer to a tank of its color, tankers, a fire station, a pond with ducks
- Each company gets a **lot**: a 14×14 piece of land reserved for its biggest possible site, with a street or an avenue on all four sides. A district is a 3×3 grid of cells with a narrow strip of trees between it and the avenues: eight lots and a park in the far corner. The default city uses up to six lots and leaves the rest open; the map editor can fill all eight and put the park on any of them.
- Lots are separate from companies: a **roster** says who stands where (§4).
- Inside its lot, a company occupies a **site** whose depth depends on its **level** (§8). The site spans the lot's full width, starts at the lot's back edge (farthest from the camera) and grows toward the camera, so new buildings always appear in front of old ones. Land it hasn't grown into yet is the district's own ground, with a few trees, in front of it.
- **Height rule:** from this camera a tall thing only hides what is behind it, toward the lot's back corner (a point *k* tiles behind at height *y* is hidden by something of height *h* when *k + y < h*). So tall buildings stand along the lot's two back edges, where nothing is behind them, and low buildings fill the middle and front. The same goes for companies in a district: the biggest stand on the lots furthest back, the smallest nearest the camera.
- Each site depth (**tier** 1–3: 6, 10 or 14 rows; fertilizer starts at 7) is designed up front, like a building level in a tycoon game:
  - core buildings
  - one **truck bay** (or parking space) per vehicle, so vehicles never share a spot (3, 5 or 7 by tier)
  - **expansion slots**: visible empty pads reserved for specific future buildings
  - walking lanes that people and vehicles use
- The layout is designed by hand, not a geographic map.

## 4. Companies

`config/companies.ts` holds the **pool**: 120 real PSX companies (10 banks, 4 oil and gas exploration, 9 cement, 8 tech, 10 power, 5 fertilizer, 10 automobiles, 10 textiles, 10 food, 10 pharmaceuticals, 10 steel, 10 oil and gas marketing, 10 sugar, 4 refineries). `config/roster.ts` holds the **default roster**, up to six per district that stand on the map, picked by hand for variety of size. **One district is one PSX sector:** a sector with fewer than six companies shows fewer, and is never filled up from another sector:

| Sector | Default roster | Also in the pool |
|---|---|---|
| Commercial Banks | MEBL, HBL, UBL, MCB, BAFL, BOP | BAHL, ABL, AKBL, FABL |
| Oil & Gas Exploration | OGDC, PPL, MARI, POL | none |
| Cement | LUCK, DGKC, FCCL, BWCL, MLCF, CHCC | KOHC, PIOC, ACPL |
| Tech & Communication | SYS, TRG, AVN, PTC, AIRLINK, NETSOL | WTL, TELE |
| Power | KEL, HUBC, KAPCO, NPL, PKGP, EPQL | NCPL, LPL, SPWL, KOHE |
| Fertilizer | FFC, FATIMA, EFERT, AHCL, AGL | none |
| Automobiles | ATLH, INDU, MTL, SAZEW, HCAR, HINO | GHNI, GAL, AGTL, DFML |
| Textiles | ILP, KTML, NML, SAPT, GATM, NCL | SFL, FML, ZAHID, SURC |
| Food | NESTLE, ISIL, FCEPL, NATF, MUREB, UNITY | UPFL, RMPL, FFL, SHEZ |
| Pharmaceuticals | GLAXO, ABOT, HALEON, SEARL, FEROZ, BFBIO | HINOON, AGP, CPHL, MACTER |
| Steel & Engineering | ISL, MUGHAL, INIL, ASL, PECO, ASTL | CSAP, BECO, AGHA, DSL |
| Oil & Gas Marketing | PSO, APL, SNGP, WAFI, SSGC, HTL | SPSL, HASCOL, BPL, OBOY |
| Sugar | TSML, JDWS, KPUS, AABS, HABSM, MIRKS | TICL, SML, SHSML, MRNS |
| Refineries | ATRL, CNERGY, PRL, NRL | |

Each entry has a `ticker`, `name`, `sectorId`, `marketCap` (Rs billions), `sharesOutstanding` and an optional `accent`. The rest is derived: `scale` (0–1) is the company's place in its sector's market-cap range on a log scale, and the archetype comes from the sector.

**Swaps.** A viewer can put any other company of the sector on a lot from the company card; one already on another lot trades places (in a sector with no spares, that is all there is to do). The choice is saved in that browser only, and "Back to the default city" clears it. Sector and market state always read the whole pool, so a swap never changes a district's mood.

## 5. Time model

The original spec mixed long-term "health" and construction with a single-day demo. That doesn't work, so the simulation runs over **trading days**:

- A scenario is **about 40 trading days** (40 and 39 in the two demos). Each day has **8 intraday ticks**.
- At 1× speed one day takes about 20 seconds. Speeds: 0.5×, 1×, 2×, 4×. You can also step forward or back one tick or one day.
- **Per tick:** operational state updates (direction, activity, volatility) and events fire.
- **End of day:** structural state updates (health, size level, construction progress).
- The clock is always shown as "Day 7 · 11:30", labeled **Simulated**.

## 6. Company state

Each dimension is separate and has a small number of levels.

| Dimension | Levels | Computed from | Updates |
|---|---|---|---|
| **Scale** | number 0–1 | the company's place in its sector's market-cap range (log scale), from config | fixed during a run |
| **Size level** | 1–10, with a ceiling | smoothed market cap: its place in the sector and market sets the ceiling, its place in its own 5-year range sets how much of that is built (DESIGN §3.1) | end of day, one step at a time |
| **Health** | `STRUGGLING · WEAK · STEADY · STRONG · THRIVING` | 20-day return, plus half of its lead over (or lag behind) the sector median | end of day |
| **Direction** | `DOWN_HARD · DOWN · FLAT · UP · UP_HARD` | today's % change so far | per tick |
| **Activity** | `QUIET · NORMAL · BUSY · FRENZY` | today's volume ÷ 20-day average volume | per tick |
| **Volatility** | `CALM · CHOPPY · WILD` | intraday range and size of tick-to-tick swings | per tick |
| **Events** | list of active events | see §10 | as they happen |

Changes from the original: "momentum" and "direction" are merged into one *Direction* (Health already covers the long term). "Significance" is no longer a state; it's a computed number, `scale × size of the move`, used only to size event effects.

Starting thresholds (to be tuned by eye; all in `config/thresholds.ts`):
- Activity, volume ratio: `<0.6` QUIET, `0.6–1.5` NORMAL, `1.5–3` BUSY, `>3` FRENZY
- Direction, day %: `±0.75` FLAT, `0.75–3` UP/DOWN, `>3` UP_HARD/DOWN_HARD
- Volatility, smoothed tick swing %: `<0.35` CALM, `0.35–0.9` CHOPPY, `>0.9` WILD
- Health score %: `<−8` STRUGGLING, `−8 to −3` WEAK, `±3` STEADY, `3–8` STRONG, `>8` THRIVING

## 7. Visual language: one channel per dimension

This is the core rule of the spec. **Each dimension owns one visual channel**, so a viewer can read them separately and the channels never fight each other.

| Dimension | Visual channel | Notes |
|---|---|---|
| **Scale** | Building height, number of bands and props | Never changes from price ticks |
| **Size level** | How much is built: buildings, upgrades and the depth of the site | Slow, and always shown as construction or wind-down (§8) |
| **Health** | Upkeep: which buildings are open, crew size, closed bays, tarps, boards and weeds | Long-term. Never builds or removes anything |
| **Direction** | **Light on the ground:** a warm sunlit patch over the plot (up), plain daylight (flat), a cloud shadow (down) | The one clear up/down cue. Light against shade, so it doesn't depend on red/green, and it reads fully zoomed out |
| **Activity** | Number and speed of people, vehicles and moving machines, and lit windows | Busy ≠ up. A falling stock can be frantic |
| **Volatility** | Style of movement: strolling when calm, running when wild | Changes speed only, never how many. Nothing flickers or shakes |
| **Events** | Temporary effects on that plot only (see §10) | Always end |

Where channels meet: Health sets how much capacity is open, and Activity fills it. A closed building never has lit windows. A halt freezes the whole plot, its light patch included.

The first version used a flag on a mast and a tinted beacon for Direction. Both are gone, because they could not be read from the full-city view.

**Hard rule: price never changes building height.** Height comes only from Scale and completed construction, which follow market cap slowly. Tying height to price would turn the city into a bar chart (the StockCity trap above).

A **legend** (toggle in the UI) explains this table in plain words with small icons. It is required, not optional: CodeCity's study only showed a benefit with legible mappings and click-to-inspect.

## 8. Construction and growth (the level ladder)

Growth works like upgrading a base in a tycoon game. What gets built follows the company's **size level** (§6), so it comes from market cap, not from Health.

**The ladder.** Every archetype has the same ten levels (`engine/ladder.ts`):

| Level | Step |
|---|---|
| 1 | the core site, always there |
| 2, 4, 5, 7, 8, 9 | a new building on the next reserved pad |
| 3, 6, 10 | an upgrade to something already standing |

Levels 4 and 7 enlarge the site first: 6 rows → 10 rows → the whole 14×14 lot. A company starts with a finished site at the level its data calls for on day 1, and is never built beyond its ceiling.

**Projects** run one at a time, one level per project, and move at each day's close:

| | Going up | Winding down |
|---|---|---|
| Building | 5 days: `STAKED → FOUNDATION → FRAME → COMPLETE` | 3 days |
| Upgrade | 3 days, under scaffolding | 2 days |
| Site enlargement (levels 4 and 7) | 2 more days, first | 1 more day, last |

| Stage | Building | Site enlargement |
|---|---|---|
| STAKED | survey stakes and rope on the empty pad | survey stakes along the new boundary |
| FOUNDATION | concrete slab and rebar | new land cleared and graded (trees removed) |
| FRAME | scaffold, crane, half-built structure | – |
| COMPLETE | finished building | the site is now one tier bigger |

Rules:
- When the level the data calls for rises above what is built, the next project starts at that day's close.
- When it falls, the newest level is **wound down**: the crew leaves, a tarp goes over the structure and it steps back through its stages. Land gained at levels 4 and 7 is given back too.
- If the data turns round mid-project, the project carries on the other way from the same point.
- The timeline is computed from the data, so the same data always gives the same stage.
- Capacity follows the site: a bigger site has more bays, so a busy day puts more trucks on the road.
- Real sizes move over months, so the demos compress this clock (DESIGN, step 3 notes).

**Decline in Health** is separate, and shows as upkeep on what already stands. Capacity is idled, never removed, and when Health recovers everything runs again. Cement:

| Health | What changes |
|---|---|
| STEADY and up | Everything runs |
| WEAK | Newest kiln line mothballed: drum wrapped in a tarp, burner cold, no smoke, chained off. Up to 40% of the truck bays coned off (at least two stay open). Crew cut to 60% |
| STRUGGLING | Only the first kiln line runs. Two thirds of the bays closed. Crew cut to 35%. Windows boarded up, silos patched, weeds in the yard |

The other archetypes follow the same rule:

| Health | Banks | Oil & Gas | Tech | Power | Fertilizer | Automobiles | Textiles | Food | Pharmaceuticals | Steel | Fuel | Sugar | Refineries |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| WEAK | front-most building closed: TO LET board, windows dark | newest pumpjack shut in: still, grey, red tag | front-most building closed: servers or windows dark, TO LET board | newest generator hall shut down: grey, dark, red tag; a cooling tower goes cold | newest bagging hall shut down: grey, dark, red tag; newest ammonia sphere rusting | newest hall shut down: grey, dark, red tag; fewer vehicles on the line | newest hall shut down: grey, dark, red tag | newest hall shut down: grey, dark, red tag | newest hall shut down: grey, dark, red tag | newest hall shut down: grey, dark, red tag | newest tanks drained: grey, red tag | newest hall shut down: grey, dark, red tag | newest tanks drained: grey |
| STRUGGLING | only the head office open; vault shut, cash machines out, garden dried out, pallets nearly empty, weeds | only the first pumpjack runs; flare out, tanks rusting, dry scrub | only the HQ open; café shut, lawn overgrown | only the first generator and cooling tower run; weeds | only the first hall runs; spheres rusted, crop withered, weeds | only the first hall runs; unsold vehicles under dust sheets, showroom dark, track empty, weeds | only the brick mill runs; a few faded lengths of cloth on the tower, dye vats dry, rolls under a sheet, catwalk empty, weeds | one pot still cooks; unsold cartons under sheets, field bare, terrace closed, weeds | one flask still bubbles; unsold cartons under sheets, herb beds bare, pharmacy shut, weeds | furnace cold and ladle empty, a few bars still rolled; steel in the yard rusting, magnet crane still, weeds | station lights off, all pumps but one bagged, main tank empty and rusting, car wash and shop shut, weeds | a few dry stalks left to crush, the pan barely bubbling; unsold sacks under sheets, field cut to stubble, juice stall shut, weeds | furnace low, flare out, few bubbles, tanks rusting, drums under sheets, fire station shut, pond dried up, weeds |

Banks and tech close their front-most building first rather than the newest, so the first closure is always in view; the HQ never closes, nor does a tech company's first coding studio. All archetypes also close bays and cut the crew as cement does.

## 9. Sector-specific operations

The same channels apply everywhere, but each district shows *activity* in its own way:

| District | Quiet | Busy / Frenzy |
|---|---|---|
| Banks | the vault opens rarely, few people, few lit windows, a cash van parked | coins roll into the vault again and again, queues, vans and cars in every bay, nearly every window lit |
| Oil & Gas | pumpjacks nodding slowly, small flare | pumpjacks fast, big flare, tankers in every bay |
| Cement | conveyor slow, one truck parked | conveyor fast, trucks in every bay, kiln glowing, thick smoke |
| Tech | a couple of people coding, few server lights, slow rings of signal | every desk taken, code filling the screens, servers blinking fast, lit windows, shoppers in the phone shop |
| Power | thin steam, few lit windows, a rare spark on the lines | thick steam, generator fans fast, sparks racing down the lines, coal trucks in every bay |
| Fertilizer | a trickle of pellets in the tower, few sacks on the belts | pellets streaming down the tower, full belts, sack trucks in every bay |
| Automobiles | a couple of vehicles on a slow line, few lit windows | a full line, fast robots and lift, test drivers out, transporters in every bay |
| Textiles | the loom barely moving, few lit windows | cones spinning, cloth streaming through the printer, three models on the catwalk, trucks in every bay |
| Food | the pots barely stirred, few lit windows | pots steaming, packs racing down the spiral, a full terrace, trucks in every bay |
| Pharmaceuticals | flasks barely bubbling, granules lying low in the capsule | granules whirling to the top, a full belt, a queue at the pharmacy, vans in every bay |
| Steel | ladle barely moving, a wisp of smoke | ladle swinging and pouring in sparks, bars racing through the rolls, crew on the high beam, trucks in every bay |
| Fuel | a car or two at the pumps, one tanker loading | every pump taken and a queue behind, the tank level racing, car wash full, tankers in every bay |
| Sugar | rollers barely turning, a few lazy bubbles in the pan | rollers and spinner flat out, the pan boiling hard, a queue at the juice stall, trucks in every bay |
| Refineries | a low fire, a few lazy bubbles in the column | the furnace roaring, the column bubbling hard, fuel racing down the pipes, a tall flare, tankers in every bay |

**Site plan.** Every archetype uses one plan within its lot: a vehicle strip along the side street on the right (one vehicle per bay, always at the front of the view), the build area beside it, and a strip of new land at the front per tier. Tall parts stand on the back edges, low parts in front. What each level adds:

| Level | Banks | Oil & Gas | Cement | Tech | Power | Fertilizer | Automobiles | Textiles | Food | Pharmaceuticals | Steel | Fuel | Sugar | Refineries |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | head office, vault with a coin track, cash machines, pallets of money | drilling rig, tank, flare, control hut, pumpjack | kiln line, quarry, conveyor, silos, hall | glass head office with a sign on its roof, coding studio, phone tower | cooling tower, boiler house and stack, generator hall, switchyard, pylon | prilling tower, ammonia plant, bagging hall with its belt | body hall, assembly line, vehicle tower, parts, yard of new vehicles | brick mill, thread cones, loom, cloth line, drying tower, rolls of cloth | silos, three pots, kitchen, lift, cooling spiral, packer, cartons | laboratory, three flasks, capsule tower, belt with filler and boxer, drums, cartons | furnace, scrap hoist, ladle bay, ingots, rolling line with two stands, scrap bins, steel yard | main tank, pump house and pipes, petrol station with three pumps, price sign, yard of goods | cane yard, crusher with its belt, heap of crushed fibre, glass boiling pan, spinner, belt with cube press and bagger, by-product, sacks | tank of crude oil, furnace, glass column, five pipes and tanks, flare, what it is known for |
| 2 | banking hall | pumpjack | silo bay | data center | generator hall | bagging hall | final assembly hall | weaving hall | packing hall | packing hall | rolling hall | second tank | sugar hall | control room with dials |
| 3 (upgrade) | head office gains 2 floors | taller derrick | raised silos, bucket elevator | HQ gains 2 floors, taller phone tower | taller stack | taller prilling tower | vehicle tower gains 2 floors | taller drying tower, longer cloth | cooling spiral gains 2 turns | taller capsule tower | taller furnace | taller main tank | taller boiling pan | taller column |
| 4 (site grows) | branch | pumpjack | second kiln line | second office, café | cooling tower, coal bay with a belt to the boiler house | ammonia sphere, sack yard | engine hall | sewing hall | second packing hall | second packing hall | second rolling hall | car wash | packing hall | two bigger tanks (petrol, diesel) |
| 5 | garden | tank pair | two silo bays | phone shop (telecom, phones) or second coding studio (software) | generator hall | bagging hall | round showroom | dye vats | the company's own field or herd | herb garden | scrapyard with a magnet crane | pair of tanks | cane juice stall with rope beds | fire station with a drill |
| 6 (upgrade) | clock tower | taller flare, bigger burner | taller preheaters with one more floor, taller stack | cooling units with turning fans on the data centers | bigger switchyard, second pylon and lines down the yard | third converter, gas drum | paint shop with a chimney | boiler house with a brick chimney | cold store with roof fans | sterile lab with roof fans | fume cleaner with a fan | solar panels on the station roof | boiler house burning the crushed fibre, with a chimney | second furnace chamber |
| 7 (site grows) | second branch | pumpjack | third kiln line | second data center | generator hall | bagging hall | fourth hall | finishing hall | third packing hall | third packing hall | third rolling hall | second pair of tanks | cane field | pond with ducks, fed by the cleaned water |
| 8 | regional office | gas processing unit | packing house | satellite dishes | cooling tower | ammonia sphere | test track | catwalk | food terrace with stalls | pharmacy | steel frame going up, crew at lunch on its beam | shop with a big cup of tea on its roof and tables outside | second packing hall | two more tanks (jet fuel, gas) |
| 9 | second row of pallets | tank pair | two silo bays | staff cricket pitch | solar field | test field | second yard | second rack of rolls | second row of cartons | second row of cartons | second steel yard | second yard of goods | second yard of sacks | drums on pallets |
| 10 (upgrade) | helicopter and its pad on the vault | two-storey control centre, floodlights | wider quarry with an excavator, second storey on the hall | glass bridge between the two offices | glass control room on the boiler house, wind turbine | second prilling tower | glass lounge and terrace on the tower roof | design studio under a striped awning on the tower | greenhouse on the kitchen roof | DNA helix turning on the laboratory roof | control cabin over the ladle bay | taller price sign with a turning drop | candy-striped pipe winding up the pan | stair with lamps winding up the column |

These are visual metaphors, not claims about real production.

## 10. Events (v1 set)

Each event has: `id`, `target` (company / sector / market), `type`, `startTick`, `durationTicks`, `magnitude` (0–1 from the significance number). Effects scale with magnitude and always end.

| Event | Trigger (starting rule) | Effect |
|---|---|---|
| Volume spike | activity hits FRENZY | two searchlights sweep the sky |
| Big move up | direction UP_HARD and magnitude above threshold | by sector: a fountain of gold coins and fluttering banknotes (banks), a gusher (oil), confetti and hot kilns (cement), a drone light show (tech), arcs of electricity over the plant (power), a beanstalk up the prilling tower (fertilizer), a race round a loop of road in the sky (automobiles), patterned carpets flying round with riders (textiles), popcorn bursting out of the pots over the yard (food), giant capsules shot out of the tower that pull apart and spill colored beads (pharmaceuticals), red-hot girders that fly in and lock into a tower over the mill, then cool to the company's color (steel), striped hot-air balloons lifting off from the station (fuel), candyfloss spun onto a giant stick over the boiling pan (sugar), five stunt planes flying rings round the column, each trailing one fuel's color (refineries) |
| Big move down | direction DOWN_HARD and magnitude above threshold | a siren, plus by sector: a gust blowing banknotes across the site (banks), a black smoke column (oil), a dust cloud (cement), error windows popping open over the campus and part of the lights dark (tech), a power cut: steam and sparks stop, windows dark (power), a cloud of leaking gas (fertilizer), the new vehicles in the yard breaking down in steam, hazard lights blinking (automobiles), the cloth on the tower ripping and blowing away (textiles), the pots boiling over and spilling across the yard (food), pills pouring out of the tower over the yard (pharmaceuticals), molten metal running glowing and steaming from the caster (steel), pump hoses breaking loose and thrashing about, spraying fuel or gas (fuel), giant ants marching in and carrying off the sugar (sugar), a leak in every layer of the column, five colored jets landing in puddles and sticking plasters that don't help (refineries) |
| New 20-day high | close more than 1% above the 20-day high | a pillar of gold light and a golden ring over the plot for a day |
| New 20-day low | close more than 1% below the 20-day low | a small rain cloud over the plot for a day |
| Trading halt | scripted | that plot freezes, barrier tape appears; nothing else stops |
| Resume | scripted | a green pulse ripples out from the plot |
| Dividend | scripted | coins in gold and the company's accent color drift down over the plot |

Later: IPO (a new company built through the full construction lifecycle), announcements.

**Cooldown:** the same event type can't fire on the same company more than once every 2 days of simulated time.

## 11. Sector and market

**Sector state**, from its companies:
- `breadth` = share of companies with direction UP or better, minus share DOWN or worse (−1…+1). Uses company states, not the average return.
- `activity` = average activity level.
- The district shows these through **shared props**: street lamps, a district landmark (a giant note-counting machine for banks, an old wooden derrick that drills and strikes oil, a giant concrete mixer for cement, a giant old computer typing its own code for tech, a giant round electricity meter for power, a giant sack of fertilizer in a field that grows back, a giant turning sports car wheel for automobiles, a giant spool with a threaded needle, and two buttons beside it, for textiles, a giant pot of rice over a fire for food, a giant mortar and pestle grinding herbs for pharmaceuticals, a giant anvil struck by a hammer in the air for steel, a giant old petrol pump filling a can for fuel, a gur maker stirring a giant pan of boiling cane juice over a fire for sugar, a giant kerosene lantern for refineries), and ambient traffic on the avenues around it.
- **Sector rally / selloff** only fires when breadth ≥ +0.67 or ≤ −0.67 (shares are counted over every company in the pool). One star company can't light up the district.

**Market state**, from all companies:
- `breadth` (same formula across all 46), weighted lightly by scale.
- `QUIET · NORMAL · BROAD_RALLY · BROAD_SELLOFF · STORMY` (stormy = high volatility across many companies).
- Shown through the **Exchange landmark** (its dome light and plaza crowd) and the **sky**: a slightly warmer, brighter sky in broad rallies, overcast in broad selloffs, light rain when stormy. Subtle, never a full-screen effect.

**As built:**
- Sector and market state are computed every tick in `engine/aggregate.ts`; thresholds live in `AGGREGATE_RULES`. A mood must hold 2 ticks before it shows. Market mood is BROAD_RALLY / BROAD_SELLOFF at breadth ±0.5, QUIET when average activity is low, else NORMAL; `stormy` is a separate flag (a quarter of companies WILD, or 60% CHOPPY or worse), never set during a broad rally.
- District landmarks sit in each park: the banks' note counter (counts faster with activity), oil's derrick (drills and gushes more often), cement's concrete mixer (drum turns faster), tech giant computer (types faster), power's electricity meter (disc and numbers turn faster), fertilizer's sack with a harvester circling it (drives faster, and the wheat grows back faster). Around each: lamp posts that shine brighter as breadth rises, a sunlit or shaded patch over the park, bunting only in a sector rally, and cars on the district's outer streets (count and speed follow sector activity).
- The Exchange follows the market index against its last close: a dome light that brightens as it rises, a sunlit or shaded patch over its square (full at 2% a day), and a seesaw with the bull up when it is higher and the bear up when it is lower (`engine/seesaw.ts`). Its crowd and fountains follow market activity.
- The sky gradient and sunlight ease toward the market mood; rain falls when stormy.
- Scenario plans can `gap` at the open, so a rally can show from the first tick of the day.

- Clicking a district's park opens its card: mood, breadth meter, activity, each company's move (click through to the company) and why the district looks the way it does. The legend (button or `L`) explains every channel.

**Cross-sector links:** dropped. Tech network arcs between the districts were built and removed after review: they cluttered the view. Districts stay visually separate.

## 12. Stability rules (no flicker)

- **Smoothing:** volatility uses a rolling swing, activity the day's volume so far, health a 20-day return, and size a 60-day average of market cap.
- **Hysteresis:** to move up a level, the value must clear the threshold by 10%; to drop back, it must fall 10% below.
- **Minimum dwell:** a company stays in a level for at least 2 ticks, and in a size level for at least 5 trading days (3 in the demos).
- **Cooldowns** on events (see §10).
- **Smooth transitions:** the renderer eases between levels (agents fade in and out, the light patch cross-fades) instead of snapping.

## 13. Data layer

```ts
interface Observation {                // one company, one tick
  ticker: string;
  day: number;
  tick: number;
  price: number;
  volume: number;
  halted?: boolean;
  dividend?: boolean;
}

interface MarketData {                 // the boundary: all the engine is given
  days: number;
  history: Record<string, History>;    // daily closes and volumes before day 1
  capHistory: Record<string, number[]>; // about 5 years of daily market caps
  observations: Observation[][];       // [tick][company]
}
```

- Now: `sim/run.ts` generates a `MarketData` from a seeded scenario script (see §14) and `runMarket` turns it into one snapshot per tick.
- For real data: `data/psxSource.ts` turns a snapshot of daily PSX prices into the same `MarketData` (format in DESIGN §10). It is tested but not connected to a feed or to the app.
- 25 days of price and volume history before Day 1 are generated so 20-day averages work from the start.
- Company names, share counts and starting market caps are real figures typed into config; sector cap ranges are estimates; everything that moves is simulated.
- Every simulated number is labeled **Simulated** in the UI. Never present it as real PSX data.

## 14. Demo scenario ("Two months on the Exchange")

Forty trading days, so growth and decline have room to play out. It loads first; the older "Lucky Cement in focus" scenario stays in the picker. Each day's caption describes the market story; construction follows market cap, so the player adds a "Sites:" line computed from the data. Companies outside the original twelve follow a quieter leader in their sector (UBL, PPL, DGKC or TRG); the smaller power, fertilizer, automobile, textile, food, pharmaceutical, steel, fuel, sugar and refinery companies share a quiet part of their own.

Days below are when a change shows at that day's close.

| Days | What happens | What you should see |
|---|---|---|
| 1–2 | Normal market; day 2 quiet | Calm city; on day 2 a hazier sky and a nearly empty Exchange plaza |
| 3 | SYS volume spike | Searchlights and racing pulses on SYS; others unchanged |
| 5–8 | All the banks gap up together; SYS keeps climbing | Bank district rallies: bunting, bright lamps, a sunlit park, coins flying into the money pot; SYS starts enlarging its site (day 6), then an office block |
| 6 | OGDC frenzy, price flat | Oil yard frantic but OGDC's plot stays in plain daylight (busy ≠ up) |
| 7 | K-Electric jumps on heavy trading | Searchlights, and arcs of electricity over its plant |
| 9–13 | Cement weakens broadly | Fewer trucks, slower conveyors; MEBL finishes level 9 and SYS level 4 (day 13) |
| 10 | DGKC trading halt and resume | Only DGKC's plot freezes |
| 11 | Fauji Fertilizer jumps on heavy trading | Searchlights, and a beanstalk up its tower |
| 12 | AVN wild swings, ends flat | Everything on its plot runs, with no clear direction |
| 14–15 | Broad selloff, day 15 the worst | Overcast sky, dim lamps, shadows over every district, rain on day 15; LUCK starts winding down |
| 16–24 | The selloff reaches the sites | Tarps and wind-downs across cement; PPL loses a level; MEBL and HBL finish the projects they had started (day 16) |
| 17 | Relief rally | Almost everything opens higher; the sky clears with a warm horizon |
| 18 | LUCK dividend | Coin shower over LUCK only |
| 20–22 | Power opens higher together for three days | The power district rallies; coins over HUBC for its dividend (day 22) |
| 23–25 | Fertilizer opens higher together for three days | The fertilizer district rallies |
| 24–40 | HBL slides | Weak (day 26), then only the HQ stays open (struggling, day 28); its site winds down from level 6 to 3 |
| 26–40 | OGDC slides | A pumpjack shut in, then the flare out (struggling, day 28); its site winds down from level 8 to 5 |
| 16–40 | MARI climbs steadily | Builds from level 7 to its ceiling, level 9 (day 38) |
| 26–40 | FCCL recovers; the rest edge up | FCCL turns strong (day 33) and builds back to level 2 (day 39) |
| 26–40 | HUBC climbs while K-Electric slides | HUBC builds from level 7 to 9 (day 39); K-Electric turns weak (day 30) and struggling (day 37), its generators shutting down |
| 21–37 | ILP jumps, NML pays a dividend, SAPT crashes, then the mills open higher together for three days | Carpets fly over ILP (day 21); coins over NML (day 28); SAPT's cloth rips (day 32); the textile district rallies (days 35–37) |
| 23–31 | NATF jumps, FCEPL crashes, NESTLE pays a dividend, then the food companies open higher together for three days | Popcorn over NATF (day 23); FCEPL's milk boils over (day 24); coins over NESTLE (day 26); the food district rallies (days 29–31) |
| 11–35 | The drug makers open higher together for three days, ABOT jumps, SEARL drops hard, HALEON pays a dividend | The pharmaceutical district rallies (days 11–13); capsules burst over ABOT (day 19); pills spill across SEARL's yard (day 34); coins over HALEON (day 35) |
| 18–36 | INIL pays a dividend, the steel makers open higher together for three days, ISL jumps, MUGHAL drops hard | Coins over INIL (day 18); the steel district rallies (days 25–27); girders build a tower over ISL (day 29); molten metal runs across MUGHAL's yard (day 36) |
| 4–37 | PSO jumps, APL pays a dividend, the fuel companies open higher together for three days, SSGC drops hard | Balloons over PSO (day 4); coins over APL (day 16); the fuel district rallies (days 31–33); hoses break loose at SSGC (day 37) |
| 8–40 | TSML jumps, JDWS pays a dividend, HABSM drops hard, the other sugar mills open higher together for the last three days | Candyfloss over TSML (day 8); coins over JDWS (day 20); ants in HABSM's yard (day 30); the sugar district rallies (days 38–40) |
| 9–36 | ATRL jumps, CNERGY drops hard and keeps sliding, PRL pays a dividend, the refineries open higher together for three days | Stunt planes over ATRL (day 9); CNERGY's column leaks (day 28); coins over PRL (day 31); the refinery district rallies (days 34–36) |
| 28–30 | The automobile companies open higher together for three days | The automobile district rallies |
| 34–39 | INDU pays a dividend, SAZEW jumps, HCAR crashes | Coins over INDU (day 34); cars race round a loop of road in the sky over SAZEW (day 38); HCAR's yard breaks down in steam (day 39) |
| 26–40 | EFERT climbs; FATIMA crashes on day 33 | EFERT builds from level 5 to 7 (day 38) and pays a dividend (day 36); gas leaks over FATIMA (day 33), which ends the story struggling |
| 28–40 | The stars grow again | MEBL reaches level 10 for good (day 31); SYS reaches level 6 (day 37) and starts enlarging its site |

## 15. UI

- **World first.** All UI is small and sits at the edges.
- **Click a company** → compact side panel: name, ticker, sector, a level for each dimension, active events, and a short "why it looks like this" (e.g. *"Busy: … (volume 2.4× a normal day)."* and *"Cloud shadow over the plot: down (−1.8% today)."*).
- **Click a district** → sector breadth and activity, plus which companies drive it.
- **Company on this lot** (in the company card): swap in another company of the sector (§4).
- **Legend toggle** (§7).
- **Bottom dock**, folded away at first into a small bar with play/pause, the day and the time; pressing the day opens it, and the arrow in its corner folds it again. Two tabs. **Player:** scenario picker, play/pause, speed, step tick/day forward and back, scrubber, reset. **Lab** (`B`): force any level, build stage, state or event on the selected company, or step through every state of the ladder; the camera flies to the company and playback pauses while it is open.
- **Map editor** (`E`, or Edit map): the city flat from above. Move a company or the park to any lot of its sector, take a company off the map or put another on (one to eight per sector), or move a sector to another block, trading places if one is there. The Exchange stays in the middle. Works by dragging, or by clicking an item and then its new place. Nothing changes until Save; saved in this browser only.
- **Overrides:** the lab, or Force state in the company card. While anything is forced, a clear "Override active" banner is shown.
- Sound (`src/sound/`) is off until the player presses the speaker in the top right corner or M, and is synthesized, with no audio files. You hear what the camera looks at: zoomed out, a soft city hum that follows market activity with every sector faintly in it; over a district, only its companies; at one company, only that one, panned to its side of the screen. A site's loudness and pace follow its activity, and a halt silences it. Up close, cows moo at a dairy that has them in its field. The bronze bull and bear by the Exchange's doors speak when you stay up close to one (about every 20 seconds, and they stop when you leave): the bull a smug moo and a cash register when the index is up, a sorry moo and a sad trombone when it is down; the bear a laugh when it is down (a belly laugh and a villain's, in turn), a yawn and snoring when it is up; a plain moo or a hum when it is even. Rain sounds in a storm. An event in earshot plays one short cue as it starts (at most three per tick); scrubbing and jumping are silent.
- Respect `prefers-reduced-motion` (`world/calm.ts`), live: sirens, lamps and searchlights hold still instead of flashing or sweeping, bursts, showers and rain are sparse and slow, people and vehicles move at half speed, and the camera jumps instead of gliding. Counts, light and every event stay readable. In dev, `__calm(true)` in the console forces it.

## 16. Project layout

```
src/
  engine/          state engine (pure TS): levels, events, size, ladder, construction,
                   sector and market moods, lab helpers, visual.ts (state → visual targets)
  data/            adapter from real daily prices to the engine (not connected)
  sim/             scenario scripts, seeded price and cap-history generators
  config/          companies, roster, sectors, layout, thresholds
  world/           kit.tsx (shapes), Static.tsx (merging), movers.tsx (moving things drawn together), agents.tsx (people, vehicles)
    scene/         canvas, camera, ground, roads, districts, sky and weather
    buildings/     archetype recipes, the Exchange, site geometry
    construction/  building sites and upgrades under way
    effects/       event effects, light patches, halt tape
  ui/              cards, bottom dock (player, lab), legend, labels
  store/           Zustand stores: simulation, roster, selection
  gallery/         dev-only asset gallery and visual editor
tests/
tools/             the editor's Vite plugin and source rewriter
```

## 17. Milestones

Build step by step. Each milestone ends with something you can open in a browser and judge.

**M1 — The city stands** *(done)*
Isometric camera with pan and zoom, ground, roads, the Exchange, four districts, one company per sector built from code shapes, click to select. No market data yet.
*Done when:* the city looks coherent and charming even standing still.

**M2 — One company comes alive (the proof)** *(done; the site design has since become the level ladder, §8)*
State engine + scenario source + demo bar. One company (start with LUCK; the cement chain is the most visual) fully wired: direction cue, activity agents, volatility rhythm, one or two events, construction slot.
*Done when:* stepping through a short script visibly takes LUCK from quiet → busy → frenzy → big move, while its neighbors stay unchanged. **If this doesn't feel good, we fix the visual language before going on.**

**M3 — Full city** *(done)*
All companies (12 then, 75 on the map now, with growth and decline visuals for banks, oil and tech following the cement pattern), sector and market state, sky and Exchange reactions, the full demo scenario, company and district panels, legend.
*Done when:* every row of the §14 table can be seen happening.

**M4 — Polish** *(under way)*
Done: the level ladder with its art for every sector, ten more sectors (power, fertilizer, automobiles, textiles, food, pharmaceuticals, steel, fuel, sugar, refineries), a city grid with the Exchange in the middle and room for more sectors, light patches in place of flags, the lab, up to six companies per sector with swaps, the asset gallery and editor, reduced-motion support, proximity sound, a desktop performance pass (~960 draw calls in the opening view then, ~1,180 with the power district and the new layout, ~1,300 with fertilizer, ~1,480 with automobiles, ~1,720 with textiles, ~1,930 with food and the outer ring, ~1,650 after a second pass, ~1,820 with pharmaceuticals, ~2,000 with steel, ~2,200 with fuel, ~615 after moving things were drawn together, ~650 with sugar, ~660 with refineries).
Open: nothing scheduled. The app is desktop first; phone performance (`?perf` on a real phone) is parked.

**M5 — Real data ready** *(done)*
The adapter from daily PSX prices to the engine (`src/data/psxSource.ts`), its snapshot format and the open questions about a feed (DESIGN §10). No live feed: showing PSX prices in public needs a licence first.

**Backlog** (not scheduled; pick up when there's room)
- ~~**Asset gallery**~~ *(done: run `npm run dev`, open `/psx-world/?assets` or `?assets=<id>`. Registry in `src/gallery/assets.tsx`: add an entry and it appears in the list. Each asset sits on a turntable with grid, freeze and refit, its look knobs, Health, Activity, Volatility, Today, Halt, site tier and construction stages, the file and line it lives in (read from the source, so it follows edits) and live mesh and triangle counts.)*
- ~~**Visual asset editor**~~ *(done, on top of the gallery: tick Edit parts and click a box, cylinder, cone, dome, ball or roof. Change its size, position, rotation (°), color, glow, rounding or shadow with the fields, or drag the move/rotate gizmo; edits preview live as drafts, Save writes only those attributes into the source (a one-value diff), and Undo/Redo (Cmd/Ctrl+Z) walk back through saves. Duplicate and Delete rewrite the JSX; both are refused for a part inside a loop or condition. Plain values only: computed ones (`x`, `accent`) show dashed and read-only, and a part made in a loop edits all its copies. Mechanics: `tools/assetEditor.ts` (Vite plugin: tags each shape with `__src`, serves `/__editor/*`, writes only `src/world/*.tsx`) and `tools/editorParts.ts` (the tested source rewriter). Dev only; not in the build. Also covers `Blob` (the faceted lump a tree crown is made of) and the placed `Tree` (position, size, leaf color) and `Car` (color, position, heading); a click picks the smallest part and an up-arrow button picks the part it sits in. And `ActivityWindows`, the lit/dark wall of windows on a building: pick one window to get the whole wall, with its position, width, depth, floors, columns, floor height, lit and dark colors and Closed (a count like `floors - 1` stays read-only). The instanced forest (`Trees`, 280 scenery trees and each lot's reserved-land trees) follows the tree model: it draws one real `TreeModel` off-screen and builds its instances from it, so editing a tree's trunk or crowns (in the gallery's *Forest* asset, or on any Tree) changes every tree, live as a draft and in the source on Save; click a tree in the forest to pick its part. Not editable: where each forest tree stands and its size and green, which are seeded and computed, not written in the source. Vehicle bays: `BayLines` and `ClosedBay` are placed elements (line color, how far along the strip; a bay's z is computed from `BAY_Z`), their insides now have plain positions so they can be moved and resized, and a *Bay layout* panel edits the shared numbers `BAY_Z`, `DOCK_X` and `STREET_X` in `sitePlan.ts`, which apply on Save (then the page reloads) because they are baked into the code, with a warning when two bays overlap or leave the lot; the site-plan tests are the real check. Vehicles: pick a vehicle's body, then use the up arrow to reach the vehicle (`CashVan` stripe, `Van` stripe, `Tanker` and `MixerTruck` cab; the in-use values are computed from the company accent, so they show read-only) and the `BayVehicles` fleet, whose trip settings (trips per clock unit, the gap between bays, and when a vehicle has arrived, leaves and is gone, as shares of the trip) are attributes with the old numbers as defaults, so a change previews live as the vehicles drive and Save adds the attribute to that site's `BayVehicles`. Not covered: which vehicle goes in which bay, and how many are out, which are decided in code.)*
- ~~**Mixer truck**~~ *(done: the drum sits on a cradle clear of the chassis, and is a grey pear shape with a chute; thin spiral fins show it turning.)*

## 18. Testing

- **Unit tests (engine):** level calculation, hysteresis and dwell, breadth math, event triggers, cooldowns and expiry, the construction timeline (start / advance / reverse / wind down / same data, same stage), determinism (same seed → same states).
- **Site-plan tests:** no two parts overlap or leave the pad, and silos never hide the kilns.
- **Scenario check:** a test runs the demo scenario and asserts the key states in §14 (e.g. "day 6: OGDC activity FRENZY, direction FLAT").
- **Visual check:** a short manual checklist per milestone, using the lab and the player.

## 19. Open questions

- Day/night cycle tied to market hours? It looks nice but might compete with the "lit windows = activity" channel.
- Which sectors come next? Fifteen blocks of the outer ring are free; README has the steps.
- Do we eventually want a real PSX data source, and which one? It needs a licence or PSX's written permission first (DESIGN §10).
