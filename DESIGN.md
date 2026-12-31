# PSX World — Data-Driven Design (v2)

**Status (28 December 2026): accepted, and built up to step 5 of the migration plan (§11).** SPEC.md describes the city as it stands; this file keeps the reasoning, the rules and the build notes. Sections 1–10 are the design as proposed, so they differ from the code in these places:

| Section | Design | Built |
|---|---|---|
| §3.1 | `scale` moves with the smoothed cap | fixed per company, from the market cap in config |
| §3.2 Health | sector rank, 20-day return and 52-week position | the earlier rule: 20-day return plus half its lead over the sector median |
| §3.4 Activity | volume blended with liquidity | volume against the 20-day average only |
| §3.7 | sector and market cycle position | not built |
| §4 | bays = 1 + ⌊level / 2⌋ | 3, 5 or 7 bays by site depth |
| §4 ladders | the tables below | some items changed during review; SPEC §9 lists what is there |
| §5 | replay of the last 60 days | steps day by day from a settled site on day 1, which is the same thing over a whole scenario |
| §6 Health | WEAK closes a third of the buildings; THRIVING adds ornaments | WEAK closes one; no ornaments |
| §10 | `MarketSource` and `PsxSource` | no `MarketSource`; the boundary is `MarketData` in `engine/market.ts`, and `data/psxSource.ts` builds one from daily prices |

**Goal:** the city is a deterministic function of market data. Given the data for a company at a moment, we know exactly what its site looks like. The same rules must work for simulated data today and live PSX data later.

---

## 1. Principles

1. **One owner per visual.** Each factor owns one set of visuals; none overlap.
2. **Derive, don't configure.** A company's size and starting state come from its data, not hand-typed numbers in `companies.ts`.
3. **Slow things build, fast things animate.** Size and Health change over days with visible construction or wind-down. Direction and Activity change within the day.
4. **Short animations are free, long ones are derived.** Anything under about a minute (a truck pulling in, fireworks) is free-running; two viewers need not see the same frame. Anything lasting hours or days (construction, wind-down) is computed from the data timeline so every viewer sees the same stage.
5. **Read it zoomed out.** Visuals must be legible on the full-city view: crowds, lit windows, whole buildings open or closed, light and shadow on the ground, smoke, beams of light. Small details (flags, flicker, beacon tints) are removed.
6. **Demolition is allowed.** Structure follows the data in both directions.
7. **Hard stops.** Beyond the top level a company stays at the top visual; below the bottom, at the bottom.
8. **Rule: price never changes height.** Size moves only on a slow, smoothed market-cap signal (§3.1), never on a tick or a day's move.

## 2. Data contract

Everything above the engine consumes these shapes and nothing else.

**Per company, static** (refreshed rarely): `ticker`, `sectorId`, `archetype`, `plot`, `accent`, `sharesOutstanding`, `freeFloat` (optional).

**Per company, series:** daily adjusted close and volume (adjusted for splits and bonus issues), at least 5 years if available; intraday ticks for the current day if available.

**Per sector, reference:** `capRange { low, high }` taken from the **full listed sector universe**, not just the companies we draw (§3.1). For the simulation this is hand-seeded in config; for live data it comes from the full sector list.

**Per market, reference:** `capRange { low, high }` across all listed companies.

The boundary is `MarketData`. `data/psxSource.ts` builds one from real daily prices (§10).

## 3. Factors

Timescale column: **S** slow (daily update, smoothed), **F** fast (per tick).

| Factor | Speed | Question it answers | Owns |
|---|---|---|---|
| Size ceiling | S | How big can this company's site ever be? | maximum level |
| Cycle position | S | How much of that has it developed, versus its own past? | built level |
| Health | S | Is it in good shape over the long term? | upkeep, which buildings are open |
| Direction | F | Up or down today? | light pool on the plot |
| Activity | F | How busy is it today? | crowd, vehicles, lit windows |
| Frantic | F | Calm or hectic? | movement style |
| Events | F | Something special happened | beams, fireworks, halt tape |

### 3.1 Size: levels 1–10

A company has a **ceiling level** C and a **built level** B, both from 1 to 10. Level 1 is the core site; levels 2–10 are nine growth steps (§4).

**Smoothed cap.** `cap = adjusted close × sharesOutstanding`, averaged over 60 trading days (`smoothCap`).

**Position within the sector and market (log scale):**
```
Psector = clamp01( (ln smoothCap − ln sector.low) / (ln sector.high − ln sector.low) )
Pmarket = same, against market.low / market.high
```
`sector.high` is set slightly above the current largest company, so even the leader is not automatically at level 10.

**Ceiling level.**
```
C = clamp( round(1 + 9 × (0.7·Psector + 0.3·Pmarket)), 1, 10 )
```
Size relative to the sector counts most; market weight stops the median company of a tiny sector claiming a leader's site. Weights are tunable.

**Cycle position** (how developed versus its own past):
```
Y = clamp01( (ln smoothCap − ln low5y) / (ln high5y − ln low5y) )
```
`low5y` and `high5y` are the min and max of `smoothCap` over a 5-year window (or what exists). A company near its own all-time high has Y near 1; in a bear market Y is low, which leaves room to grow when the market recovers.

**Built level.**
```
B = clamp( round(1 + (C − 1) × Y), 1, C )
```
A company can never be built beyond its ceiling. A small company at its all-time high reaches its own small ceiling and stops; it shows its good fortune through polish (Health, events), not footprint. A leader in a bear market sits low on the ladder with headroom above.

**Young listings.** With under about one year of history there is no meaningful cycle, so `B = C` and the UI marks size as low-confidence.

**Stability.** B changes only at end of day; moves one step at a time; requires the unrounded value to pass the half-step by a 0.15-level margin (hysteresis); minimum dwell 5 trading days.

Two consequences, confirmed in `engine/size.ts` tests: hysteresis leaves a dead band, so a raw level of 5.5 settles at 5 when climbing and at 6 when falling (the replay in §5 fixes the start, so this stays deterministic); and a company at the very bottom of its sector still has ceiling 2, because the market-share term counts for 30%.

**Scale** (0–1) is the continuous position of `Psector` inside its level, and drives tower heights and prop counts *within* a level. It moves only with `smoothCap`.

### 3.2 Health

Five bands from a score in 0–1:
```
H = 0.35 · sectorRank20  +  0.25 · absReturn20  +  0.40 · position52
```
- `sectorRank20`: percentile of the 20-day return among the full sector universe.
- `absReturn20`: `clamp01((return20 + 15%) / 30%)`, so a rank-leader in a crashing market does not read as THRIVING.
- `position52`: `(close − 52w low) / (52w high − 52w low)`.

| Band | H |
|---|---|
| STRUGGLING | < 0.20 |
| WEAK | 0.20–0.40 |
| STEADY | 0.40–0.60 |
| STRONG | 0.60–0.80 |
| THRIVING | ≥ 0.80 |

Updates at end of day; hysteresis 0.02; minimum dwell 2 days. **Health never starts, pauses or undoes construction.** It decides which *existing* buildings are open and how well kept the site is.

### 3.3 Direction

Today's % change vs previous close: FLAT within ±0.75%, UP/DOWN to ±3%, UP_HARD/DOWN_HARD beyond. (PSX circuit breaker is ±7.5%; moves near the limit add the hard-move effect at full strength.) Existing hysteresis and dwell apply.

### 3.4 Activity

```
v  = today's volume ÷ expected volume at this time of day (20-day average)
f  = clamp01( 0.5 + 0.5 · ln(v) / ln(4) )          // v=1 → 0.5, v=4 → 1, v=¼ → 0
Lq = sector percentile of (20-day avg turnover ÷ smoothCap)    // liquidity
A  = 0.7·f + 0.3·Lq
```
| Band | A |
|---|---|
| QUIET | < 0.35 |
| NORMAL | 0.35–0.60 |
| BUSY | 0.60–0.80 |
| FRENZY | ≥ 0.80 |

Liquidity is the structural part: a big liquid bank is always somewhat busy; a day of 3× volume is a different signal.

### 3.5 Frantic

Calm / choppy / wild from intraday range and tick-to-tick swing (existing rule). It is not a separate visual object; it sets the **style of movement** inside Activity (§6).

### 3.6 Events

Same set as SPEC §10 (volume spike, big move up/down, new 20-day high/low, halt, resume, dividend) with the same cooldown. Their effects change (§6).

### 3.7 Sector and market state

Unchanged in logic (SPEC §11): breadth, activity, market mood, stormy flag. Added: **sector cycle position** and **market cycle position** (aggregate cap against its own 5-year range) set how developed the district and the Exchange look (lamps lit, ambient traffic, Exchange plaza size).

## 4. The level ladder

Every archetype defines the same 10-level ladder. Each level is one of:
- **B** — a new building, or
- **U** — an upgrade to something already standing (extra floors, taller stack, another tank). Upgrades are cheaper to model and animate than new buildings.

Level 1 is the core site and always exists. **Footprint** (rows of the 14×14 lot, from the back edge) grows at two levels: 6 rows at levels 1–3, 10 rows at levels 4–6, 14 rows at levels 7–10. Levels 4 and 7 begin with a site-expansion project (land cleared and graded, then the item built).

**Bays** (one vehicle each) and **crowd capacity** also follow the level: `bays = 1 + floor(level / 2)`.

### Banks (tidy downtown, glass, money at work)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | head office, strongroom with a round door, counting machine and coin track, cash machines, pallets of money |
| 2 | B | banking hall |
| 3 | U | head office gains 2 floors |
| 4 | B + site | branch |
| 5 | B | garden with trees and benches |
| 6 | U | clock tower |
| 7 | B + site | second branch |
| 8 | B | regional office |
| 9 | B | second row of pallets |
| 10 | U | helicopter and its pad on the strongroom |

