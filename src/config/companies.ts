import { logPosition } from '../engine/size';
import { SECTOR_BY_ID, type SectorId } from './sectors';

export type Archetype = 'bank' | 'oil' | 'cement' | 'tech' | 'power' | 'fertilizer' | 'auto' | 'textile' | 'food' | 'pharma' | 'steel' | 'fuel' | 'sugar' | 'refinery';

/** What an automobile plant builds: it shows on its line, in its yard and on its transporters. */
export type Makes = 'cars' | 'bikes' | 'tractors' | 'trucks';

/** What a food plant fills: it shows in its pots, on its belts, on its pallets and in its field. */
export type Packs = 'milk' | 'snacks' | 'jars' | 'drinks' | 'oil';

/** What a pharmaceutical plant makes: it shows on its belts, on its pallets and in its pharmacy. */
export type Doses = 'pills' | 'capsules' | 'syrup' | 'vials';

/** What a steel mill makes: it shows at the end of its rolling line, in its yard and on its trucks. */
export type Steel = 'coils' | 'bars' | 'pipes' | 'beams';

/** What a tech company does: it shows on its roof sign, and whether it has a phone shop or a second studio of coders. */
export type Tech = 'software' | 'telecom' | 'phones';

/** What a fuel company sells: it shows in its main tank, in its yard and on its trucks. `gas` is a pipeline network, `cylinders` bottled gas, `oils` engine oil. */
export type Fuel = 'petrol' | 'gas' | 'cylinders' | 'oils';

/** What a sugar mill makes besides sugar: it shows in a corner of its yard. Every mill has molasses left over; it stands for those that only sell that. */
export type Sugar = 'molasses' | 'ethanol' | 'power' | 'paper';

/** What a refinery is known for: it shows in the front corner of its yard. `crude` is the floating buoy where ships unload, `oils` engine oil. */
export type Refinery = 'bitumen' | 'crude' | 'jet' | 'oils';

export interface CompanyDefinition {
  ticker: string;
  name: string;
  sectorId: SectorId;
  /** Market cap in Rs billions (dps.psx.com.pk, Oct–Dec 2026). Simulation seed; live data replaces it. */
  marketCap: number;
  /** Relative size within its sector, 0–1, from market cap on a log scale. Drives tower height, band count and prop count, never price. */
  scale: number;
  accent: string;
  archetype: Archetype;
  /** Shares in issue, for market cap (price × shares). From dps.psx.com.pk, Oct–Dec 2026. */
  sharesOutstanding: number;
  /** Automobile companies only: what comes off the line. */
  makes?: Makes;
  /** Food companies only: what it packs. */
  packs?: Packs;
  /** Pharmaceutical companies only: what it makes. */
  doses?: Doses;
  /** Steel companies only: what it makes. */
  steel?: Steel;
  /** Fuel companies only: what it sells. */
  fuel?: Fuel;
  /** Sugar companies only: what it makes besides sugar. */
  sugar?: Sugar;
  /** Refineries only: what it is known for. */
  refinery?: Refinery;
  /** Tech companies only: what it does. */
  tech?: Tech;
}

type RawCompany = Omit<CompanyDefinition, 'scale' | 'accent' | 'archetype'> & { accent?: string };

/** A steady, distinct accent for a company with no hand-picked one: a hue from its ticker. */
export function accentFor(ticker: string): string {
  let h = 2166136261;
  for (const ch of ticker) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const hue = ((h >>> 0) % 360) | 0;
  // with commas: three.js reads no other form, and paints white what it can't read
  return `hsl(${hue}, 62%, 46%)`;
}

const ARCHETYPE_OF: Record<SectorId, Archetype> = { banks: 'bank', oil: 'oil', cement: 'cement', tech: 'tech', power: 'power', fertilizer: 'fertilizer', autos: 'auto', textiles: 'textile', food: 'food', pharma: 'pharma', steel: 'steel', fuel: 'fuel', sugar: 'sugar', refinery: 'refinery' };

