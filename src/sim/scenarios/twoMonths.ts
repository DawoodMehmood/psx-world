import { COMPANIES } from '../../config/companies';
import type { DayPlan, Scenario } from '../types';

/**
 * The full demo (SPEC §14): every company has a story over two months of
 * trading. Fictional data, not a historical record.
 *
 * Each segment applies a plan to some tickers over a range of days; a later
 * segment overrides an earlier one on the same day. '*' means every company.
 */
type Segment = [tickers: string[] | '*', from: number, to: number, plan: DayPlan];

const inSector = (id: string) => COMPANIES.filter((c) => c.sectorId === id).map((c) => c.ticker);
const without = (xs: string[], drop: string[]) => xs.filter((t) => !drop.includes(t));

/**
 * Every company the city can show has a part in the story. The three the story
 * is about keep their own beats; the rest of their sector follows a quieter
 * leader (UBL, PPL, DGKC and TRG; the power, fertilizer, automobile, textile, food, pharmaceutical, steel, fuel, sugar and refinery followers share one each), so district moods read with a full roster.
 */
const OIL = inSector('oil');
const CEMENT = inSector('cement');
const BANK_FOLLOWERS = without(inSector('banks'), ['MEBL', 'HBL', 'UBL']);
const OIL_FOLLOWERS = without(inSector('oil'), ['OGDC', 'PPL', 'MARI']);
const CEMENT_FOLLOWERS = without(inSector('cement'), ['LUCK', 'DGKC', 'FCCL']);
const POWER = inSector('power');
const POWER_FOLLOWERS = without(POWER, ['HUBC', 'KEL']);
const FERTILIZER = inSector('fertilizer');
const FERTILIZER_FOLLOWERS = without(FERTILIZER, ['FFC', 'EFERT', 'FATIMA']);
const AUTOS = inSector('autos');
const AUTO_FOLLOWERS = without(AUTOS, ['SAZEW', 'INDU', 'HCAR']);
const TEXTILES = inSector('textiles');
const TEXTILE_FOLLOWERS = without(TEXTILES, ['ILP', 'NML', 'SAPT']);
const FOOD = inSector('food');
const FOOD_FOLLOWERS = without(FOOD, ['NATF', 'FCEPL']);
const PHARMA = inSector('pharma');
const PHARMA_FOLLOWERS = without(PHARMA, ['ABOT', 'SEARL', 'HALEON']);
const STEEL = inSector('steel');
const STEEL_FOLLOWERS = without(STEEL, ['ISL', 'MUGHAL']);
const FUEL = inSector('fuel');
const FUEL_FOLLOWERS = without(FUEL, ['PSO', 'SSGC']);
const SUGAR = inSector('sugar');
const SUGAR_FOLLOWERS = without(SUGAR, ['TSML', 'HABSM']);
const REFINERIES = inSector('refinery');
const REFINERY_FOLLOWERS = without(REFINERIES, ['ATRL', 'CNERGY']);
const TECH_FOLLOWERS = without(inSector('tech'), ['SYS', 'TRG', 'AVN']);