### Oil & Gas (dusty industrial yard)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | drilling rig, tank, flare, control hut, pumpjack |
| 2 | B | second pumpjack |
| 3 | U | rig gets a taller derrick |
| 4 | B + site | third pumpjack |
| 5 | B | tank pair |
| 6 | U | flare stack taller, bigger burner |
| 7 | B + site | fourth pumpjack |
| 8 | B | gas processing unit |
| 9 | B | second tank pair |
| 10 | U | control hut becomes control centre; yard floodlights |

### Cement (quarry, kilns, silos)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | kiln line, quarry, conveyor, silos, hall |
| 2 | B | silo bay |
| 3 | U | silos raised; conveyor extended |
| 4 | B + site | second kiln line |
| 5 | B | loading wing |
| 6 | U | kiln stacks taller; preheater tower |
| 7 | B + site | third kiln line |
| 8 | B | clinker dome |
| 9 | B | second loading wing |
| 10 | U | quarry widened with excavators; hall extended |

### Tech & Communication (campus, data centres)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | glass head office with a sign on its roof, coding studio, phone tower |
| 2 | B | data center |
| 3 | U | HQ gains 2 floors, taller phone tower |
| 4 | B + site | second office, café |
| 5 | B | phone shop (telecom, phones) or second coding studio (software) |
| 6 | U | cooling units with turning fans on the data centers |
| 7 | B + site | second data center |
| 8 | B | satellite dishes |
| 9 | B | staff cricket pitch |
| 10 | U | glass bridge between the two offices |

### Power (power station)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | cooling tower, boiler house and stack, generator hall, switchyard, pylon |
| 2 | B | second generator hall |
| 3 | U | taller stack |
| 4 | B + site | second cooling tower (and the walled coal heap, with a belt up to the boiler house) |
| 5 | B | third generator hall |
| 6 | U | two more transformers; second pylon, lines down the yard |
| 7 | B + site | fourth generator hall |
| 8 | B | third cooling tower |
| 9 | B | solar field |
| 10 | U | glass control room on the boiler house; wind turbine |

### Fertilizer (fertilizer plant)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | prilling tower, ammonia plant, bagging hall with its belt |
| 2 | B | second bagging hall |
| 3 | U | taller prilling tower |
| 4 | B + site | ammonia sphere (and the sack yard) |
| 5 | B | third bagging hall |
| 6 | U | third converter and a gas drum on the ammonia plant |
| 7 | B + site | fourth bagging hall |
| 8 | B | second ammonia sphere |
| 9 | B | test field |
| 10 | U | second prilling tower |

### Automobiles (automobile plant)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | body hall, assembly line, vehicle tower with its lift, parts, yard of new vehicles |
| 2 | B | final assembly hall |
| 3 | U | two more floors on the tower |
| 4 | B + site | engine hall |
| 5 | B | round showroom |
| 6 | U | paint shop with a chimney |
| 7 | B + site | fourth hall |
| 8 | B | test track |
| 9 | B | second yard |
| 10 | U | glass lounge and terrace on the tower roof |

### Textiles (textile mill)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | brick mill, thread cones, loom, cloth line, drying tower, bales, rolls of cloth |
| 2 | B | weaving hall |
| 3 | U | taller drying tower, longer cloth |
| 4 | B + site | sewing hall |
| 5 | B | nine dye vats |
| 6 | U | boiler house with a brick chimney |
| 7 | B + site | finishing hall |
| 8 | B | catwalk |
| 9 | B | second rack of rolls |
| 10 | U | design studio under a striped awning on the tower |

### Food (food plant)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | silos, three pots, kitchen, lift, cooling spiral, packer, cartons |
| 2 | B | packing hall |
| 3 | U | cooling spiral gains 2 turns |
| 4 | B + site | second packing hall |
| 5 | B | the company's own field or herd |
| 6 | U | cold store with roof fans |
| 7 | B + site | third packing hall |
| 8 | B | food terrace with stalls |
| 9 | B | second row of cartons |
| 10 | U | greenhouse on the kitchen roof |

### Pharmaceuticals (medicine plant)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | laboratory, three flasks, capsule tower, belt with filler and boxer, drums, cartons |
| 2 | B | packing hall |
| 3 | U | taller capsule tower |
| 4 | B + site | second packing hall |
| 5 | B | garden of medicinal herbs |
| 6 | U | sterile lab with roof fans |
| 7 | B + site | third packing hall |
| 8 | B | pharmacy with a green cross |
| 9 | B | second row of cartons |
| 10 | U | DNA helix turning on the laboratory roof |

### Steel (steel mill)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | furnace, scrap hoist, ladle bay and caster, ingots, rolling line with two stands and a shear, scrap bins, yard of finished steel |
| 2 | B | rolling hall |
| 3 | U | taller furnace |
| 4 | B + site | second rolling hall |
| 5 | B | scrapyard with a magnet crane |
| 6 | U | fume cleaner with a fan |
| 7 | B + site | third rolling hall |
| 8 | B | steel frame going up, with the crew at lunch along its top beam |
| 9 | B | second yard of finished steel |
| 10 | U | control cabin over the ladle bay |

### Fuel (fuel depot)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | main tank with a floating roof, pump house and pipes, petrol station with three pumps, price sign, yard of goods |
| 2 | B | second tank |
| 3 | U | taller main tank |
| 4 | B + site | car wash |
| 5 | B | pair of tanks |
| 6 | U | solar panels on the station roof |
| 7 | B + site | second pair of tanks |
| 8 | B | shop with a big cup of tea on its roof and tables under parasols |
| 9 | B | second yard of goods |
| 10 | U | taller price sign with a turning drop |

### Sugar (sugar mill)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | cane yard, crusher with the belt that feeds it, heap of crushed fibre, glass boiling pan, spinner, belt with cube press and bagger, by-product, yard of sacks |
| 2 | B | sugar hall |
| 3 | U | taller boiling pan |
| 4 | B + site | packing hall |
| 5 | B | cane juice stall with rope beds |
| 6 | U | boiler house burning the crushed fibre, with a brick chimney |
| 7 | B + site | cane field |
| 8 | B | second packing hall |
| 9 | B | second yard of sacks |
| 10 | U | candy-striped pipe winding up the pan |

### Refineries (refinery)

| Lvl | Type | Adds |
|---|---|---|
| 1 | core | tank of crude oil, furnace, glass column, five pipes to five tanks, flare, what the refinery is known for |
| 2 | B | control room with dials |
| 3 | U | taller column |
| 4 | B + site | two bigger tanks: petrol, diesel |
| 5 | B | fire station: engine, crew, a drill with a burning tray |
| 6 | U | second furnace chamber |
| 7 | B + site | pond with ducks, fed by the plant's cleaned water |
| 8 | B | three more tanks: bitumen, jet fuel, gas, so each of the five fuels has one; every big tank has its fuel's name painted on it |
| 9 | B | drums and gas cylinders on pallets |
| 10 | U | stair with lamps, winding up the column |

### Adding another sector

A sector is complete when it defines: **the 10-level ladder, its closure order (§6), its activity actors, its hard-up effect, its hard-down effect, and its district landmark.** Everything else is shared. The files to touch are listed in README, *Add a sector*.

## 5. How growth and decline happen over time

B is a function of the data. What is *displayed* is a construction timeline derived from the B series, so it is deterministic and a late joiner sees the same stage.

1. Each day, compare B with the displayed level D. When they differ, queue one project per level in between, **in order, one at a time**.
2. Durations (trading days): new building **5** (STAKED 1, FOUNDATION 2, FRAME 2 → COMPLETE); upgrade **3** (STAKED 1, FRAME 2 → COMPLETE); a site expansion adds **2** to levels 4 and 7.
3. Decline reverses the queue: each level is wound down (crew leaves, tarp on, structure removed) — building **3** days, upgrade **2** days.
4. **D is computed by a bounded replay:** fold the last 60 trading days of the B series, assuming D = B at the window start. Same data → same D, with no stored state. If B reverses mid-project, the replay reaches the same answer every time.
5. A large jump (a re-rating) simply queues several projects; the city visibly catches up over weeks.

Stage visuals follow SPEC §8: stakes and rope → slab and rebar → scaffold, crane and frame → finished. Construction is independent of Health. Cranes, stacks of boards and walking paths are never placed by eye: `world/walkways.ts` finds open ground for them from each site's plan and cuts paths where something stands, and `tests/walkways.test.ts` fails if anyone on a company's site would walk through a building, a crane or the boards.

## 6. Visual vocabulary

### Shared across all sectors

| State | Macro visual |
|---|---|
| **Direction** | A **light pool** on the plot. UP: warm sunlit patch, brighter paving. DOWN: cool cloud-shadow patch, duller paving. FLAT: neutral daylight, no pool. UP_HARD: balloons and confetti. DOWN_HARD: small dark rain cloud. Light vs shade, not green vs red. |
| **Activity** | Number of people on plaza and lanes, vehicles in bays and on the street, fraction of lit windows (inside open buildings only) |
| **Frantic** | CALM: strolling people, normal vehicle speed. CHOPPY: brisk. WILD: running people, fast vehicles |
| **Health** | Lawn and tree condition (lush → dry → dead), which buildings are open, tarps, boards, weeds. THRIVING adds ornaments: fresh paint, flower beds, gold trim |
| **Size and growth** | Level ladder (§4), cranes and scaffolds during projects, teardown crews during decline |
| **Events** | Light beams into the sky: gold for a new high, sweeping white searchlights for a volume spike, red/blue sirens for a crash; fireworks; halt tape |
| **District** | Lamps lit, ambient traffic, sky tint above the district; amount scales with sector breadth, activity and cycle position |
| **Market** | Sky tone, rain when stormy, Exchange plaza crowd, searchlights from the Exchange |

Removed from the old design: the mast flag, beacon colour tint and beacon/flag flicker.

### Composition rules (where channels share a resource)

