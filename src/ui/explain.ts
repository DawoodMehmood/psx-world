import { COMPANY_BY_TICKER, type Archetype } from '../config/companies';
import type { Activity, CompanyState, EventType, Health } from '../engine/types';

export const EVENT_LABEL: Record<EventType, string> = {
  VOLUME_SPIKE: 'Volume spike',
  BIG_UP: 'Big jump up',
  BIG_DOWN: 'Big drop',
  NEW_HIGH: 'New 20-day high',
  NEW_LOW: 'New 20-day low',
  HALT: 'Trading halted',
  RESUME: 'Trading resumed',
  DIVIDEND: 'Dividend',
};

/** What each activity level looks like on each kind of site (SPEC §9). */
const ACTIVITY_LOOK: Record<Archetype, Record<Activity, string>> = {
  cement: {
    QUIET: 'few trucks and workers',
    NORMAL: 'trucks and workers coming and going',
    BUSY: 'more trucks, workers and a faster conveyor',
    FRENZY: 'every bay busy, the conveyor and kilns flat out',
  },
  bank: {
    QUIET: 'few people, few lit windows, the vault opens rarely',
    NORMAL: 'coins rolling into the vault, people and cash vans coming and going',
    BUSY: 'the vault opens often, more people queue, most windows lit',
    FRENZY: 'coins pouring into the vault, long queues, every bay busy, every window lit',
  },
  oil: {
    QUIET: 'pumpjacks nodding slowly, a small flare',
    NORMAL: 'pumpjacks at a steady pace',
    BUSY: 'pumpjacks speed up, the flare grows, more tankers',
    FRENZY: 'everything pumping flat out, a big flare, tankers in every bay',
  },
  tech: {
    QUIET: 'a couple of people coding, few server lights and lit windows',
    NORMAL: 'people coding at their desks, server lights blinking',
    BUSY: 'most desks taken, code filling the screens, servers blinking fast',
    FRENZY: 'every desk taken, servers flashing, nearly every window lit',
  },
  power: {
    QUIET: 'thin steam, few lit windows, a rare spark on the lines',
    NORMAL: 'steady steam and generators turning',
    BUSY: 'thick steam, generators speed up, more coal trucks',
    FRENZY: 'steam billowing, every window lit, sparks racing down the lines',
  },
  fertilizer: {
    QUIET: 'a trickle of pellets in the tower, few sacks on the belts',
    NORMAL: 'pellets falling steadily and sacks riding the belts',
    BUSY: 'pellets pouring down the tower, full belts, more sack trucks',
    FRENZY: 'pellets streaming, every window lit, sack trucks in every bay',
  },
  auto: {
    QUIET: 'a couple of vehicles on a slow line, few lit windows',
    NORMAL: 'the line, the robots and the tower lift working steadily',
    BUSY: 'a full line, faster robots, more test drivers and transporters',
    FRENZY: 'the line flat out, every window lit, transporters in every bay',
  },
  textile: {
    QUIET: 'the loom barely moving, few lit windows',
    NORMAL: 'thread, loom and cloth running steadily',
    BUSY: 'cones spinning fast, cloth streaming through the printer, more trucks',
    FRENZY: 'the loom flat out, every window lit, trucks in every bay',
  },
  food: {
    QUIET: 'the pots barely stirred, few packs on the belt',
    NORMAL: 'pots cooking, packs winding steadily down the spiral',
    BUSY: 'pots steaming, packs racing down the spiral, more trucks and diners',
    FRENZY: 'the belts flat out, every window lit, trucks in every bay',
  },
  fuel: {
    QUIET: 'a car or two at the pumps, the tank level barely moving',
    NORMAL: 'cars filling up at the pumps, a truck loading now and then',
    BUSY: 'every pump taken, cars waiting behind, more trucks',
    FRENZY: 'a queue out to the street, tank levels racing, trucks in every bay',
  },
  sugar: {
    QUIET: 'the rollers barely turning, a few lazy bubbles in the glass pan',
    NORMAL: 'cane riding up to the rollers, juice boiling in the glass pan, sugar on the belt',
    BUSY: 'rollers and spinner turning fast, the pan boiling hard, more trucks and people at the juice stall',
    FRENZY: 'the rollers flat out, every window lit, trucks in every bay',
  },
  refinery: {
    QUIET: 'a low fire in the furnace, a few lazy bubbles in the glass column',
    NORMAL: 'the furnace burning, five fuels bubbling in the glass column and running to their tanks',
    BUSY: 'the furnace burning high, the column bubbling hard, more tankers',
    FRENZY: 'the furnace roaring, fuel racing through the pipes, tankers in every bay',
  },
  steel: {
    QUIET: 'the ladle barely moving, a wisp of smoke, few bars on the rolling line',
    NORMAL: 'the ladle pouring, glowing bars rolling down the line',
    BUSY: 'the ladle swinging fast, bars racing through the rolls, more trucks',
    FRENZY: 'the line flat out, every window lit, trucks in every bay',
  },
  pharma: {
    QUIET: 'the flasks barely bubbling, few pills on the belt',
    NORMAL: 'flasks bubbling, granules swirling in the capsule, pills riding the belt',
    BUSY: 'granules whirling, a full belt, more trucks and a queue at the pharmacy',
    FRENZY: 'the belts flat out, every window lit, trucks in every bay',
  },
};