const SEGMENTS: Segment[] = [
  // 1–8: a quiet day, a tech spike, a bank rally, a frantic but flat oil day
  ['*', 2, 2, { volume: 0.45 }],
  [['SYS'], 3, 3, { drift: 3.5, volume: 4.5 }],
  [['SYS'], 4, 8, { drift: 0.5, volume: 1.3 }],
  // Pakistan State Oil jumps on heavy trading
  [['PSO'], 4, 4, { drift: 4.5, volume: 4.5 }],
  // the banks gap up at the open together, so the district rallies all day
  [['MEBL'], 5, 8, { gap: 1, drift: 0.6, volume: 2 }],
  [['HBL'], 5, 8, { gap: 0.9, drift: 0.5, volume: 1.8 }],
  [['UBL', ...BANK_FOLLOWERS], 5, 8, { gap: 0.9, drift: 0.4, volume: 1.6 }],
  [['OGDC'], 6, 6, { volume: 4.2, zigzag: 0.6 }],

  // K-Electric jumps on heavy trading
  [['KEL'], 7, 7, { drift: 4.5, volume: 4.5 }],

  // Tandlianwala jumps on heavy trading
  [['TSML'], 8, 8, { drift: 4.5, volume: 4.5 }],

  // 9–13: cement weakens broadly; a DGKC halt; AVN swings wildly
  [CEMENT, 9, 11, { drift: -1.5, volume: 0.45 }],
  [['DGKC'], 10, 10, { drift: -0.8, volume: 0.45, halt: [2, 5] }],
  // Attock Refinery jumps on heavy trading
  [['ATRL'], 9, 9, { drift: 4.5, volume: 4.5 }],
  [['MEBL'], 9, 13, { drift: -0.3 }],
  [['HBL'], 9, 13, { drift: -0.4 }],
  [['UBL', ...BANK_FOLLOWERS], 9, 13, { drift: -0.5 }],
  [['SYS'], 9, 13, { drift: 0.1 }],
  // the zigzag nets half a swing up, so a matching drift down ends the day flat
  [['AVN'], 12, 12, { zigzag: 2, drift: -1.5, volume: 2.2 }],

  // Fauji Fertilizer jumps on heavy trading
  [['FFC'], 11, 11, { drift: 4.5, volume: 4.5 }],

  // the drug makers open higher together for three days
  [PHARMA, 11, 13, { gap: 1, drift: 0.5, volume: 1.7 }],

  // 14–15: a broad selloff, day 15 the worst
  ['*', 14, 14, { drift: -2.2, volume: 1.8 }],
  ['*', 15, 15, { drift: -5, volume: 3.2 }],

  // 16–25: an uneven recovery: banks and tech first, cement lags
  [['MEBL'], 16, 25, { drift: 0.9, volume: 1.3 }],
  [['UBL', ...BANK_FOLLOWERS], 16, 25, { drift: 0.7, volume: 1.2 }],
  [['HBL'], 16, 23, { drift: 0.4, volume: 1.1 }],
  [['SYS'], 16, 25, { drift: 0.6, volume: 1.2 }],
  [['TRG', 'AVN', ...TECH_FOLLOWERS], 16, 25, { drift: 0.5, volume: 1.1 }],
  [OIL, 16, 25, { drift: 0.3 }],
  [CEMENT, 16, 25, { drift: 0.1, volume: 0.7 }],
  [['LUCK'], 18, 18, { drift: 0.6, dividendTick: 3 }],
  // power opens higher together for three days, and HUBC pays a dividend at the end of it
  [POWER, 16, 25, { drift: 0.4, volume: 1.1 }],
  [POWER, 20, 22, { gap: 1, drift: 0.5, volume: 1.7 }],
  [['HUBC'], 22, 22, { gap: 1, drift: 0.5, volume: 1.7, dividendTick: 3 }],
  // fertilizer has its three days a little later
  [FERTILIZER, 16, 25, { drift: 0.4, volume: 1.1 }],
  [FERTILIZER, 23, 25, { gap: 1, drift: 0.5, volume: 1.7 }],
  [AUTOS, 16, 25, { drift: 0.4, volume: 1.1 }],
  // Interloop jumps on heavy trading
  [TEXTILES, 16, 25, { drift: 0.4, volume: 1.1 }],
  [['ILP'], 21, 21, { drift: 4.5, volume: 4.5 }],
  // National Foods jumps on heavy trading; FrieslandCampina Engro drops the day after
  [FOOD, 16, 25, { drift: 0.4, volume: 1.1 }],
  [['NATF'], 23, 23, { drift: 4.5, volume: 4.5 }],
  [['FCEPL'], 24, 24, { drift: -5.5, volume: 4.5 }],
  // Abbott jumps on heavy trading
  [PHARMA, 16, 25, { drift: 0.4, volume: 1.1 }],
  [['ABOT'], 19, 19, { drift: 4.5, volume: 4.5 }],
  // International Industries pays a dividend; the steel makers open higher together for three days
  [STEEL, 16, 25, { drift: 0.4, volume: 1.1 }],
  [['INIL'], 18, 18, { drift: 0.5, volume: 1.3, dividendTick: 3 }],
  // the fuel companies: Attock Petroleum pays a dividend
  [FUEL, 16, 25, { drift: 0.4, volume: 1.1 }],
  [['APL'], 16, 16, { drift: 0.5, volume: 1.3, dividendTick: 3 }],
  // the sugar mills: JDW pays a dividend
  [SUGAR, 16, 25, { drift: 0.4, volume: 1.1 }],
  [['JDWS'], 20, 20, { drift: 0.5, volume: 1.3, dividendTick: 3 }],
  [REFINERIES, 16, 25, { drift: 0.4, volume: 1.1 }],
  // a relief rally: nearly everything jumps for a day
  ['*', 17, 17, { gap: 1.2, drift: 0.6, volume: 1.6 }],
  [['MARI'], 16, 40, { drift: 1.1, volume: 1.3 }],

  // 26–40: long arcs: growers keep growing, two old names slide
  [['MEBL'], 26, 40, { drift: 0.4 }],
  [['UBL', ...BANK_FOLLOWERS], 26, 40, { drift: 0.2 }],
  [['HBL'], 24, 40, { drift: -0.9, volume: 0.8 }],
  [['SYS'], 26, 40, { drift: 0.5, volume: 1.3 }],
  [['TRG', 'AVN', ...TECH_FOLLOWERS], 26, 40, { drift: 0.1 }],
  [['OGDC'], 26, 40, { drift: -1.5, volume: 0.8 }],
  [['PPL', ...OIL_FOLLOWERS], 26, 40, { drift: 0.1 }],
  [['FCCL'], 26, 40, { drift: 1.1, volume: 1.4 }],
  [['LUCK', 'DGKC', ...CEMENT_FOLLOWERS], 26, 40, { drift: 0.2 }],
  [['HUBC'], 26, 40, { drift: 0.7, volume: 1.2 }],
  [['KEL'], 28, 40, { drift: -1.1, volume: 0.8 }],
  [POWER_FOLLOWERS, 26, 40, { drift: 0.1 }],
  [['FFC'], 26, 40, { drift: 0.2 }],
  [['EFERT'], 26, 40, { drift: 0.8, volume: 1.3 }],
  [['EFERT'], 36, 36, { drift: 0.8, volume: 1.5, dividendTick: 3 }],
  [FERTILIZER_FOLLOWERS, 26, 40, { drift: 0.1 }],
  // Fatima drops hard in one day, then keeps sliding
  [['FATIMA'], 26, 32, { drift: -0.3 }],
  [['FATIMA'], 33, 33, { drift: -5.5, volume: 4.5 }],
  [['FATIMA'], 34, 40, { drift: -1, volume: 0.8 }],
  // the car makers have their three days last; then Sazgar jumps, Indus pays a dividend and Honda Atlas Cars slides
  [AUTO_FOLLOWERS, 26, 40, { drift: 0.1 }],
  [['INDU'], 26, 40, { drift: 0.4, volume: 1.1 }],
  [['SAZEW'], 26, 40, { drift: 0.6, volume: 1.2 }],
  [['HCAR'], 26, 40, { drift: -0.9, volume: 0.8 }],
  [AUTOS, 28, 30, { gap: 1, drift: 0.5, volume: 1.7 }],
  [['INDU'], 34, 34, { drift: 0.4, volume: 1.4, dividendTick: 3 }],
  [['SAZEW'], 38, 38, { drift: 4.5, volume: 4.5 }],
  [['HCAR'], 39, 39, { drift: -5.5, volume: 4.5 }],
  // the mills: Nishat pays a dividend, Sapphire drops, and the rest open higher together for three days
  [TEXTILE_FOLLOWERS, 26, 40, { drift: 0.1 }],
  [['ILP'], 26, 40, { drift: 0.6, volume: 1.2 }],
  [['NML'], 26, 40, { drift: 0.3, volume: 1.1 }],
  [['SAPT'], 26, 40, { drift: -0.9, volume: 0.8 }],
  [['NML'], 28, 28, { drift: 0.4, volume: 1.4, dividendTick: 3 }],
  [['SAPT'], 32, 32, { drift: -5.5, volume: 4.5 }],
  [TEXTILES, 35, 37, { gap: 1, drift: 0.5, volume: 1.7 }],
  // food has its three days in the middle; FrieslandCampina Engro keeps sliding after them
  [FOOD_FOLLOWERS, 26, 40, { drift: 0.2 }],
  [['NATF'], 26, 40, { drift: 0.5, volume: 1.2 }],
  [['FCEPL'], 25, 40, { drift: -0.9, volume: 0.8 }],
  [['NESTLE'], 26, 26, { drift: 0.4, volume: 1.4, dividendTick: 3 }],
  [FOOD, 29, 31, { gap: 1, drift: 0.5, volume: 1.7 }],
  // Searle slides, then drops hard; Haleon pays a dividend the day after
  [PHARMA_FOLLOWERS, 26, 40, { drift: 0.2 }],
  [['ABOT'], 26, 40, { drift: 0.5, volume: 1.2 }],
  [['HALEON'], 26, 40, { drift: 0.3, volume: 1.1 }],
  [['SEARL'], 26, 40, { drift: -0.7, volume: 0.8 }],
  [['SEARL'], 34, 34, { drift: -5.5, volume: 4.5 }],
  [['HALEON'], 35, 35, { drift: 0.4, volume: 1.4, dividendTick: 3 }],
  // steel: International Steels jumps after the three days; Mughal slides, then drops hard
  [STEEL_FOLLOWERS, 26, 40, { drift: 0.2 }],
  [['ISL'], 26, 40, { drift: 0.5, volume: 1.2 }],
  [['MUGHAL'], 28, 40, { drift: -0.7, volume: 0.8 }],
  [STEEL, 25, 27, { gap: 1, drift: 0.5, volume: 1.7 }],
  [['ISL'], 29, 29, { drift: 4.5, volume: 4.5 }],
  [['MUGHAL'], 36, 36, { drift: -5.5, volume: 4.5 }],
  // fuel opens higher together for three days; Sui Southern slides, then drops hard
  [FUEL_FOLLOWERS, 26, 40, { drift: 0.2 }],
  [['PSO'], 26, 40, { drift: 0.5, volume: 1.2 }],
  [['SSGC'], 26, 40, { drift: -0.7, volume: 0.8 }],
  [FUEL, 31, 33, { gap: 1, drift: 0.5, volume: 1.7 }],
  [['SSGC'], 37, 37, { drift: -5.5, volume: 4.5 }],
  // sugar: Habib drops hard and keeps sliding; the rest open higher together for the last three days
  [SUGAR_FOLLOWERS, 26, 40, { drift: 0.2 }],
  [['TSML'], 26, 40, { drift: 0.5, volume: 1.2 }],
  [['HABSM'], 26, 40, { drift: -0.7, volume: 0.8 }],
  [['HABSM'], 30, 30, { drift: -5.5, volume: 4.5 }],
  [[...SUGAR_FOLLOWERS, 'TSML'], 38, 40, { gap: 1, drift: 0.5, volume: 1.7 }],
  // refineries: Cnergyico drops hard and keeps sliding, Pakistan Refinery pays a dividend, then all four open higher together for three days
  [REFINERY_FOLLOWERS, 26, 40, { drift: 0.2 }],
  [['ATRL'], 26, 40, { drift: 0.5, volume: 1.2 }],
  [['CNERGY'], 26, 40, { drift: -0.7, volume: 0.8 }],
  [['CNERGY'], 28, 28, { drift: -5.5, volume: 4.5 }],
  [['PRL'], 31, 31, { drift: 0.4, volume: 1.4, dividendTick: 3 }],
  [REFINERIES, 34, 36, { gap: 1, drift: 0.5, volume: 1.7 }],
];

