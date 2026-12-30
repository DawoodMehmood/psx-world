import { SITE_TIERS, type Archetype } from '../../config/companies';
import type { SlotState } from '../../engine/types';
import { around, clearLanes, CRANE_FOOT, craneSpot, pileRect, pileSpot, type Lane, type WorkSpot } from '../walkways';
import * as auto from './AutoPlant';
import * as bank from './BankComplex';
import * as cement from './CementPlant';
import * as fertilizer from './FertilizerPlant';
import * as food from './FoodPlant';
import * as fuel from './FuelDepot';
import * as oil from './OilField';
import * as pharma from './PharmaPlant';
import * as power from './PowerPlant';
import * as refinery from './RefineryPlant';
import * as steel from './SteelMill';
import * as sugar from './SugarMill';
import * as tech from './TechCampus';
import * as textile from './TextileMill';
import type { SlotDesign } from './shared';
import { autoFootprints, bankFootprints, fertilizerFootprints, foodFootprints, fuelFootprints, oilFootprints, pharmaFootprints, powerFootprints, refineryFootprints, steelFootprints, sugarFootprints, techFootprints, textileFootprints, type Rect } from './siteFootprints';
import { BUILD_W, cementFootprints } from './sitePlan';

/** Every archetype's plan: what can stand on it (all tiers), its building slots and the paths people walk. */
export const PLANS: Record<Archetype, { parts: () => Rect[]; SLOTS: SlotDesign[]; LANES: Lane[][] }> = {
  auto: { parts: autoFootprints, SLOTS: auto.SLOTS, LANES: auto.LANES },
  bank: { parts: bankFootprints, SLOTS: bank.SLOTS, LANES: bank.LANES },
  cement: { parts: cementFootprints, SLOTS: cement.SLOTS, LANES: cement.LANES },
  fertilizer: { parts: fertilizerFootprints, SLOTS: fertilizer.SLOTS, LANES: fertilizer.LANES },
  food: { parts: foodFootprints, SLOTS: food.SLOTS, LANES: food.LANES },
  fuel: { parts: fuelFootprints, SLOTS: fuel.SLOTS, LANES: fuel.LANES },
  oil: { parts: oilFootprints, SLOTS: oil.SLOTS, LANES: oil.LANES },
  pharma: { parts: pharmaFootprints, SLOTS: pharma.SLOTS, LANES: pharma.LANES },
  power: { parts: powerFootprints, SLOTS: power.SLOTS, LANES: power.LANES },
  refinery: { parts: refineryFootprints, SLOTS: refinery.SLOTS, LANES: refinery.LANES },
  steel: { parts: steelFootprints, SLOTS: steel.SLOTS, LANES: steel.LANES },
  sugar: { parts: sugarFootprints, SLOTS: sugar.SLOTS, LANES: sugar.LANES },
  tech: { parts: techFootprints, SLOTS: tech.SLOTS, LANES: tech.LANES },
  textile: { parts: textileFootprints, SLOTS: textile.SLOTS, LANES: textile.LANES },
};

/** The first tier that has slot `i`: one in the first, two more in the second, three more in the third. */
export const slotTier = (i: number) => (i < 1 ? 1 : i < 3 ? 2 : 3);

/** What stands on the land a site has at this tier. */
export function partsAt(archetype: Archetype, tier: number): Rect[] {
  const { depth } = SITE_TIERS[archetype][tier - 1];
  return PLANS[archetype].parts().filter((r) => r.minZ < depth - 0.01);
}

const spots = new Map<Archetype, WorkSpot[]>();

/** Where each slot's crane and boards stand while it is built: worked out once, from the plan. */
export function workSpots(archetype: Archetype): WorkSpot[] {
  let out = spots.get(archetype);
  if (!out) {
    const { SLOTS, LANES } = PLANS[archetype];
    out = SLOTS.map((slot, i) => {
      const tier = slotTier(i);
      const { depth } = SITE_TIERS[archetype][tier - 1];
      const parts = partsAt(archetype, tier);
      const crane = craneSpot(slot, parts, clearLanes(LANES.slice(0, tier).flat(), parts), BUILD_W, depth);
      return { crane, pile: pileSpot(slot, crane ? [...parts, around(...crane, CRANE_FOOT)] : parts, BUILD_W, depth) };
    });
    spots.set(archetype, out);
  }
  return out;
}

/** Everything standing on a site right now: its plan, and the crane and boards of whatever is being built. */
export function standing(archetype: Archetype, tier: number, slots: readonly SlotState[]): Rect[] {
  const work = workSpots(archetype).flatMap(({ crane, pile }, i) => {
    const stage = slots[i]?.stage ?? 'EMPTY';
    if (stage === 'EMPTY' || stage === 'COMPLETE') return [];
    return [...(crane && stage !== 'STAKED' ? [around(...crane, CRANE_FOOT, 'crane')] : []), ...(pile ? [pileRect(pile)] : [])];
  });
  return [...partsAt(archetype, tier), ...work];
}