- **Health sets capacity, Activity fills it.** People and vehicles scale as `open capacity × activity fraction`. A closed building cannot have lit windows.
- **Direction and Events** never remove capacity. A local event overrides the light pool for its duration (a crash siren beats a dim pool).
- **Frantic** changes motion only, never counts.
- Zoom-out budget: effects that must read at distance (beams, crowds, light pools) are larger and simpler than detail effects (steam, sparks), which only show when zoomed in.

### Health closure rules, per sector

Closure applies to the newest ⌈⅓⌉ (WEAK) of built **buildings**; upgrades are never closed but show wear. STRUGGLING leaves only the core open.

| | WEAK | STRUGGLING |
|---|---|---|
| **Banks** | front-most building closed: TO LET board, roof greyed | only the head office open; vault shut, cash machines out, garden dried out, pallets nearly empty, weeds |
| **Oil & Gas** | newest pumpjack shut in: still, grey, red tag | only the first pumpjack runs; flare out, tanks rusting, dry scrub |
| **Cement** | newest kiln line mothballed under tarp, no smoke; about a third of bays coned off | only the first kiln line; most bays closed; windows boarded, silos patched, weeds |
| **Tech** | front-most building closed: servers dark, TO LET board | only the HQ and the first coding studio open; café shut, lawn overgrown |
| **Power** | newest generator hall shut down: grey, dark, red tag; newest cooling tower cold | only the first hall and cooling tower run; weeds |
| **Fertilizer** | newest bagging hall shut down: grey, dark, red tag; newest ammonia sphere rusting | only the first hall runs; spheres rusted, crop withered, weeds |
| **Automobiles** | newest hall shut down: grey, dark, red tag; fewer vehicles on the line | only the first hall runs; unsold vehicles under dust sheets, showroom dark, track empty, weeds |
| **Textiles** | newest hall shut down: grey, dark, red tag | only the brick mill runs; a few faded lengths of cloth on the tower, dye vats dry, rolls under a sheet, catwalk empty, weeds |
| **Food** | newest hall shut down: grey, dark, red tag | one pot of three still cooks; unsold cartons under sheets, field bare, terrace closed, weeds |
| **Pharmaceuticals** | newest hall shut down: grey, dark, red tag | one flask of three still bubbles; unsold cartons under sheets, herb beds bare, pharmacy shut, weeds |
| **Steel** | newest hall shut down: grey, dark, red tag | furnace cold, ladle hanging empty, a few bars still rolled; the steel in the yard rusts, magnet crane still, nobody on the beam, weeds |
| **Fuel** | newest tanks drained: grey, red tag | station lights off, all pumps but one under bags, main tank empty and rusting, car wash still, shop shut, weeds. Gas networks: only the first home still cooks, the gauge at zero, ovens cold |
| **Sugar** | newest hall shut down: grey, dark, red tag | a few dry stalks in the yard and on the belt, the pan barely bubbling, unsold sacks under sheets, field cut to stubble, juice stall shut, weeds |
| **Refineries** | newest tanks drained: grey | furnace low, few bubbles, flare out, tanks rusting, drums under sheets, fire station shut, pond dried up, weeds |

All archetypes also cone off bays and reduce the crew in proportion.

### Activity actors, per sector

| | QUIET | BUSY / FRENZY |
|---|---|---|
| **Banks** | the vault opens rarely, few people, a cash van parked | the vault opens again and again, queues at the hall and cash machines, vans and cars in every bay, nearly all windows lit |
| **Oil & Gas** | pumpjacks nodding slowly, small flare | pumpjacks fast, big flare, tankers in every bay |
| **Cement** | slow conveyor, one truck parked | fast conveyor, trucks in every bay, kiln glow, thick smoke |
| **Tech** | a couple of people coding, few server lights | every desk taken, code filling the screens, servers blinking fast, shoppers in the phone shop |
| **Power** | thin steam, a rare spark on the lines | thick steam, fast generator fans, sparks racing on the lines, coal trucks in every bay |
| **Fertilizer** | a trickle of pellets, few sacks on the belts | pellets streaming, full belts, sack trucks in every bay |
| **Automobiles** | a couple of vehicles on a slow line | a full line, fast robots and lift, test drivers out, transporters in every bay |
| **Textiles** | the loom barely moving | cones spinning, cloth streaming through the printer, models on the catwalk, trucks in every bay |
| **Food** | the pots barely stirred | pots steaming, packs racing down the spiral, a full terrace, trucks in every bay |
| **Pharmaceuticals** | flasks barely bubbling, granules lying low in the capsule | granules whirling to the top, a full belt, a queue at the pharmacy, vans in every bay |
| **Steel** | ladle barely moving, a wisp of smoke | ladle swinging and pouring in sparks, bars racing through the rolls, a full row of crew on the beam, trucks in every bay |
| **Fuel** | a car or two at the pumps, one tanker loading | every pump taken and a queue behind, the tank level racing, cars nose to tail in the wash, tankers in every bay. Gas networks: from a few lumps of gas in the main to a steady stream, stoves flaring, the needle near red |
| **Sugar** | rollers barely turning, a few lazy bubbles in the pan | rollers and spinner flat out, the pan boiling hard under a plume of steam, a queue at the juice stall and people on its rope beds, trucks in every bay |
| **Refineries** | a low fire, a few lazy bubbles in the column | the furnace roaring, the column bubbling hard, fuel racing down the pipes, a tall flare, tankers in every bay |

### Hard-move effects, per sector

| | UP_HARD | DOWN_HARD |
|---|---|---|
| **Banks** | a fountain of gold coins from the head office's roof, banknotes fluttering down | a gust blowing banknotes off across the site |
| **Oil & Gas** | a gusher shooting up from the wellhead | black smoke column |
| **Cement** | confetti and bright kiln glow | dust cloud over the yard |
| **Tech** | drone light show | error windows popping open; partial blackout |
| **Power** | arcs of electricity from the pylon to the transformer | power cut: windows dark, steam and sparks stop |
| **Fertilizer** | a beanstalk up the prilling tower, green and gold confetti | a cloud of yellow-green gas over the yard |
| **Automobiles** | the new vehicles race round a loop of road in the sky, chequered-flag confetti | the vehicles in the yard break down: steam, hazard lights |
| **Textiles** | patterned carpets fly round over the mill, rippling, each with a rider; confetti | the cloth on the drying tower rips: some lengths stream by a corner, others blow away over the yard, and loose thread tangles below |
| **Food** | popcorn bursts out of the pots, bounces round the yard and lies there a moment; confetti | the pots boil over: froth climbs out and what was cooking runs across the yard |
| **Pharmaceuticals** | giant capsules shoot out of the tower, turn over, pull apart and spill colored beads; confetti | pills pour out of the tower, bounce over the yard and lie there |
| **Steel** | red-hot girders fly in from all around, lock into a tower over the mill and cool to the company's color; golden sparks | the melt breaks out of the caster and runs glowing across the yard, spitting and steaming |
| **Fuel** | striped hot-air balloons in the company's color lift off one after another, burners flaring; golden confetti | the pump hoses break loose and thrash about like snakes, spraying fuel into puddles, or clouds of gas at a gas company |
| **Sugar** | a paper stick stands in the pan's chimney and pink candyfloss is spun onto it from wisps whirling in; pink and white confetti | giant ants march in along the front of the yard, round a spilled heap and out again, each with a lump of sugar on its back |
| **Refineries** | five stunt planes fly rings round the column, each trailing one of its fuels' colors, so together they draw a striped ribbon | every layer of the column springs a leak: five colored jets land in puddles, with sticking plasters round the holes |

## 7. Timescales and late joiners

| Time scale | What | Behaviour |
|---|---|---|
| < ~1 min | truck arrivals, fireworks, a crowd surge, a confetti burst | free-running; a late joiner just sees whatever is happening |
| intraday | Direction, Activity, Frantic | follows the latest data point; eases between levels |
| days | construction, wind-down, upkeep, size | derived from the data timeline (§5); identical for every viewer |

If the live source only provides daily or delayed data, the fast factors update less often and nothing else changes.

## 8. Stability (replaces SPEC §12)

- Smoothing: slow factors use rolling means (60-day cap, 20-day return); fast factors keep the existing tick smoothing.
- Hysteresis on every banded factor; minimum dwell (2 ticks fast, 2–5 days slow).
- B moves one step at a time, only at end of day.
- Renderer eases between states: crowds fade in and out, light pools cross-fade.

## 9. Testing

- **Level tables:** each factor has a pure function `data → band/level` with table-driven tests (about 5–10 cases each), including hard stops and hysteresis edges.
- **Composition:** tests for the few interaction rules in §6 (capacity × fraction, closed building has no lit windows), not for every combination of states.
- **Determinism:** same data series → same `VisualSpec`, run twice; the bounded replay (§5) gives the same D from any start inside the window.
- **Scenario check:** the demo scenario asserts key states on key days.
- **`VisualSpec`:** the engine emits one plain-data object per company (level, built units, project stage, bays open, activity fraction, light pool, health ornaments, event list). The renderer only reads it. One pure function maps state to `VisualSpec`; snapshot-test it.

## 10. Real PSX data

**Adapter** (`src/data/psxSource.ts`, tested, not connected to a feed or the app). `psxMarket(snapshot, companies, days)` replays the last `days` trading days of a snapshot and treats the rest as history; pass its `data` and `companies` to `runMarket`. A snapshot is JSON:

```json
{
  "format": 1,
  "source": "who the data came from",
  "companies": {
    "LUCK": {
      "shares": 1465000000,
      "splits": [{ "date": "2025-04-21", "factor": 5 }],
      "bars": [
        { "date": "2026-10-01", "open": 390, "high": 398, "low": 388, "close": 395, "volume": 1200000 }
      ]
    }
  }
}
```

(The numbers above only show the format.)