/** What weak and struggling health look like on each kind of site (SPEC §8, decline). */
const DECLINE_LOOK: Record<Archetype, Partial<Record<Health, string>>> = {
  cement: {
    WEAK: 'the newest kiln line is mothballed, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'only the first kiln runs, most bays are closed, windows are boarded up and weeds come through the yard',
  },
  bank: {
    WEAK: 'the front-most building has closed with a TO LET board, a van bay is coned off, one pallet of money is gone and fewer people come in',
    STRUGGLING: 'only the head office stays open, the vault stays shut, the cash machines are out, the garden has dried out and the pallets nearly empty',
  },
  oil: {
    WEAK: 'the newest pumpjack is shut in, a tanker bay is closed and the crew is cut back',
    STRUGGLING: 'only the first pumpjack runs, the flare is out, the tanks are rusting and scrub grows in the yard',
  },
  tech: {
    WEAK: 'the front-most building has gone dark with a TO LET board, a van bay is coned off and fewer people are around',
    STRUGGLING: 'only the head office and the first coding studio stay open, the servers are dark, the café is shut and the lawn is overgrown',
  },
  power: {
    WEAK: 'the newest generator hall is shut down, a cooling tower has gone cold, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'only the first generator and its cooling tower run, most truck bays are closed and weeds grow in the yard',
  },
  fertilizer: {
    WEAK: 'the newest bagging hall is shut down, an ammonia sphere is left to rust, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'only the first bagging hall runs, the crop has withered and weeds grow in the yard',
  },
  auto: {
    WEAK: 'the newest hall is shut down, a transporter bay is closed and the crew is cut back',
    STRUGGLING: 'only the first hall runs, unsold vehicles stand under dust sheets, the showroom is dark and weeds grow in the yard',
  },
  textile: {
    WEAK: 'the newest hall is shut down, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'only the brick mill runs, faded cloth hangs on the tower, the dye vats are dry and weeds grow in the yard',
  },
  food: {
    WEAK: 'the newest hall is shut down, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'one pot still cooks, unsold cartons lie under sheets, the field is bare and weeds grow in the yard',
  },
  fuel: {
    WEAK: 'the newest tanks are drained and grey, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'the station lights are off, all pumps but one are bagged, the tanks rust and weeds grow round them',
  },
  sugar: {
    WEAK: 'the newest hall is shut down, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'a few dry stalks are all the cane left to crush, unsold sacks lie under sheets, the field is cut to stubble and the juice stall is shut',
  },
  refinery: {
    WEAK: 'the newest tanks are drained and grey, a tanker bay is closed and the crew is cut back',
    STRUGGLING: 'the furnace burns low, the flare is out, the tanks rust, the fire station is shut and the pond has dried up',
  },
  steel: {
    WEAK: 'the newest hall is shut down, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'the ladle hangs empty, few bars are rolled, the steel in the yard rusts and weeds grow round it',
  },
  pharma: {
    WEAK: 'the newest hall is shut down, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'one flask still bubbles, unsold cartons lie under sheets, the pharmacy is shut and weeds grow in the yard',
  },
};