function plan(ticker: string, day: number): DayPlan | undefined {
  let found: DayPlan | undefined;
  for (const [tickers, from, to, p] of SEGMENTS) {
    if (day >= from && day <= to && (tickers === '*' || tickers.includes(ticker))) found = p;
  }
  return found;
}

export const twoMonths: Scenario = {
  id: 'two-months',
  name: 'Two months on the Exchange',
  seed: 11,
  days: 40,
  // Demo clock: real sizes move over months, so this demo smooths over days and uses a narrow 5-year range.
  size: { smoothDays: 12, dwellDays: 3, rangeRatio: 1.3 },
  // Construction follows market cap and moves at each day's close; the demo bar adds a "site news" line computed from the data.
  notes: {
    1: 'A normal day. Every company ticks along.',
    2: 'A quiet day: thin trading everywhere, the Exchange plaza nearly empty.',
    3: 'Tech: SYS volume spikes. Searchlights and racing data pulses on its campus; the rest of the city carries on.',
    4: 'Oil marketing: PSO jumps on heavy trading, and hot-air balloons rise over its station. SYS keeps climbing.',
    5: 'Banks: they all open higher together, and the district rallies.',
    6: 'Oil: OGDC frenzy, yet its plot stays in plain daylight: busy is not up.',
    7: 'Power: K-Electric jumps on heavy trading, and arcs leap over its plant. The bank rally holds.',
    8: 'Sugar: TSML jumps on heavy trading, and candyfloss is spun over its mill. The banks rally for a fourth day.',
    9: 'Refineries: ATRL jumps on heavy trading, and stunt planes circle its column. Cement weakens: fewer trucks, slower conveyors.',
    10: 'Cement: DGKC is halted mid-day; only its plot freezes.',
    11: 'Fertilizer: FFC jumps on heavy trading, and a beanstalk shoots up its tower. Cement keeps sliding.',
    12: 'Tech: AVN swings wildly and ends flat: everything on its plot runs, but there is no direction.',
    13: 'Pharmaceuticals: every company has opened higher for three days, and the district rallies. In cement, FCCL has turned weak.',
    14: 'A market-wide selloff starts: shadows fall over every district and the sky clouds over.',
    15: 'The worst day: heavy selling everywhere, and rain over the city.',
    16: 'After the selloff: cement is struggling and OGDC is weak. APL announces a dividend.',
    17: 'A relief rally: almost everything opens higher, and the sky clears.',
    18: 'LUCK and INIL announce dividends, but cement still lags.',
    19: 'Pharmaceuticals: ABOT jumps on heavy trading, and giant capsules burst over its plant. Sizes move slowly: the selloff is still working through the sites.',
    20: 'Power: every company opens higher together, and the district rallies. JDWS announces a dividend.',
    21: 'Textiles: ILP jumps on heavy trading, and carpets fly over its mill.',
    22: 'Power rallies for a third day, and HUBC announces a dividend.',
    23: 'Food: NATF jumps on heavy trading, and popcorn bursts out of its pots. MARI has climbed steadily since the selloff.',
    24: 'Food: FCEPL drops hard on heavy selling, and its milk boils over. HBL has started to slide.',
    25: 'Fertilizer: every company has opened higher for three days, and the district rallies.',
    26: 'Food: NESTLE announces a dividend. In oil, OGDC begins a long slide.',
    27: "Steel: every company has opened higher for three days, and the district rallies. HBL and OGDC turn weak: HBL's office wing is TO LET, OGDC shuts in a pumpjack.",
    28: 'Refineries: CNERGY drops hard on heavy selling, and its column springs leaks. NML announces a dividend, and MARI is thriving after weeks of steady gains.',
    29: "Steel: ISL jumps on heavy trading, and flying girders build a tower over its mill. HBL and OGDC are struggling.",
    30: 'Autos: every company has opened higher for three days, and the district rallies. HABSM drops hard on heavy selling, and giant ants carry off its sugar.',
    31: "Food: every company has opened higher for three days, and the district rallies. PRL announces a dividend, and FCCL's health is back to steady.",
    32: 'Textiles: SAPT drops hard on heavy selling, and the cloth on its tower rips. HBL and OGDC sink to new lows.',
    33: 'Oil marketing: every company has opened higher for three days, and the district rallies. In fertilizer, FATIMA drops hard and gas leaks across its yard.',
    34: 'Pharmaceuticals: SEARL drops hard on heavy selling, and pills spill across its yard. In autos, INDU announces a dividend.',
    35: 'Power: HUBC keeps climbing while K-Electric slides, its newest generator shut down. HALEON announces a dividend.',
    36: 'Refineries: every company has opened higher for three days, and the district rallies. MUGHAL drops hard on heavy selling, and molten metal runs across its yard. EFERT announces a dividend.',
    37: 'Textiles: every company has opened higher for three days, and the district rallies. SSGC drops hard on heavy selling, and its pump hoses break loose.',
    38: 'Autos: SAZEW jumps on heavy trading, and its cars race round a loop of road in the sky.',
    39: 'Autos: HCAR drops hard on heavy selling, and the cars in its yard break down. FCCL and MARI keep climbing.',
    40: 'The end of two months: growers have grown, sliders have wound down. Sugar ends it with a three-day rally.',
  },
  plan,
};