- **Prices are as published**, not adjusted. Splits and bonus issues go in `splits` and the adapter restates older prices and volumes. Cash dividends and rights issues are not adjusted for.
- **`shares`** is the count now, after every split. Past market caps are adjusted close × that count, so other changes in share count are missed.
- **Every company in the pool** is needed, not just the 33 on the map, because any lot can be swapped. Bad or missing data throws an error that lists the problems.
- **No bar on a trading day** means nothing traded: the last close stands and the site is quiet. It is not a halt; `halt: [from, to]` on a bar is, in ticks 0–7.
- **History:** at least 20 days before the replay for health and activity, 250 for a cycle position, about 1,250 for the full five years.
- **Inside a day is assumed.** Daily data has four prices, so the 8 ticks run open → low → high → close on an up day (high first on a down day), with volume spread evenly. Closes, health and day volume are exact; volatility and the time of day of a move are not. A feed with intraday prices should fill `observations` itself.

**To connect it:** the store calls `simulate(scenario)`; a real snapshot would need its own entry there, the real dates in the player, a caption per day (scenario notes don't exist for it), and its source and date in place of every "Simulated" label.

**Licence first.** PSX's [data services page](https://www.psx.com.pk/psx/product-and-services/data-services-vending) (read 28 Dec 2026) says its market data, live or delayed, may not be distributed or used commercially without a licence from PSX. It sells an end-of-day summary, names Capital Stake as an authorized redistributor (still subject to PSX's approval), and takes requests at marketdatarequest@psx.com.pk. A public site showing real prices is distribution, so ask before building a feed.

Findings so far (read-only checks):
- `dps.psx.com.pk/company/<TICKER>` is reachable and shows market cap, shares outstanding, free float, 52-week range, sector and the last price. That supplies `sharesOutstanding`.
- It displays 1D to 5Y charts, so history exists on the site; the underlying feed endpoint has **not** been identified (guessed paths return 404).
- The page credits capitalstake.com as the data provider.

Open work: get permission or a licence (above), which also settles the feed; a static GitHub Pages site probably cannot call PSX from the browser (cross-origin), so the likely design is a scheduled job that writes a JSON snapshot the site loads (untested). Also needed: the full sector company list (for `capRange` and peer percentiles) and a source for splits and bonus issues.

## 11. Migration plan

Each step ends with tests and a build.

1. **VisualSpec boundary.** Add the `VisualSpec` mapping and tests for the existing channels; the renderer reads it. No visual change.
2. **Fundamentals and history.** Add `sharesOutstanding` and sector/market `capRange` to config; extend the generator to produce multi-year history; compute smoothCap, C, Y, B.
3. **Ladder and derived construction.** Replace slot state with the level ladder and bounded-replay construction (§5); `startTier` leaves config.
4. **Visual vocabulary.** Remove flags and beacon tints; add light pools and beams; apply composition rules; move lit windows to Activity.
5. **Per-sector ladders.** Build the level steps for banks, oil, cement, tech, each with its Health closure and hard-move effects.
6. **PsxSource.** *(Adapter done, §10; no feed.)*

### Step 3 notes (built)

- The ladder, the construction timeline and the size series are in `engine/ladder.ts`, `engine/construction.ts` and `engine/market.ts`. `startTier` is gone; pads, tier and expansion on `CompanyState` now come from the timeline, so the renderer is unchanged.
- **Upgrade levels (3, 6, 10) have no art yet.** Their projects run on the timeline and change nothing on screen until step 5.
- **Demo clock.** With the real rules (60-day smoothing, 5-year range ratio 4) 40 trading days barely move any company. The two demo scenarios override this (`size` on the scenario: 12-day smoothing, 3-day dwell, 1.3× range) so growth and decline show in weeks. Real data uses neither override.
- A wind-down shows as the building stepping back through its stages under a tarp (paused); a footprint level's land reverts once its building is gone.
- The demo bar adds a "Sites:" line computed from the snapshots, so the captions no longer describe construction by hand.
- `scale` (tower height and props) is still the placeholder in `companies.ts`; deriving it from size comes with the art in step 5.

### Step 4 notes (built)

- **Flags, beacon tints and the volatility flicker are gone**, for companies, districts and the Exchange. Direction is a **light pool** on the plot (`world/effects/LightPool.tsx`): a soft sunlit patch when up, a cloud shadow when down, nothing when flat. A district's park and the Exchange plaza get the same pool from breadth; district lamps and the Exchange dome shine brighter as breadth rises (`glowFor`).
- **Frantic is movement style**: `pace(jitter)` speeds up everything that moves on a plot (up to 1.9× when wild). The flare and kiln flicker that used volatility is removed.
- **Lit windows already followed Activity** (and stay dark in a closed building), so nothing moved; the composition rules (`movingVehicles`, `crewMax`, `openBayCount`) now live in `engine/visual.ts` with tests.
- **New high** now raises a pillar of gold light as well as the golden crown. The other event effects are unchanged; the per-sector hard-move effects (§6) belong to step 5.
- **Phone HUD:** the site-news line from step 3 made the player bar swallow the map at 320px. On phones the caption now takes the full width under the day pill and picker, capped at four lines, and the news shows two items plus a count. Checked at 375px and 320px.

### Step 5 notes (cement, first pass; the other sectors followed, see below)

- **Upgrade projects are now on the site plan.** `CompanyState.upgrades` holds levels 3, 6 and 10 as EMPTY, FRAME (scaffolding up while fitted; paused and tarped while wound down) or COMPLETE, and `UpgradeSite` draws the scaffold and crew.
- **Cement upgrades:** level 3 raises every silo (walkway ring) and adds a second feeder belt over the quarry; level 6 makes the preheaters taller with a taller stack and a second cyclone on the back-left edge; level 10 widens the quarry with two working excavators and extends the hall.
- **Cement hard moves:** up = confetti and the kilns burn hot while it lasts (`motion.heat`); down = sirens and a low brown dust cloud instead of smoke. Other sectors still use the shared effects.
- **Visibility caveat:** the hall extension stands behind the tall preheaters, so it hardly shows from the fixed camera; the level-10 scaffold goes on the quarry, where the work is visible. Worth checking on the live site and moving if it reads badly.

### Step 5, cement review fixes (built)