/**
 * Every company the city can show: the candidates for each district's lots.
 * A sector here is one PSX sector: a short one stays short, it is not filled up
 * from its neighbours. Who stands in a district is the roster's business (roster.ts).
 */
const RAW_COMPANIES: RawCompany[] = [
  // banks
  { ticker: 'MEBL', name: 'Meezan Bank', sectorId: 'banks', marketCap: 955, accent: '#2f8f5b', sharesOutstanding: 1807096448 },
  { ticker: 'HBL', name: 'Habib Bank', sectorId: 'banks', marketCap: 428, accent: '#1f8a7a', sharesOutstanding: 1466852508 },
  { ticker: 'UBL', name: 'United Bank', sectorId: 'banks', marketCap: 1026, accent: '#2c5fb8', sharesOutstanding: 2504247750 },
  { ticker: 'MCB', name: 'MCB Bank', sectorId: 'banks', marketCap: 479.1, accent: '#7d4fa8', sharesOutstanding: 1185060006 },
  { ticker: 'BAFL', name: 'Bank Alfalah', sectorId: 'banks', marketCap: 188.3, accent: '#c8403a', sharesOutstanding: 3154330238 },
  { ticker: 'BOP', name: 'Bank of Punjab', sectorId: 'banks', marketCap: 102.3, accent: '#e07a2c', sharesOutstanding: 3271569319 },
  { ticker: 'BAHL', name: 'Bank AL Habib', sectorId: 'banks', marketCap: 188.8, accent: '#6f8f2f', sharesOutstanding: 1111425419 },
  { ticker: 'ABL', name: 'Allied Bank', sectorId: 'banks', marketCap: 196.5, accent: '#2a4678', sharesOutstanding: 1145073830 },
  { ticker: 'AKBL', name: 'Askari Bank', sectorId: 'banks', marketCap: 167.8, accent: '#3a93c8', sharesOutstanding: 1449299207 },
  { ticker: 'FABL', name: 'Faysal Bank', sectorId: 'banks', marketCap: 142.7, accent: '#b5457f', sharesOutstanding: 1517696526 },

  // oil and gas: exploration, marketing and refining
  { ticker: 'OGDC', name: 'Oil and Gas Development Co.', sectorId: 'oil', marketCap: 1319, accent: '#e0682b', sharesOutstanding: 4300928400 },
  { ticker: 'PPL', name: 'Pakistan Petroleum', sectorId: 'oil', marketCap: 582, accent: '#d23f3f', sharesOutstanding: 2720967548 },
  { ticker: 'MARI', name: 'Mari Energies', sectorId: 'oil', marketCap: 758, accent: '#e6a92e', sharesOutstanding: 1200622500 },
  { ticker: 'POL', name: 'Pakistan Oilfields', sectorId: 'oil', marketCap: 187.1, sharesOutstanding: 283855104 },

  // cement
  { ticker: 'LUCK', name: 'Lucky Cement', sectorId: 'cement', marketCap: 573, accent: '#d94b3d', sharesOutstanding: 1465000000 },
  { ticker: 'DGKC', name: 'D.G. Khan Cement', sectorId: 'cement', marketCap: 78, accent: '#3d7fd9', sharesOutstanding: 438119097 },
  { ticker: 'FCCL', name: 'Fauji Cement', sectorId: 'cement', marketCap: 128, accent: '#4f9a3f', sharesOutstanding: 2452847220 },
  { ticker: 'BWCL', name: 'Bestway Cement', sectorId: 'cement', marketCap: 275, sharesOutstanding: 596252783 },
  { ticker: 'MLCF', name: 'Maple Leaf Cement', sectorId: 'cement', marketCap: 110.8, sharesOutstanding: 1047562608 },
  { ticker: 'CHCC', name: 'Cherat Cement', sectorId: 'cement', marketCap: 57.1, sharesOutstanding: 194295038 },
  { ticker: 'KOHC', name: 'Kohat Cement', sectorId: 'cement', marketCap: 87.4, sharesOutstanding: 919306485 },
  { ticker: 'PIOC', name: 'Pioneer Cement', sectorId: 'cement', marketCap: 63, sharesOutstanding: 227148793 },
  { ticker: 'ACPL', name: 'Attock Cement', sectorId: 'cement', marketCap: 36.8, sharesOutstanding: 137426961 },

  // technology and communication
  { ticker: 'SYS', name: 'Systems Limited', sectorId: 'tech', marketCap: 167, accent: '#6a4fd8', sharesOutstanding: 1530982855 },
  { ticker: 'TRG', name: 'TRG Pakistan', sectorId: 'tech', marketCap: 28, accent: '#e0508f', sharesOutstanding: 545390665 },
  { ticker: 'AVN', name: 'Avanceon', sectorId: 'tech', marketCap: 10.4, accent: '#24a7c9', sharesOutstanding: 429667346 },
  { ticker: 'PTC', name: 'Pakistan Telecom (PTCL)', sectorId: 'tech', marketCap: 168.5, tech: 'telecom', sharesOutstanding: 3774000000 },
  { ticker: 'AIRLINK', name: 'Air Link Communication', sectorId: 'tech', marketCap: 43.5, tech: 'phones', sharesOutstanding: 395269231 },
  { ticker: 'NETSOL', name: 'NetSol Technologies', sectorId: 'tech', marketCap: 10.4, sharesOutstanding: 89836923 },
  { ticker: 'WTL', name: 'Worldcall Telecom', sectorId: 'tech', marketCap: 6.7, tech: 'telecom', sharesOutstanding: 4982289186 },
  { ticker: 'TELE', name: 'Telecard', sectorId: 'tech', marketCap: 2.5, tech: 'telecom', sharesOutstanding: 338625000 },

  // power generation and distribution (price × shares, dps.psx.com.pk, 28 Dec 2026)
  { ticker: 'HUBC', name: 'Hub Power Company', sectorId: 'power', marketCap: 271.2, accent: '#e2552f', sharesOutstanding: 1297154400 },
  { ticker: 'KEL', name: 'K-Electric', sectorId: 'power', marketCap: 148, accent: '#2468b8', sharesOutstanding: 27615194245 },
  { ticker: 'KAPCO', name: 'Kot Addu Power', sectorId: 'power', marketCap: 22.8, accent: '#2f9e6a', sharesOutstanding: 880253228 },
  { ticker: 'NPL', name: 'Nishat Power', sectorId: 'power', marketCap: 15.8, accent: '#8a4fc4', sharesOutstanding: 354088500 },
  { ticker: 'NCPL', name: 'Nishat Chunian Power', sectorId: 'power', marketCap: 14.5, accent: '#d4a017', sharesOutstanding: 367346939 },
  { ticker: 'PKGP', name: 'Pakgen Power', sectorId: 'power', marketCap: 11.1, accent: '#c93f73', sharesOutstanding: 372081591 },
  { ticker: 'EPQL', name: 'Engro Powergen Qadirpur', sectorId: 'power', marketCap: 7.9, accent: '#e09a24', sharesOutstanding: 323800000 },
  { ticker: 'LPL', name: 'Lalpir Power', sectorId: 'power', marketCap: 4.9, accent: '#3f8f9e', sharesOutstanding: 279838732 },
  { ticker: 'SPWL', name: 'Saif Power', sectorId: 'power', marketCap: 2.9, accent: '#5a6fd0', sharesOutstanding: 386471779 },
  { ticker: 'KOHE', name: 'Kohinoor Energy', sectorId: 'power', marketCap: 2.5, accent: '#8f6b3e', sharesOutstanding: 169458614 },

  // fertilizer, all five listed on PSX (dps.psx.com.pk, 28 Dec 2026)
  { ticker: 'FFC', name: 'Fauji Fertilizer', sectorId: 'fertilizer', marketCap: 827.5, accent: '#2f8a3e', sharesOutstanding: 1439023262 },
  { ticker: 'FATIMA', name: 'Fatima Fertilizer', sectorId: 'fertilizer', marketCap: 308, accent: '#d9482f', sharesOutstanding: 2100000000 },
  { ticker: 'EFERT', name: 'Engro Fertilizers', sectorId: 'fertilizer', marketCap: 297.5, accent: '#2f74c9', sharesOutstanding: 1335299375 },
  { ticker: 'AHCL', name: 'Arif Habib Corporation', sectorId: 'fertilizer', marketCap: 54.8, accent: '#8a52b8', sharesOutstanding: 4216967470 },
  { ticker: 'AGL', name: 'Agritech', sectorId: 'fertilizer', marketCap: 26.7, accent: '#e0982a', sharesOutstanding: 599084224 },

  // automobile assemblers, all ten that trade on PSX (price × shares, dps.psx.com.pk, 28 Dec 2026)
  { ticker: 'INDU', name: 'Indus Motor (Toyota)', sectorId: 'autos', marketCap: 141.2, accent: '#d6372e', sharesOutstanding: 78600000, makes: 'cars' },
  { ticker: 'ATLH', name: 'Atlas Honda', sectorId: 'autos', marketCap: 200.2, accent: '#c22f4e', sharesOutstanding: 124087935, makes: 'bikes' },
  { ticker: 'MTL', name: 'Millat Tractors', sectorId: 'autos', marketCap: 116.5, accent: '#e2622a', sharesOutstanding: 399031894, makes: 'tractors' },
  { ticker: 'SAZEW', name: 'Sazgar Engineering (Haval)', sectorId: 'autos', marketCap: 74.9, accent: '#2f6fc4', sharesOutstanding: 60445961, makes: 'cars' },
  { ticker: 'GHNI', name: 'Ghandhara Industries (Isuzu)', sectorId: 'autos', marketCap: 46.2, accent: '#7a55c0', sharesOutstanding: 42608844, makes: 'trucks' },
  { ticker: 'GAL', name: 'Ghandhara Automobiles', sectorId: 'autos', marketCap: 27.7, accent: '#2c9a8f', sharesOutstanding: 57002500, makes: 'cars' },
  { ticker: 'HCAR', name: 'Honda Atlas Cars', sectorId: 'autos', marketCap: 26.8, accent: '#2a8fc9', sharesOutstanding: 142800000, makes: 'cars' },
  { ticker: 'AGTL', name: 'Al-Ghazi Tractors', sectorId: 'autos', marketCap: 24, accent: '#3f7fd0', sharesOutstanding: 57964201, makes: 'tractors' },
  { ticker: 'HINO', name: 'Hinopak Motors', sectorId: 'autos', marketCap: 7.4, accent: '#3f9a55', sharesOutstanding: 24801120, makes: 'trucks' },
  { ticker: 'DFML', name: 'Dewan Farooque Motors', sectorId: 'autos', marketCap: 4.4, accent: '#d99a2b', sharesOutstanding: 299991686, makes: 'trucks' },

  // textile composite, the ten largest of the forty or so on PSX (price × shares, dps.psx.com.pk, 28 Dec 2026)
  { ticker: 'ILP', name: 'Interloop', sectorId: 'textiles', marketCap: 135.8, accent: '#1f8fa8', sharesOutstanding: 1401709468 },
  { ticker: 'KTML', name: 'Kohinoor Textile Mills', sectorId: 'textiles', marketCap: 56, accent: '#d4562f', sharesOutstanding: 1346497280 },
  { ticker: 'NML', name: 'Nishat Mills', sectorId: 'textiles', marketCap: 42.1, accent: '#7a4bbd', sharesOutstanding: 351599848 },
  { ticker: 'SAPT', name: 'Sapphire Textile Mills', sectorId: 'textiles', marketCap: 34.2, accent: '#2f62c9', sharesOutstanding: 21689791 },
  { ticker: 'SFL', name: 'Sapphire Fibres', sectorId: 'textiles', marketCap: 23.6, accent: '#3f8f6a', sharesOutstanding: 24871228 },
  { ticker: 'GATM', name: 'Gul Ahmed Textile Mills', sectorId: 'textiles', marketCap: 15.7, accent: '#c93268', sharesOutstanding: 740059458 },
  { ticker: 'FML', name: 'Feroze1888 Mills', sectorId: 'textiles', marketCap: 15, accent: '#4a86c8', sharesOutstanding: 399409026 },
  { ticker: 'ZAHID', name: 'Zahidjee Textile Mills', sectorId: 'textiles', marketCap: 11.7, accent: '#b98a1f', sharesOutstanding: 191421102 },
  { ticker: 'NCL', name: 'Nishat Chunian', sectorId: 'textiles', marketCap: 10.6, accent: '#e0982a', sharesOutstanding: 240119029 },
  { ticker: 'SURC', name: 'Suraj Cotton Mills', sectorId: 'textiles', marketCap: 6.3, accent: '#5f9a3a', sharesOutstanding: 48809516 },

  // food and personal care: ten of its food companies (price × shares, dps.psx.com.pk, 29 Dec 2026)
  { ticker: 'NESTLE', name: 'Nestlé Pakistan', sectorId: 'food', marketCap: 324.5, accent: '#3b74c9', sharesOutstanding: 45349584, packs: 'milk' },
  { ticker: 'UPFL', name: 'Unilever Pakistan Foods', sectorId: 'food', marketCap: 166.2, accent: '#2f8f7a', sharesOutstanding: 6369932, packs: 'jars' },
  { ticker: 'ISIL', name: 'Ismail Industries', sectorId: 'food', marketCap: 114.7, accent: '#8a4bb5', sharesOutstanding: 66356940, packs: 'snacks' },
  { ticker: 'FCEPL', name: 'FrieslandCampina Engro Pakistan', sectorId: 'food', marketCap: 108.9, accent: '#2f9a5a', sharesOutstanding: 766596075, packs: 'milk' },
  { ticker: 'NATF', name: 'National Foods', sectorId: 'food', marketCap: 78.2, accent: '#d63a2c', sharesOutstanding: 1165576250, packs: 'jars' },
  { ticker: 'RMPL', name: 'Rafhan Maize Products', sectorId: 'food', marketCap: 77.5, accent: '#6f9a2a', sharesOutstanding: 9236400, packs: 'oil' },
  { ticker: 'FFL', name: 'Fauji Foods', sectorId: 'food', marketCap: 34.6, accent: '#2aa0b8', sharesOutstanding: 2519963139, packs: 'milk' },
  { ticker: 'MUREB', name: 'Murree Brewery', sectorId: 'food', marketCap: 24.9, accent: '#a8642a', sharesOutstanding: 27663631, packs: 'drinks' },
  { ticker: 'UNITY', name: 'Unity Foods', sectorId: 'food', marketCap: 10, accent: '#e58a1f', sharesOutstanding: 1194050000, packs: 'oil' },
  { ticker: 'SHEZ', name: 'Shezan International', sectorId: 'food', marketCap: 2.8, accent: '#e0584a', sharesOutstanding: 9663060, packs: 'drinks' },

  // pharmaceuticals, the ten largest of its fifteen or so (price × shares, dps.psx.com.pk, 29 Dec 2026)
  { ticker: 'GLAXO', name: 'GlaxoSmithKline Pakistan', sectorId: 'pharma', marketCap: 105.4, accent: '#ef7d1a', sharesOutstanding: 318467278, doses: 'capsules' },
  { ticker: 'ABOT', name: 'Abbott Laboratories Pakistan', sectorId: 'pharma', marketCap: 102.1, accent: '#2b7fd0', sharesOutstanding: 97900302, doses: 'syrup' },
  { ticker: 'HALEON', name: 'Haleon Pakistan', sectorId: 'pharma', marketCap: 78.4, accent: '#3aa63f', sharesOutstanding: 117054508, doses: 'pills' },
  { ticker: 'HINOON', name: 'Highnoon Laboratories', sectorId: 'pharma', marketCap: 51.4, accent: '#b8324f', sharesOutstanding: 52983368, doses: 'pills' },
  { ticker: 'SEARL', name: 'The Searle Company', sectorId: 'pharma', marketCap: 42.5, accent: '#d8372f', sharesOutstanding: 588218590, doses: 'syrup' },
  { ticker: 'AGP', name: 'AGP Limited', sectorId: 'pharma', marketCap: 41.2, accent: '#2a56a8', sharesOutstanding: 280000000, doses: 'capsules' },
  { ticker: 'FEROZ', name: 'Ferozsons Laboratories', sectorId: 'pharma', marketCap: 15, accent: '#7a4fc0', sharesOutstanding: 43469051, doses: 'capsules' },
  { ticker: 'CPHL', name: 'Citi Pharma', sectorId: 'pharma', marketCap: 13.8, accent: '#1f9aa8', sharesOutstanding: 228461200, doses: 'pills' },
  { ticker: 'BFBIO', name: 'BF Biosciences', sectorId: 'pharma', marketCap: 11.1, accent: '#dca017', sharesOutstanding: 88333334, doses: 'vials' },
  { ticker: 'MACTER', name: 'Macter International', sectorId: 'pharma', marketCap: 9.8, accent: '#16877a', sharesOutstanding: 229055090, doses: 'vials' },

  // steel: the ten largest makers of steel things under PSX's Engineering (price × shares, dps.psx.com.pk, 29 Dec 2026)
  { ticker: 'ISL', name: 'International Steels', sectorId: 'steel', marketCap: 35.3, accent: '#2468b8', sharesOutstanding: 435000000, steel: 'coils' },
  { ticker: 'MUGHAL', name: 'Mughal Iron & Steel', sectorId: 'steel', marketCap: 19.6, accent: '#d23b2f', sharesOutstanding: 335633933, steel: 'bars' },
  { ticker: 'INIL', name: 'International Industries', sectorId: 'steel', marketCap: 18.3, accent: '#1d9a8f', sharesOutstanding: 131881860, steel: 'pipes' },
  { ticker: 'ASL', name: 'Aisha Steel Mills', sectorId: 'steel', marketCap: 13.2, accent: '#7a4fb8', sharesOutstanding: 930784821, steel: 'coils' },
  { ticker: 'CSAP', name: 'Crescent Steel & Allied Products', sectorId: 'steel', marketCap: 6.1, accent: '#3f8f4a', sharesOutstanding: 77632491, steel: 'pipes' },
  { ticker: 'PECO', name: 'Pakistan Engineering Company', sectorId: 'steel', marketCap: 5.8, accent: '#e0a21c', sharesOutstanding: 5690200, steel: 'beams' },
  { ticker: 'ASTL', name: 'Amreli Steels', sectorId: 'steel', marketCap: 5.6, accent: '#3d9c46', sharesOutstanding: 337011427, steel: 'bars' },
  { ticker: 'BECO', name: 'Beco Steel', sectorId: 'steel', marketCap: 4.9, accent: '#c2557f', sharesOutstanding: 1249625100, steel: 'bars' },
  { ticker: 'AGHA', name: 'Agha Steel Industries', sectorId: 'steel', marketCap: 4.2, accent: '#2f86c9', sharesOutstanding: 721381051, steel: 'bars' },
  { ticker: 'DSL', name: 'Dost Steels', sectorId: 'steel', marketCap: 2, accent: '#8a6a3a', sharesOutstanding: 444695577, steel: 'bars' },

  // fuel: every company under PSX's Oil & Gas Marketing Companies (price × shares, dps.psx.com.pk, 29 Dec 2026); Shell Pakistan is there as WAFI, its new name
  { ticker: 'PSO', name: 'Pakistan State Oil', sectorId: 'fuel', marketCap: 160.8, accent: '#1f8a4c', sharesOutstanding: 469473300, fuel: 'petrol' },
  { ticker: 'APL', name: 'Attock Petroleum', sectorId: 'fuel', marketCap: 70.7, accent: '#d2382e', sharesOutstanding: 124416000, fuel: 'petrol' },
  { ticker: 'SNGP', name: 'Sui Northern Gas Pipelines', sectorId: 'fuel', marketCap: 50.7, accent: '#2d6fb7', sharesOutstanding: 634216665, fuel: 'gas' },
  { ticker: 'WAFI', name: 'Wafi Energy Pakistan', sectorId: 'fuel', marketCap: 33.8, accent: '#e8b01c', sharesOutstanding: 214024662, fuel: 'petrol' },
  { ticker: 'SSGC', name: 'Sui Southern Gas Company', sectorId: 'fuel', marketCap: 19.8, accent: '#e5672f', sharesOutstanding: 880916309, fuel: 'gas' },
  { ticker: 'SPSL', name: 'Sitara Petroleum Service', sectorId: 'fuel', marketCap: 19.1, accent: '#16877a', sharesOutstanding: 1679914000, fuel: 'petrol' },
  { ticker: 'HASCOL', name: 'Hascol Petroleum', sectorId: 'fuel', marketCap: 13.6, accent: '#5a4fcf', sharesOutstanding: 999120680, fuel: 'petrol' },
  { ticker: 'HTL', name: 'Hi-Tech Lubricants', sectorId: 'fuel', marketCap: 4.8, accent: '#7a3fa0', sharesOutstanding: 139204800, fuel: 'oils' },
  { ticker: 'BPL', name: 'Burshane LPG', sectorId: 'fuel', marketCap: 3, accent: '#d94f70', sharesOutstanding: 26986680, fuel: 'cylinders' },
  { ticker: 'OBOY', name: 'Oilboy Energy', sectorId: 'fuel', marketCap: 0.6, accent: '#8a5a2b', sharesOutstanding: 50000000, fuel: 'petrol' },

  // sugar: the nine largest under PSX's Sugar & Allied Industries, and Mirpurkhas for its paper (price × shares, dps.psx.com.pk, 30 Dec 2026)
  { ticker: 'TSML', name: 'Tandlianwala Sugar Mills', sectorId: 'sugar', marketCap: 57.9, accent: '#d9483b', sharesOutstanding: 117706300, sugar: 'ethanol' },
  { ticker: 'JDWS', name: 'JDW Sugar Mills', sectorId: 'sugar', marketCap: 52.8, accent: '#2f7fc4', sharesOutstanding: 57776661, sugar: 'power' },
  { ticker: 'KPUS', name: 'Khairpur Sugar Mills', sectorId: 'sugar', marketCap: 15.5, accent: '#7a55c0', sharesOutstanding: 16017500, sugar: 'molasses' },
  { ticker: 'TICL', name: 'Thal Industries', sectorId: 'sugar', marketCap: 13.4, accent: '#b8662a', sharesOutstanding: 15023200, sugar: 'molasses' },
  { ticker: 'AABS', name: 'Al-Abbas Sugar Mills', sectorId: 'sugar', marketCap: 12.9, accent: '#169a8c', sharesOutstanding: 17362300, sugar: 'ethanol' },
  { ticker: 'HABSM', name: 'Habib Sugar Mills', sectorId: 'sugar', marketCap: 11.4, accent: '#e0982a', sharesOutstanding: 135000000, sugar: 'ethanol' },
  { ticker: 'SML', name: 'Shakarganj', sectorId: 'sugar', marketCap: 10.5, accent: '#c2487f', sharesOutstanding: 125000000, sugar: 'ethanol' },
  { ticker: 'SHSML', name: 'Shahmurad Sugar Mills', sectorId: 'sugar', marketCap: 7, accent: '#4a68c8', sharesOutstanding: 21118663, sugar: 'ethanol' },
  { ticker: 'MRNS', name: 'Mehran Sugar Mills', sectorId: 'sugar', marketCap: 4.3, accent: '#8f9a2a', sharesOutstanding: 74927989, sugar: 'molasses' },
  { ticker: 'MIRKS', name: 'Mirpurkhas Sugar Mills', sectorId: 'sugar', marketCap: 1.8, accent: '#3f9a58', sharesOutstanding: 66557888, sugar: 'paper' },

  // refineries: all four under PSX's Refinery sector (price × shares, dps.psx.com.pk, 30 Dec 2026)
  { ticker: 'ATRL', name: 'Attock Refinery', sectorId: 'refinery', marketCap: 88.3, accent: '#d0452f', sharesOutstanding: 106616250, refinery: 'bitumen' },
  { ticker: 'CNERGY', name: 'Cnergyico PK', sectorId: 'refinery', marketCap: 55.2, accent: '#1f8fb5', sharesOutstanding: 5493447571, refinery: 'crude' },
  { ticker: 'PRL', name: 'Pakistan Refinery', sectorId: 'refinery', marketCap: 45.4, accent: '#2f9a55', sharesOutstanding: 630000000, refinery: 'jet' },
  { ticker: 'NRL', name: 'National Refinery', sectorId: 'refinery', marketCap: 31.1, accent: '#7a4fb0', sharesOutstanding: 79966560, refinery: 'oils' },
];