/** A gas network has homes where the other fuel companies have a petrol station. */
const GAS_LOOK: { activity: Record<Activity, string>; decline: Partial<Record<Health, string>> } = {
  activity: {
    QUIET: 'little gas in the main, the stoves on a low flame',
    NORMAL: 'gas flowing along the main to the stoves in the homes',
    BUSY: 'gas streaming to the homes, stoves flaring, more trucks',
    FRENZY: 'the main full, the pressure gauge near red, trucks in every bay',
  },
  decline: {
    WEAK: 'the newest tanks are drained and grey, a truck bay is closed and the crew is cut back',
    STRUGGLING: 'only the first home still has gas, the gauge is at zero, the gasholder rusts and weeds grow round it',
  },
};

const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

/** Plain-language reasons for what the plot looks like right now (SPEC §15). */
export function explain(c: CompanyState, forced: boolean): string[] {
  if (c.halted) return ['Trading is halted, so the whole plot is frozen behind barrier tape.'];
  const { archetype, fuel } = COMPANY_BY_TICKER[c.ticker];
  const look = fuel === 'gas' ? GAS_LOOK : { activity: ACTIVITY_LOOK[archetype], decline: DECLINE_LOOK[archetype] };
  const why: string[] = [];
  const vol = forced ? '' : ` (volume ${c.volumeRatio.toFixed(1)}× a normal day)`;
  why.push(`${{ QUIET: 'Quiet', NORMAL: 'Normal activity', BUSY: 'Busy', FRENZY: 'Frenzy' }[c.activity]}: ${look.activity[c.activity]}${vol}.`);
  const today = forced ? '' : ` (${pct(c.dayChangePct)} today)`;
  why.push(
    {
      UP_HARD: `Bright sunlit patch over the plot: up strongly${today}.`,
      UP: `Warm sunlit patch: up${today}.`,
      FLAT: `Plain daylight: about flat${today}.`,
      DOWN: `Cloud shadow over the plot: down${today}.`,
      DOWN_HARD: `Deep cloud shadow: down sharply${today}.`,
    }[c.direction],
  );
  if (c.volatility !== 'CALM') {
    why.push(c.volatility === 'WILD' ? 'People and vehicles run: the price is swinging wildly.' : 'People and vehicles hurry a little: the price is choppy.');
  }
  const r20 = forced ? '' : ` (${pct(c.return20Pct)} over 20 days)`;
  const decline = look.decline[c.health];
  why.push(`Health ${c.health.toLowerCase()}${r20}${decline ? `: ${decline}` : ''}.`);
  const project = c.expansion ? { what: 'Enlarging the site', ...c.expansion } : c.slots.find((s) => s.stage !== 'EMPTY' && s.stage !== 'COMPLETE');
  const sizeLine = `Size: level ${c.level} of 10 (most it can reach: ${c.ceiling})${c.levelTarget !== c.level ? `, working towards level ${c.levelTarget}` : ''}.`;
  if (project) {
    const what = 'what' in project ? project.what : 'A building on a reserved pad';
    why.push(project.paused ? `${what} is being wound down: the crew has gone and a tarp covers it. ${sizeLine}` : `${what} (${project.stage.toLowerCase()} stage) as the company's size grows. ${sizeLine}`);
  } else why.push(sizeLine);
  return why;
}