- **Conveyor:** the quarry belt ran backwards and uphill and came out upside down (rocks riding underneath). `world/belt.ts` now builds its orientation with the top kept up, with a test.
- **Silos must not hide the kilns.** `world/buildings/sitePlan.ts` holds the site geometry as plain numbers plus the height rule (`hides`), and `tests/sitePlan.test.ts` checks that no kiln drum, burner hood, hall end, dome, quarry or excavator sits in a silo's line of sight, for the tallest and the smallest company. The test first reproduced the problem (burners hidden behind the silo bays). Fix: kilns are shorter (3.0 instead of 4.6), the hall sits further left, the quarry widens toward the camera instead of toward the silos, and the first upgrade lifts silos by only 0.4. The same check should be written for each sector before its art is added.
- **Size shows in bands.** Silos carry one more band for each step of company size (`siloBands`), a big company's preheaters one more floor (`preheaterFloors`), and their heights follow `scale` more strongly.
- **`scale` now comes from market cap** (its place in the sector's cap range, log scale) instead of a typed placeholder, so UBL reads bigger than MEBL and TRG far smaller. `marketCap` (Rs billions, 30 Oct 2026) is in `companies.ts`.
- **Event poles** (the two searchlights and the crash siren) stand just outside the site pad at its corners (`world/effects/posts.ts`), so nothing on any site can be in their way; before, they were placed from the effect's own size, which for a shallow site landed in the middle of the plot.
- **Last upgrade:** the hall gains a second storey instead of a longer wing (it stays out of the silos' line of sight).

### Step 5, cement second pass (built, for review by eye)

- **Raw feed:** the soaring belt is gone. A short, low belt runs from the quarry into a hopper at the first preheater's foot; the level-3 upgrade adds a bucket elevator climbing the tower's front face (buckets ride up it) and the silo walkway ring. The feeder belt over the quarry is gone.
- **No loading-wing shed:** the wing levels are just two more silo bays, the same as every other bay.
- **No dome:** level 8 is a packing house (white shed with the company band, door, windows, pallets of bags) in the gap between the second and third kiln pads. Its pad no longer overlaps a kiln pad.
- **Stockpiles** moved well inside the site's edge; **silo pennants** removed everywhere.
- **Level 10:** one clearly shaped excavator (tracks, turning cab, boom, stick, bucket) works the widened quarry; the hall's second storey stays.
- **Event poles** (two searchlights, the siren) stand inside the pad on its very corners (`world/effects/posts.ts`), not out on the street. A test checks that no cement part stands there; **the other three sectors have not been checked**, so their corners may still clash until their plans are written.
- `cementFootprints()` in `sitePlan.ts` gives every cement part a ground footprint, and tests check no two overlap and nothing but the truck strip is within 0.8 of the pad edge. The same footprint lists are still to be written for banks, oil and tech.

### Step 5, cement third pass (built, for review by eye)

- **Hopper opening** is a black rectangle in the hopper's side face that the feed belt arrives at (the +x face); the belt ends just outside it and each rock tips over the end and shrinks out of sight. (The first version had the opening on top; if the side one doesn't read, revert to the top opening in `Hopper`.)
- **Stockpiles** are back to their original sizes (r 0.8 and 0.6) and sit side by side across the front of the second kiln line's burner opening, touching and centred on the kiln's axis; the tier-2 lane that crossed them is shortened.
- **Kiln drum** starts flush against the preheater tower's face (no gap); the drum is a little longer so the burner stays clear of the silos' line of sight.
- **Packing-house roof** is rotated so its ridge runs along the shed's long side, like the hall's.
- **Expansion rope** (`world/fence.ts`): posts stand at every corner and evenly along each side, so no rope end hangs in the air.
- **Material flow** (`world/flow.ts`): rocks on the belt and buckets on the elevator stay evenly spaced however many are out, so they read as a stream, not batches of three.

### Step 5, banks, oil and tech (built, for review by eye)

- **Footprints and checks first** (`buildings/siteFootprints.ts`, `tests/siteFootprints.test.ts`): every part of the bank, oil and tech sites has a ground rectangle, and tests check no two overlap and nothing leaves the pad. They found overlaps that were already there and I moved the parts: two bank trees sat inside office wings, oil pumpjack 2's pad touched the processing-unit pad, and tech's dish farm pad overlapped a data center's (plus the café and one tree).
- **Event poles** (`effects/posts.ts`): each site now picks its pole spots from its own footprints: the true corner when free, otherwise the nearest free spot on the pad's edge. Only the front-left and back-right corners are free on banks and oil; tech's front-left is blocked at tiers 2 and 3. A test checks all four sectors at every depth.
- **Banks** (rebuilt since, see below): level 3 = HQ +2 floors and a plaza fountain; level 6 = second tower +2 floors and planters along the plaza; level 10 = glass sky bridge HQ to second tower and a gold crown on the HQ. Hard moves: gold confetti up; sirens and a rain cloud over the plaza down.
- **Oil:** the derrick shows size with bands (like cement). Level 3 = taller derrick; level 6 = taller flare with a bigger burner and flame; level 10 = the control hut becomes a two-storey control centre with a radio mast, plus floodlights round the yard. Hard moves: a gusher up; sirens and a tall black smoke column down.
- **Tech** (since rebuilt, see "Tech, rebuilt"): level 3 = HQ +2 floors and a taller mast; level 6 = relay nodes on the network line and turning cooling fans on every data center roof; level 10 = glass bridge HQ to office block and a lit crown ring on the HQ roof. Hard moves: a drone light show up; sirens, a rain cloud and part of the windows going dark (`motion.blackout`) down. The network line's pulses are now evenly spaced like cement's belt.
- Not yet checked by eye: how the sky bridges, planters and bridge/crown details read at the normal zoom; the demo scenarios never take oil or tech to level 10, so I forced that state to look at it.

### The lab (built)

Open the **Lab tab of the bottom dock** (next to Player; or press **B**, or "Open the lab" on a company card) to force any state on the selected company without touching the simulation: any level 1–10, building the next level or winding the current one down at any progress, any health, activity, direction or volatility, halted, and any event switched on until you switch it off. The ◀ ▶ arrows step through all 82 states of the ladder in order (each level finished, then every stage going up, then every stage winding down). "Show every company fully grown" sets the whole city to level 10 until it is pressed again or cleared. It pauses simulation time while open and resumes it, if it was playing, when you go back to the Player tab. It is three columns on desktop and one on phones, and the company card hides while it is open. Pure logic is in `engine/lab.ts` (`labTour`, `labSite`, `applyOverride`) with tests. The camera glides to the selected company's lot and zooms in when the lab opens and whenever you change company in it (or press "Fly the camera here"); touching the map cancels the flight.

### More companies per sector: lots and rosters (built)

- **Lots are separate from companies.** A district is a 3×3 grid of cells (eight lots plus the park in the far corner); the middle nine blocks are 180 wide and the whole city, five blocks each way, 290. `config/roster.ts` says who stands where: up to six per district by default (hand-picked for variety of size, not top-N by cap), chosen from a pool of 120 real companies (10 banks, 4 oil and gas exploration, 9 cement, 8 tech, 10 power, 5 fertilizer, 10 automobiles, 10 textiles, 10 food, 10 pharmaceuticals, 10 steel, 10 oil and gas marketing, 10 sugar, 4 refineries).
- **One district is one PSX sector** (29 December 2026, the user's rule). Six is a maximum, not a minimum: oil has the four listed exploration companies and fertilizer its five, and the empty lots are open ground. Fuel marketing (PSO, SNGP, APL, SSGC), refining (ATRL) and chemicals (LCI, LOTCHEM, EPCL, GCIL, SITC) are separate PSX sectors that could get blocks of their own; their entries are in git before that date.
- **Heights compare across sectors** (29 December 2026). What is taller in real life is taller here, but the gaps are squeezed so nothing looks giant or tiny: `cityHeight(metres)` in `sitePlan.ts` is the guide, and `tests/sitePlan.test.ts` holds each sector's tallest structure to within a fifth of it, in real-life order. Give a new sector's tallest thing a line there. Real heights used: power station chimney ~165 m (assumed; cooling towers are commonly 100 to 200 m), bank head office 116 m (MCB Tower; HBL Plaza is about 100), urea prilling tower 60 to 80 m, tech office ~60 m (assumed), drilling rig ~55 m (43 m mast on a 9 m base), car tower 48 m (Autostadt). A storey is `STOREY` (0.75) and a door about 1.0; a person is 0.8. Two liberties: the power chimney is only about as tall as the biggest bank, and cooling towers and cement preheaters stay shorter than life so they don't hide the site.
- **Bigger companies stand further back** (28 December 2026), so tall buildings don't hide small ones. The default roster sorts each district's companies by market cap onto its lots, back to front, whichever block the district is in; a test checks it. The refineries are the exception: the user placed them by hand (31 December 2026), with one empty lot in between. It uses the starting market cap, so companies keep their lots as they grow or shrink, and a viewer's own swaps stay where they put them.
- **Swaps are personal.** The company card has "Company on this lot": pick any company of that sector; choosing one already on another lot trades places. Saved in this browser only (`psx-world-roster`); "Back to the default city" clears it. Pure logic and tests in `config/roster.ts`. A swap changes the lot instantly: the site snaps to the new company's level, with no wind-down and rebuild yet.
- **Streets inside a sector are 2.4 tiles wide** (were 1.6; 29 December 2026, the user's request). Lots stay 14 × 14 and the green strips keep their width: the city grows instead.
- **The map editor** (`ui/MapEditor.tsx`, 29 December 2026, the user's request) edits a draft and saves blocks and lots together (`psx-world-blocks`, `psx-world-roster`), because a roster only fits the blocks it was made for. A roster can have gaps (`null`). Each sector's park can stand on any lot (`Parks`, saved as `psx-world-parks`): it is a lot number, and that lot gets the park's usual corner, so there are always eight lots and none is under a park. When a sector moves, `layoutAfterMove` keeps its companies and park where they stood as seen from above. A sector can fill all eight lots (it was six until the user asked, 29 December 2026); the default city still uses six. `setLayout` in `layout.ts` holds the current blocks and parks, and the ground, plots, scenery and labels are drawn again (`useCityKey`). Every block but the Exchange's can be used; a row or column with no sector in it is drawn narrower, so the names have room. To make an arrangement the default for everyone, change `cell` in `sectors.ts` and the lots in `roster.ts`.
- **Sectors read all their companies.** Sector breadth and mood use the whole pool, shown or not, so the district's mood does not change when you swap. The demo scenario has every pool company follow a leader in its sector.
- **Per-company random streams** in the generator, so adding a company never changes anyone else's numbers.
- **Opening view** is centred on the Exchange and shows its square and the near side of the districts; the whole city is one zoom-out away.
- **Performance:** with 24 lots the first measurement was ~2,460 draw calls; after the perf pass it is ~960 per frame averaged (peak frames ~1,265; day 40 ~1,180). See the skill's 2026-11-23 notes for what changed. With 12 sectors it had grown to ~2,340 (day 15 storm ~3,350); drawing moving things together (`src/world/movers.tsx`) brought it to ~615 and ~980. See the skill's log for the numbers and the remaining levers.
- Accents for new companies are derived from the ticker. The spare two lots per district are open ground for now.

### A fifth sector: power (built)

- **A city grid with the Exchange in the middle.** The four original districts met at a crossing with the Exchange on it, so any fifth one pushed it off centre. (Power was tried on an island, then behind tech; both changed after review.) Now the Exchange has the block `[0, 0]` and districts take the eight around it: 3×3, always a full square, with free corners as open ground. Blocks are 57 tiles from one avenue to the next: three lots, two streets and a 3.65-tile strip of grass and trees on each side (`STRIP`). The avenues are the streets round a block, with one more round the outside of the city. Each is a double road: two lanes each way, painted like a real undivided one: a double yellow line down the middle, open where streets and other avenues come in, and broken white between lanes (a planted middle, a concrete divider and white edge lines were tried and turned down). Traffic keeps left, as in Pakistan. (Until 29 December 2026 each district had its own ring road and a ten-tile green strip outside it, left over from the four-district crossing; the user asked for it to go. No strip at all was tried and felt too crowded. The city is 180 tiles wide instead of 188.) A sector gives its `cell` and its avenues follow. The layout and sound tests were run with power in each free corner and in three blocks further out, and passed.
- **The Exchange was rebuilt for its block:** a building about twice the size, seven columns a side, on a paved square with four corner gardens, two fountains and a crowd of up to 36 (the flags on poles along its front were removed at the user's word). Same signals as before: dome light and light patch for breadth (for the index since 30 December 2026), crowd (and now fountains) for activity.
- **The charging bull** (`buildings/Bull.tsx`, 29 December 2026, the user's idea, after the Wall Street one) stood in the front garden until 30 December 2026 and now stands outside the right-hand door, on the paving, with a **bronze bear** (`buildings/Bear.tsx`, after the one outside the Frankfurt exchange) outside the left-hand one. The other three corners each have a large fountain with a row of trees along the hedges. (Flower beds, pools and a bull in every corner were tried and turned down.) Both are landmarks, not signals: they do not change with the market.
- **The seesaw** (`buildings/Seesaw.tsx`, 30 December 2026, the user's idea) took the bull's place in the front garden and shows the whole market. It follows one number, the market index against its last close (`market.lead`, `LEAD_RULE`): the bull goes up and stays up when the index is higher, the bear when it is lower, and within about 0.1% it rocks gently around level. The one on the ground pushes off now and then but never gets level; when the lead changes, the plank tips over with a bounce. With reduced motion it only leans. (A first version rocked all the time and shared the round by breadth; a glance at the wrong moment read as the opposite, and the user had the index in mind.) The index comes in as `MarketData.index`, a level and a last close per tick. For real data that is the KSE-100's own two numbers; the PSX adapter (§10) does not pass them on yet. Simulated data has a stand-in made from the simulated companies (`sim/marketIndex.ts`). The dome light and the light over the square follow the same index (`indexLight`; they followed breadth until then, the user's call), so everything at the Exchange agrees. The sky still follows breadth, how many companies are up or down, so the two can differ as in the real market: a few big companies can lift the index while most fall. The HUD was considered for it and turned down: too tight on phones, and a moving thing in the corner pulls the eye off the city.
- **What the bronze animals say** (`src/sound/statues.ts`, 30 December 2026, the user's idea: something funny, like a meme, when you zoom in on one of them). Each reacts to the day, so the loser has a line too; the user chose to keep all four after hearing samples. The bear's winning line was first a low closed-mouth chuckle; the user asked for a clear "hahaha". The first "hahaha" was heard as "aao aao": the pitch slid down and the mouth closed on each one, and there was silence where the "h" should be. Measured against a spoken "ha ha ha", it now keeps the pitch flat and the mouth open. The next one was heard as "ah", so each "ah" stops short and a strong puff of breath leads into the next. The user took it as good enough, not perfect: if it is ever redone, use a free recorded laugh instead. The seesaw stays silent, since it does not tip all the time. No clips of real memes: they are not ours to use.
- **Zoom and hearing distance are measured from a fixed 60-tile half-width** (`VIEW_HALF`), so adding blocks changes neither. The widest zoom, the panning limits and the reach of the shadows grow with the land. Close to the Exchange you hear the market's hum, since no district is near. Hearing distance stops shrinking at one lot (17 tiles from its centre, zoom 2.8) and stretches over open ground to the nearest company, so zooming all the way in never goes silent. The closest zoom is 16 times the base view (6 until 29 December 2026, when the user asked for more).
- **Companies:** ten, with prices and share counts read from dps.psx.com.pk on 28 December 2026. The same licence question as for the other companies' figures applies (§10).
- **Sound:** mains hum that stops at 200 Hz, a low turbine rumble and an uneven sigh of steam. A test checks that nothing whines above it.
- **Cost:** 25% more companies on the map for about 13% more draw calls and 14% more triangles in the opening view. Figures are in the skill's 2026-12-28 entry.

### A sixth sector: fertilizer (built)

- **Only fertilizer:** PSX lists five live fertilizer companies (FFC, FATIMA, EFERT, AHCL and AGL; FFBL merged into FFC in 2024, and Engro Holdings is listed under investment companies), and all five are on the map. It was first filled up to six with chemical makers; those came out on 29 December 2026 under the one-sector rule above.
- **AHCL** is Arif Habib Corporation, a holding company that PSX itself files under fertilizer.
- **No steam on the towers** (29 December 2026): the falling pellets already show Activity.
- **The pellet belt** comes out of a doorway in the tower's foot, square-on, and goes in through the first hall's back wall. A pipe, a belt from the heap and a bin were tried first and looked wrong where they met the tower.
- **The prilling tower** is the sector's signature: white pellets fall behind a slot that faces the camera, thicker with Activity. Its height and bands show size.
- **Block:** `[-1, 1]`, between banks and oil, opposite power.
- **Events only scale with size:** a small company's crash is too small to fire a hard-move effect, so the day-33 crash belongs to FATIMA, not AGL.
- **Sound:** a low blower, pellets pouring (separate ticks, not hiss, which sounds like static) and full sacks landing. Tested for whine and steady beats.

### A seventh sector: automobiles (built)

- **Companies:** PSX files ten live companies under *Automobile Assembler*, and all are in the pool, with prices and share counts read from dps.psx.com.pk on 28 December 2026. Pak Suzuki (last traded April 2024) and the old Ghandhara Nissan ticker GHNL (May 2023, now GAL) still have pages there but no longer trade, so they are left out.
- **Each plant shows what its company makes** (`makes` in `companies.ts`): cars, motorbikes (Atlas Honda), tractors (Millat, Al-Ghazi) or trucks (Hinopak, Ghandhara Industries, Dewan Farooque). A company that makes several things shows one of them. The shapes are in `buildings/products.tsx`: one list per product, drawn as ordinary shapes where they stand still and as instances where they move.
- **The vehicle tower** is the sector's signature: one floor more for each step of size, a vehicle on each of the two sides the camera sees, and a lift in the front corner. Its floors cast no shadow, or the vehicles under them would be too dark to see.
- **The site follows the work from left to right** (29 December 2026, after the user's review: the line was hidden behind a shed and led away from the tower): parts, body hall, paint shop, final assembly hall, tower, then the yard beside the transporters. Bodies leave the first booth in bare metal, pass the welding robots, leave the paint booth in color and end at the tower's foot. Only low things stand in front of the line; tests check the order and the view.
- **Block:** `[1, 1]`, nearest the camera. In the opening view the player bar covers part of it.
- **Maps saved before the sector existed are kept:** `sanitizeCells` gives a sector that is missing from a saved map its usual block, or a free one if the viewer has moved something there.
- **Sound:** a low, continuous drone of motors (notes from 58 to 233 Hz, very little air), and over it a metal part set down, a door shutting, an engine started, revved and driven off, and one soft double toot. Tried and dropped after the user listened: brighter hall air with an air wrench (static), no background at all (too empty), a hand ratchet (a frog). Tested for whine, steady beats and hiss.

### An eighth sector: textiles (built)

- **Companies:** the ten largest under PSX's *Textile Composite* that we found, with prices and share counts read from dps.psx.com.pk on 28 December 2026. Spinning, weaving, synthetic fibre (Ibrahim Fibres) and apparel (Masood) are separate PSX sectors, so they are not here.
- **The site follows the work from left to right**, as at the car plant: bales, brick mill, thread cones, loom, printer, then the drying tower, with finished rolls beside the trucks. The cloth is white until the printer and patterned after it. The cloth sags between the machines, carries a scattered flower print and winds up onto a thick roll; flat cloth with evenly spaced stripes looked like a conveyor belt. The lengths on the tower hang free and are not joined to the line. Two of them carry flowers and one diamonds; the rest are striped. The same prints (`prints.tsx`) are on about half the rolls in the racks and on the trucks' loads, always including the color now on the line, so that what is printed can be followed around the site. Tests check the order and that nothing tall stands in front.
- **The drying tower** is the sector's signature: lengths of cloth in the company's color and six others, stirring in the wind. Its height, and the mill's floors, show size.
- **Block:** `[-1, -1]`, the back corner. With it the eight blocks round the Exchange are full; the next sector needs a block further out.
- **Sound:** three machines working across the hall, a sewing machine running in bursts, and cloth flapping. The background is a heavy thud, a clack and a light patter at speeds that share no beat, over a low rumble; steady notes alone were heard as a hum. The sewing machine speeds up, runs for a second or two and slows down, with pauses between. Each stitch is a dull thunk and a lighter tick with a short clank of loose metal, at most about nine stitches a second; a low note fluttering at the stitches' speed was heard as a person blowing "brrr". A loom's wooden knocks were tried first: in an even beat they are a train, and uneven they meant nothing. The motor notes under it are not whole hertz, or they line up once a second as a faint beat.

### An outer ring, and a ninth sector: food (built)

- **A full ring, not one block sticking out.** The eight blocks round the Exchange were taken, and a ninth sector on its own would have left the city lopsided. At the user's suggestion there are now sixteen more blocks all round (`RING = 2` in `layout.ts`), so the city stays a square. Food fills one; the others are open ground, with more trees than a district and a pond on six of them. A pond goes when a sector takes its block.
- **Block:** `[2, 0]`, past cement. Any other would do: the map editor can move it.
- **Companies:** ten of the largest food makers under PSX's *Food & Personal Care Products*, prices and share counts from dps.psx.com.pk on 29 December 2026. Left out: Colgate-Palmolive and others that make soap rather than food, and companies being delisted.
- **What each one packs** (`packs`: milk, snacks, jars, drinks or oil) decides what is in its pots, on its belts, in the open crates, on the truck's roof, in the larder and in its field. The packs are generic; no real brands.
- **The site follows the work from left to right:** silos, pots, the kitchen that fills the packs, a glass lift, the cooling spiral, the packer, cartons on pallets beside the trucks. A test walks a pack along the whole path to check that it never jumps.
- **The cooling spiral** is the sector's signature: packs wind down an open tower. It has more turns for a bigger company. Its belt is grey: in the company's color the packs didn't stand out from it.
- **The drop in the demo is FCEPL's,** not a small company's: a move's size counts the company's size, and Unity Foods is too small for a big effect.
- **Sound:** a cauldron bubbling over a wood fire, with a few sparks, and a cook chopping on a board. The first version had two soft machines and chops that each had a slightly different pitch, and the user heard a tune instead of a kitchen. So every chop is now the same dry knock with no note in it. The first bubbles were near 100 Hz, too low for laptop speakers; now they start at 135–470 Hz and slide up as they break. They come at random moments, because even spacing croaks like a frog. The cows (`herdLoop`) are a loop of their own, heard only near a dairy whose field is built and tended.

### A tenth sector: pharmaceuticals (built)

- **Companies:** the ten largest we found under PSX's *Pharmaceuticals*, with prices and share counts from dps.psx.com.pk on 29 December 2026. Left out for size: SAPL, OTSU, LIVEN, IBLHL and WYETH.
- **What each one makes** (`doses`: pills, capsules, syrup or vials) decides what rides the belt, lies on the open pallet and stands in the pharmacy's window. The vans carry only a stripe and a cross: the user found bottles on their roofs out of place. The packs are generic; no real brands. The shapes share a table with the food packs (`packs.tsx`), and the pallets are one component for both (`pallets.tsx`).
- **The site follows the work from left to right:** flasks, piped into the capsule tower, then a belt from its foot: loose pills to the filler, packs to the boxer, cartons to the pallets beside the vans.
- **The capsule tower** is the sector's signature: a capsule on legs, the lower half in the company's color and the upper half glass, with granules whirling inside. Taller for a bigger company.
- **The crosses are green,** as on pharmacies. The red cross is a protected emblem and is not used. The park's round mortar has one, facing the camera, as a solid block standing out from the stone; two thin ones looked stuck on, and one lying flat looked printed.
- **Block:** `[0, 2]`, past oil, in the outer ring.
- **Sound:** pills pouring into bottles in uneven rushes, a cap snapped on, slow bubbles, over the low breath of an air system. Every pill is the same dry tick with no note in it. Tested for whine, steady beats and hiss.

### An eleventh sector: steel (built)

- **Companies:** ten under PSX's *Engineering*, with prices and share counts from dps.psx.com.pk on 29 December 2026. That sector also holds companies that don't make steel, so it is named *Steel & Engineering* and shows the steel ones. Left out: KSB Pumps (pumps) and Dadex (pipes that aren't steel), Mughal's class C shares (the same company twice), and ITTEFAQ, BCL and MSCL for size.
- **What each one makes** (`steel`: coils, bars, pipes or beams) decides what leaves the rolling line, lies in the yard and rides on the trucks. `beams` stands for PECO, whose range is wider than one shape.
- **The site follows the work from left to right:** scrap up the hoist into the furnace, the ladle across its bay to the caster, then one line that starts as thick yellow blocks, turns to long red bars after the first stand and to finished steel after the second, beside the trucks. Every mill has the same line, though some of the real companies buy their steel and only roll it.
- **The furnace** is the sector's signature, in the company's color, taller for a bigger company.
- **Rust instead of dust sheets** for a struggling mill: steel left outside rusts.
- **Block:** `[0, -2]`, past tech, in the outer ring.
- **Sound:** the loudest site in the city, and a test keeps it so: a roaring furnace, a smith hammering on an anvil in uneven runs, loads of steel dropped with a boom, bars rattling over rollers, a pour that swells and sinks. The first version was mostly too deep for a laptop's speakers, and the user heard little and asked for hammering. Every blow has the same pitches, which don't agree with each other, and rings for a third of a second, or it would be a tune or a bell. Tested for held whines, steady beats and hiss.

### A twelfth sector: oil and gas marketing (built)

- **Companies:** all ten listed under PSX's *Oil & Gas Marketing Companies*, with prices and share counts from dps.psx.com.pk on 29 December 2026. Left out: SHEL, the old listing of Shell Pakistan, which trades as WAFI now, and the rights of HASCOL and OBOY. Its id in the code is `fuel`; the district with the pumpjacks is `oil`.
- **What each one sells** (`fuel`: petrol, gas, cylinders or oils) decides the main tank, the smaller tanks, the goods in the yard and the trucks. Petrol and engine oil: a tank with a floating roof. A gas network (SNGP, SSGC): a gasholder whose bell rises and falls, and pipes. Bottled gas (BPL): a ball on legs, and cylinders.
- **A gas network has homes, not a petrol station** (`GasNetwork.tsx`), because SNGP and SSGC sell to homes and not to drivers. Lumps of gas squeeze along a yellow main past four open-fronted homes, turn off at one, and its stove flares up. A pressure gauge with a flame on top stands in for the price sign, a tandoor bakery (level 4) for the car wash, and the level-6 solar panels go on the homes' roofs. At a struggling one only the first home still has gas and the needle is at zero; in a big move down the main itself breaks open. Its first version had a petrol station like the others; the user asked for the real thing.
- **The cars really queue** (`forecourt.ts`, plain numbers, tested): each stops at the furthest free pump, keeps its distance, fills up and leaves by the way it came. No one overtakes, so a queue forms by itself when trading is busy.
- **The loading arms** follow the same round as the trucks (`TRIP` in `FuelDepot.tsx`), so an arm is over a tanker only while it stands still.
- **Block:** `[-2, 0]`, past banks, in the outer ring.
- **Sound:** a low hum, fuel glugging into a tank with the pitch climbing as it fills, the nozzle's clunk and clack, a car door, and an old station's ding-ding. No engines: synthesized ones sounded like someone blowing their lips. Quieter than the steel mill, which stays the loudest.
- **The gas networks sound of kitchens:** a stove's knob and a soft "fwoomp" as it lights, a simmering pot that now and then boils up and knocks its lid about, naans slapped on a table. `soundOf` in `spatial.ts` picks a company's sound; seen from further away the district plays both, each as loud as its share of the companies.
- **Two pipes, never side by side for nothing:** white brings the fuel from the main tank to the first pump, yellow takes it from the second one, under the ground to the trucks or, at a gas network, along the back and round to the homes. They used to run together and cross by the price sign, which read as a mistake.
- **The gasholder's bell** shows how much gas is stored: up as the holder fills, down as the homes use it. Its wall is as long as its climb, so it slides out of the base and never floats above it.

### A thirteenth sector: sugar (built)

- **Companies:** ten under PSX's *Sugar & Allied Industries*, with prices and share counts from dps.psx.com.pk on 30 December 2026: the nine largest, and Mirpurkhas for its paper mill. About twenty smaller ones are left out.
- **What each one makes besides sugar** (`sugar`: molasses, ethanol, power or paper) stands in a corner of the front row: barrels, a copper still, a generator with its pole, or rolls of paper. Every mill has molasses left over; it stands for those that sell only that.
- **The site follows the work from left to right:** cane up the belt into two ribbed rollers, green juice through a pipe into the pan, dry fibre out onto a heap, sugar from the pan into the spinner, then one belt that carries loose sugar to the cube press, cubes to the bagger and sacks to the trucks. Real mills bag loose sugar and make few cubes; cubes are what everyone recognises.
- **The boiling pan is the signature,** and its glass shows the whole story in one column: green juice at the top, then gold, amber and caramel, and white sugar at the bottom.
- **The boiler house burns the fibre,** as real mills do. It is the level-6 upgrade.
- **Cane comes in on a tractor and trolley loaded far too high,** as it does on every road in season; trucks take the sacks out.
- **The juice stall** comes at level 5, so some mills have one from the first day. Cane lifts out of its tub and tips into a tray, two rollers pull it in, juice fills a glass and the crushed cane drops onto a heap. Its counter is at chest height: at first it was drawn far too big for the people.
- **Block:** `[2, 1]`, next to food, in the outer ring.
- **Landmark:** a gur maker (`scene/GurMaker.tsx`): a man in a turban stirs a wide pan of boiling cane juice over a fire, with blocks of gur stacked beside it. He stirs faster and the fire burns higher when the district is busy. The user chose it over a cup of chai and a jalebi pan (more food than sugar), a juice press (the mills have one), sacks, a heap of sugar, and a tractor going round a field (fertilizer has one; it brings the mills their cane instead).
- **Sound:** a low hum of motors, bundles of cane crunched between the rollers, juice trickling into a tank after each, and big slow bubbles from the pan. The first version had rumbling noise, single snaps and sugar sliding down a chute; the user heard white noise, popcorn and air whooshing. Tested for whine, steady beats and hiss.

### A fourteenth sector: refineries (built)

- **Companies:** all four under PSX's *Refinery* sector, with prices and share counts from dps.psx.com.pk on 30 December 2026. Two lots stay empty.
- **What each one is known for** (`refinery`) stands in the front corner: Attock bitumen, with a roller on a fresh road; Cnergyico the floating buoy where ships unload crude (with a great white shark, `Shark.tsx`, whose shape can be changed at `?assets=shark`); Pakistan Refinery jet fuel, with a plane filling up; National engine oil, poured from a giant oil can into drums on a turning table.
- **One idea carries the site:** black crude goes in on the left, five fuels in five colors come out on the right. The color is the label: layer, pipe, tank and the bands on the tankers all match (`LAYERS` in `sitePlan.ts`). The pipes come down beside the column and never cross (tested).
- **The glass column is the signature,** heavy at the bottom and light on top as in a real one: bitumen, diesel, jet fuel, petrol, gas.
- **Big events follow size** (`moveMag` in `company.ts`): NRL, the smallest, never sets one off, however hard it moves, so Cnergyico has the big drop.
- **The leaks need the column's real height,** so `CompanyPlot` passes it to the effects (`column`).
- **Block:** `[-1, 2]`, in the outer ring, touching the oil fields at a corner.
- **Landmark:** a giant laltain, the kerosene lantern (`scene/Lantern.tsx`), with a tin of kerosene and a box of matches beside it. The flame is higher when the district is busy. Chosen by the user from three ideas. Moths round the light were tried and dropped: they looked like scraps of paper.
- **Sound:** a low, steady furnace, bubbles of every size in the column, and now and then a run of gulps down a pipe, each lower than the last. The furnace hardly swells, as swelling noise was heard as air whooshing at the sugar mill. Tested for whine, steady beats and hiss.

### The banks, rebuilt (29 December 2026)

The user was not happy with the first bank sector (three plain towers and a plaza), so it was designed again to the standard of the later ones.

- **The story is the vault.** Coins roll out of the counting machine, line up along a track, the wheel on the round door spins, the door swings open on a heap of gold, the coins roll in and it shuts. The timing and the path are plain numbers in `buildings/vault.ts`; tests check that coins never touch, never jump and only pass an open door.
- **One tower, not three.** The head office carries the size (`bankFloors`, `bankTop`), with a lift up its near corner and a coin turning on its roof. Everything else is low enough to see past.
- **Jokes belong in the park and the events, not on the site.** A cash machine as tall as a house and trees with coins for fruit were built and taken out again the same day: the user found them too much. The vault's rolling coins are the one oversized thing on a bank site.
- **Money shapes** (`buildings/money.tsx`) are shared with the park and the events. Notes go by Pakistani colors: green 500s, blue 1000s, red 100s.
- **Landmark:** a giant note-counting machine since 30 December 2026 (see below); a giant *gullak*, the clay pot people save coins in, before that. (No piggy bank: a pig is the wrong symbol here.)
- **Sound:** a note-counting machine (a soft motor runs up, dry flicks of paper no two alike, then the stack tapped square), a coin dropped that bounces and settles, a handful poured into a tray, a little typing and a counter bell. The motor's note never flutters at the notes' speed, or it would be a person blowing "brrr". Asked for by the user.
- **Coins carry a dollar sign,** the user's choice over a star. It is on both faces, so it reads the right way round from either side.
- **Events never show a run on the bank:** these are real companies' names.

### Tech, rebuilt (29 December 2026)

The first campus was black sheds with blinking cubes, offices that looked like flats and a line of glowing balls nobody could name. It was designed again after the banks.

- **You can see the work.** The coding studio (`CodingStudio` in `buildings/glassRooms.tsx`) has glass walls and a glass roof, because the camera looks down into it. People sit with their backs to the camera, so their screens face it; code grows on the screens line by line. More desks fill the busier the company is.
- **What a company does** (`tech`: software, telecom or phones) shows on its roof sign (`</>`, signal bars, or a sign that is a phone itself, with apps on its screen; a small phone drawn on a board was not recognizable) and at level 5: telecom and phone companies open a phone shop, a software company a second studio, since it has nothing to sell over a counter.
- **The data center** is a plain white hall with one long window onto racks of servers. The phone tower sends out rings of signal.
- **One playful thing:** the staff's cricket pitch at level 9. The ball follows a full round: run-up, bounce, hit, catch, throw back.
- **Landmark:** a giant old desktop computer whose keys go down one by one while code types itself on the screen, with a two-button mouse beside the keyboard (the user's idea).
- **Hard moves:** the drone show stays. Down, error windows pop open over the campus instead of the rain cloud, which other sectors had too.
- **Sound:** two people typing, one near and one further off, over quiet fans and hum. Each key is a dry click, a low thock and a lighter click back up, in words of uneven length with pauses, so it has no beat (tested). Asked for by the user.
- Dropped: the network line, the lab dome, the crown on the roof and the everyday drones.

### Oil and cement, touched up (29 December 2026)

- **The rig is an open derrick** (`DrillingRig` in `OilField.tsx`), where it was a solid striped pyramid. A block on cables pushes the turning drill pipe down, then goes back up for the next length. The derrick is turned 45° so the camera looks in through one side; square to the lot, a leg stood right in front of the pipe. It stops when the company is struggling. Size shows as more red and white sections.
- **Every pipe goes somewhere** (`OIL_PIPES` in `siteFootprints.ts`): each well to a tank, the tanks to the loading arms, gas to the flare and the processing unit. The old main pipe stopped short of the tank and no pump was joined to anything. A test checks that both ends of each pipe meet something that is already built. Pumpjacks have a rod that goes down into the well.
- **Preheaters are open frames** with a cyclone on each floor, in the company's color, and gas pipes between them. The middle floors are only beams: with full floors the funnels were hidden. The level-6 upgrade adds a floor instead of a second cyclone at the back. A mothballed line's cyclones are grey.

### Three park landmarks, redone (29 December 2026)

The water tower, the flare tower and the thin wheat were the oldest landmarks and said little about their sectors. The later ones share one idea, a giant everyday thing that tells the sector's story and moves, so these now do too (`scene/landmarks.tsx`):

- **Cement:** the tilting concrete mixer of every building site. It stands turned aside, so both its body and the wet concrete in its mouth show (facing the camera, it was only a round front); the toothed ring and the blades inside show that it turns (stripes on a drum looked like candy). The wet concrete is a level, still surface with nothing in it: lumps in it were taken for stones, and two moving versions were tried and turned down: thick rolling folds with drips, and a shiny liquid with grey ripples running over it (the user's calls, 31 December 2026).
- **Fertilizer:** a giant open sack in a round wheat field. A harvester cuts its way round and spreads white grains, and the wheat behind it grows from stubble to gold by the time it returns, so nothing ever jumps back to the start. The sack is a woven 50 kg urea bag like those sold in Pakistan, with folds in its cloth and lettering printed on it (no maker's name); it was a plain smooth sack, a quarter smaller (the user's call, 1 January 2027).
- **Oil and gas:** first a giant nodding pumpjack, now a gusher (next section). The user liked the pumpjack's machine enough to want it on the companies' sites, whose pumpjacks were only a few plain shapes, so it lives on there (`buildings/Pumpjack.tsx`): the crank, arms, beam and rod are a true linkage. Turned down on the way: a cutaway of the ground with a rig drilling into it (a landmark stands on the surface, so showing what is under it made no sense), a giant barrel gushing oil, and an oil platform in a pool of sea (well liked, but too much for a park; it is in the git history, in the commit "Oil companies get the detailed pumpjack").

### Four more park landmarks, chosen on screen (30 December 2026)

The user compared several of each in the running city. The rule they follow: one giant, familiar thing, with the sector's product in action. A landmark is never the same machine as the ones on the companies' sites.

- **Banks:** a note-counting machine (`scene/NoteCounter.tsx`). It draws notes from the stack, drops them on the pile and counts to a hundred; the bundle is strapped and taken away. It replaced the *gullak*, the clay pot people save coins in, which the user also liked: it is in the git history, up to the commit "The giant pumpjack is back in the oil park".
- **Oil and gas:** an old timber derrick (`scene/OilGusher.tsx`). Its drill goes down, oil wells up and bursts through the top, and it dies down and starts again. Turned down: a giant three-coned drill bit and a pipeline with a valve.
- **Power:** the round glass electricity meter on so many walls in Pakistan (`scene/ElectricityMeter.tsx`), in place of the wind turbine, which power companies already have. The disc spins, the numbers roll and a clear lamp blinks red. An electrician's screwdriver, pliers and two loose screws lie in front of it, where the paving was bare (the user's idea, 1 January 2027). Turned down: a light bulb, a plug and socket, a dam, a battery and a square meter.
- **Automobiles:** a sports car wheel (`scene/AlloyWheel.tsx`): a thick road tyre, forked spokes, and a brake that stays still behind them. It replaced a plainer giant wheel. A cross-shaped wheel wrench and two wheel nuts lie in front, where the paving was bare (1 January 2027). Turned down: a toy car, and two cut-open engines, one straight and one V-shaped.

Steel's anvil and pharma's mortar follow the rule less closely, being the tool and not the product. The user is fine with them as they are. The hammer strikes a bare face, as the user asked on 29 December 2026: a red-hot bar was tried twice on 1 January 2027 and looked like a ribbon across the anvil, then like a gauge set into it.
- **Sound starts at once (1 January 2027):** the loops take about two seconds to draw, which used to freeze the page on the first click. A background worker (`src/sound/loops.worker.ts`) now draws them three seconds after the page opens, or on the click if that comes first; each kind of site joins in when its loop is there.
- **Smooth landmarks (1 January 2027):** each of the 14 landmarks was looked at up close with the user and its flat sides rounded. The rest of the city (trees, vehicles, small buildings, steam) stays low-poly: there are hundreds of them, and that is the style. Steam looks the same everywhere; a soft, see-through kind was tried on the sugar pan and taken out for that reason. Bark must be nearly smooth: deep ridges were called "way too rough". The two tool holes on the anvil read as stray spots and were removed.

### One green, unless the ground means something (30 December 2026)

Every district had its own ground colour, mostly slightly different greens, which only looked inconsistent. At the user's request they share one (`GRASS` in `config/sectors.ts`), the same as the open land round the city. A sector keeps another ground only if its work calls for it: sand for oil and gas exploration, pale quarry stone for cement. The others were checked and none needs its own.

**The paving under the landmarks** (`scene/Plinth.tsx`, 31 December 2026, the user's request): one shared base of two round steps, 2.6 from the middle, in all 14 parks. Their edges are truly round (`Cyl` with `round`), not the 18 flat sides other cylinders have, which showed as corners at this width (the user's call). Each landmark used to draw its own, from 1.85 (textiles) to 3.2 (sugar). The landmark and everything beside it stay on the upper step. The gur maker and the lantern were made about a tenth smaller to fit, and the small things beside them moved in. The same day the landmarks were evened out too, so that each fills its paving about equally on screen (not the same height: a wide pan and a tall lantern would then look wrong side by side). Their sizes sit side by side in `SIZES` in the same file; set a new landmark's there. The stone is one color everywhere, the cream and beige that Tech had (`STONE`, the user's pick): each park used to have its own shade, which meant nothing.

**Lamps in the parks** (`scene/parkPlan.ts`, 30 December 2026, the user's idea): one beside each arm of the path cross, always on the left as you walk out. They used to stand on the diagonals, so one was hidden behind the landmark and one stood in front of it. Nothing round or tall stands right behind a lamp, where its globe looked like a mistake, and no tree stands in front of one or on a path. The bushes in the corners are low, uneven clumps with the trees' facets; they were plain balls and looked like it. The corner behind the landmark is left empty, with no bush or tree: one there showed over the landmark's top (the user's call).

## 12. Items to tune by eye, and open questions

Starting numbers to tune: all band thresholds, weights (0.7/0.3 ceiling; 0.35/0.25/0.40 health; 0.7/0.3 activity), the 60-day and 5-year windows, build durations, hysteresis margins, the level at which footprint steps.

Open:
- Does the light pool read clearly enough for Direction at the zoomed-out view? Prototype on one company before committing.
- Is market cap an acceptable proxy for size, given it measures valuation rather than assets? The ceiling function stays isolated so book value or assets can replace it later.
- Where does the sector's `capRange` come from for the simulation, and how often is it refreshed for live data?
- Does Health need a market-relative component beyond the absolute return term?