/** Scale is each company's place in its sector's cap range, so UBL (Rs 1,026B) reads bigger than MEBL (Rs 955B), and TRG far smaller than a placeholder would have said. */
export const COMPANIES: CompanyDefinition[] = RAW_COMPANIES.map((c) => {
  const { low, high } = SECTOR_BY_ID[c.sectorId].capRange;
  return { ...c, accent: c.accent ?? accentFor(c.ticker), archetype: ARCHETYPE_OF[c.sectorId], scale: Math.round(logPosition(c.marketCap, low, high) * 100) / 100 };
});

export const COMPANY_BY_TICKER = Object.fromEntries(COMPANIES.map((c) => [c.ticker, c])) as Record<string, CompanyDefinition>;

export interface SiteTier {
  /**
   * How deep the site reaches into its lot, in tiles, from the lot's back edge
   * toward the camera. The site always spans the lot's full width.
   */
  depth: number;
  /** Expansion slots this tier adds, built in order before the site can grow again. */
  slots: number;
}

/**
 * Site tiers (SPEC §8). Every archetype uses the same plan: the back 6 rows of
 * the lot (7 for fertilizer), then 10, then the whole 14×14 lot, with 1, 2 and 3 expansion slots
 * (see buildings/shared.tsx). Sites grow toward the camera, so new buildings
 * always appear in front of the old ones.
 */
