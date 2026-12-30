import { COMPANIES } from '../config/companies';
import { MARKET_CAP_RANGE, SECTOR_BY_ID } from '../config/sectors';
import { computeSize, type CompanySize } from '../engine/size';
import { generateCapHistory, type CapSeed } from './history';

/**
 * Simulation inputs for size. `cap` is each company's market cap (see
 * companies.ts). `cycle` is invented: it says how
 * far through its own 5-year range the company stands, spread from a company
 * near its high to one near its low so every part of the ladder gets used.
 */
const CYCLES: Record<string, number> = { MEBL: 0.85, HBL: 0.55, UBL: 0.9, OGDC: 0.7, PPL: 0.4, MARI: 0.8, LUCK: 0.65, DGKC: 0.3, FCCL: 0.5, SYS: 0.35, TRG: 0.2, AVN: 0.1,
  // the rest of the pool, spread so every part of the ladder gets used
  MCB: 0.75, BAFL: 0.6, BOP: 0.25, BAHL: 0.5, ABL: 0.45, AKBL: 0.35, FABL: 0.4,
  POL: 0.55,
  BWCL: 0.7, MLCF: 0.5, CHCC: 0.85, KOHC: 0.4, PIOC: 0.55, ACPL: 0.2,
  PTC: 0.65, AIRLINK: 0.9, NETSOL: 0.3, WTL: 0.2, TELE: 0.1,
  HUBC: 0.8, KEL: 0.6, KAPCO: 0.7, NPL: 0.45, NCPL: 0.55, PKGP: 0.9, EPQL: 0.3, LPL: 0.4, SPWL: 0.2, KOHE: 0.5,
  FFC: 0.75, FATIMA: 0.85, EFERT: 0.55, AHCL: 0.35, AGL: 0.6,
  ATLH: 0.8, INDU: 0.65, MTL: 0.4, SAZEW: 0.7, GHNI: 0.9, GAL: 0.75, HCAR: 0.45, AGTL: 0.3, HINO: 0.5, DFML: 0.2,
  ILP: 0.85, KTML: 0.7, NML: 0.5, SAPT: 0.6, SFL: 0.45, GATM: 0.4, FML: 0.3, ZAHID: 0.75, NCL: 0.35, SURC: 0.55,
  NESTLE: 0.6, UPFL: 0.4, ISIL: 0.8, FCEPL: 0.7, NATF: 0.45, RMPL: 0.5, FFL: 0.3, MUREB: 0.65, UNITY: 0.35, SHEZ: 0.25,
  GLAXO: 0.7, ABOT: 0.55, HALEON: 0.85, HINOON: 0.6, SEARL: 0.4, AGP: 0.75, FEROZ: 0.5, CPHL: 0.35, BFBIO: 0.65, MACTER: 0.45,
  ISL: 0.75, MUGHAL: 0.55, INIL: 0.65, ASL: 0.5, CSAP: 0.7, PECO: 0.6, ASTL: 0.35, BECO: 0.45, AGHA: 0.3, DSL: 0.4,
  PSO: 0.6, APL: 0.75, SNGP: 0.65, WAFI: 0.5, SSGC: 0.45, SPSL: 0.55, HASCOL: 0.3, HTL: 0.4, BPL: 0.8, OBOY: 0.35,
  TSML: 0.8, JDWS: 0.7, KPUS: 0.6, TICL: 0.5, AABS: 0.55, HABSM: 0.45, SML: 0.65, SHSML: 0.4, MRNS: 0.35, MIRKS: 0.5,
  ATRL: 0.75, CNERGY: 0.6, PRL: 0.5, NRL: 0.4,
};

/**
 * Which random history each company gets: any number no other company has. They
 * are written out, not counted from the list, so adding or removing a company
 * never changes how big another one is. The gaps are companies since taken out.
 */
const DRAWS: Record<string, number> = {
  MEBL: 0, HBL: 1, UBL: 2, MCB: 3, BAFL: 4, BOP: 5, BAHL: 6, ABL: 7, AKBL: 8, FABL: 9,
  OGDC: 10, PPL: 11, MARI: 12, POL: 13,
  LUCK: 19, DGKC: 20, FCCL: 21, BWCL: 22, MLCF: 23, CHCC: 24, KOHC: 25, PIOC: 26, ACPL: 27,
  SYS: 28, TRG: 29, AVN: 30, PTC: 31, AIRLINK: 32, NETSOL: 33, WTL: 34, TELE: 35,
  HUBC: 36, KEL: 37, KAPCO: 38, NPL: 39, NCPL: 40, PKGP: 41, EPQL: 42, LPL: 43, SPWL: 44, KOHE: 45,
  FFC: 46, FATIMA: 47, EFERT: 48, AHCL: 49, AGL: 50,
  ATLH: 51, INDU: 52, MTL: 53, SAZEW: 54, GHNI: 55, GAL: 56, HCAR: 57, AGTL: 58, HINO: 59, DFML: 60,
  ILP: 61, KTML: 62, NML: 63, SAPT: 64, SFL: 65, GATM: 66, FML: 67, ZAHID: 68, NCL: 69, SURC: 70,
  NESTLE: 71, UPFL: 72, ISIL: 73, FCEPL: 74, NATF: 75, RMPL: 76, FFL: 77, MUREB: 78, UNITY: 79, SHEZ: 80,
  GLAXO: 81, ABOT: 82, HALEON: 83, HINOON: 84, SEARL: 85, AGP: 86, FEROZ: 87, CPHL: 88, BFBIO: 89, MACTER: 90,
  ISL: 91, MUGHAL: 92, INIL: 93, ASL: 94, CSAP: 95, PECO: 96, ASTL: 97, BECO: 98, AGHA: 99, DSL: 100,
  PSO: 101, APL: 102, SNGP: 103, WAFI: 104, SSGC: 105, SPSL: 106, HASCOL: 107, HTL: 108, BPL: 109, OBOY: 110,
  TSML: 111, JDWS: 112, KPUS: 113, TICL: 114, AABS: 115, HABSM: 116, SML: 117, SHSML: 118, MRNS: 119, MIRKS: 120,
  ATRL: 121, CNERGY: 122, PRL: 123, NRL: 124,
};

/** The seed for a company's cap history. */
export function historySeed(ticker: string): number {
  if (DRAWS[ticker] === undefined) throw new Error(`${ticker} needs its own number in DRAWS (capSeeds.ts)`);
  return 1000 + DRAWS[ticker] * 31;
}

export const CAP_SEEDS: Record<string, CapSeed> = Object.fromEntries(COMPANIES.map((c) => [c.ticker, { cap: c.marketCap, cycle: CYCLES[c.ticker] }]));

/** Each company's size, from its generated cap history. */
export function simulatedSizes(): Record<string, CompanySize> {
  return Object.fromEntries(
    COMPANIES.map((c) => {
      const caps = generateCapHistory(CAP_SEEDS[c.ticker], historySeed(c.ticker));
      return [c.ticker, computeSize(caps, SECTOR_BY_ID[c.sectorId].capRange, MARKET_CAP_RANGE)];
    }),
  );
}