const STANDARD_TIERS: SiteTier[] = [
  { depth: 6, slots: 1 },
  { depth: 10, slots: 2 },
  { depth: 14, slots: 3 },
];

export const SITE_TIERS: Record<Archetype, SiteTier[]> = {
  cement: STANDARD_TIERS,
  bank: STANDARD_TIERS,
  oil: STANDARD_TIERS,
  tech: STANDARD_TIERS,
  power: STANDARD_TIERS,
  // one row deeper from the start: the belt from the tower needs open ground in front of it
  fertilizer: [{ depth: 7, slots: 1 }, ...STANDARD_TIERS.slice(1)],
  auto: STANDARD_TIERS,
  textile: STANDARD_TIERS,
  food: STANDARD_TIERS,
  pharma: STANDARD_TIERS,
  steel: STANDARD_TIERS,
  fuel: STANDARD_TIERS,
  sugar: STANDARD_TIERS,
  refinery: STANDARD_TIERS,
};

export const siteTier = (c: CompanyDefinition, tier: number) => SITE_TIERS[c.archetype][Math.min(tier, SITE_TIERS[c.archetype].length) - 1];

export const ENGINE_COMPANIES = COMPANIES.map((c) => ({
  ticker: c.ticker,
  sectorId: c.sectorId,
  scale: c.scale,
  sharesOutstanding: c.sharesOutstanding,
  sectorCapRange: SECTOR_BY_ID[c.sectorId].capRange,
}));
