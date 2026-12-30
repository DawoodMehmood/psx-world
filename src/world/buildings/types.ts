import type { Doses, Fuel, Makes, Packs, Refinery, Steel, Sugar, Tech } from '../../config/companies';
import type { Health, SlotState } from '../../engine/types';

export interface ArchetypeProps {
  /** 0–1, from the company definition. */
  scale: number;
  accent: string;
  seed: number;
  health: Health;
  /** Current site tier, from 1. */
  tier: number;
  slots: SlotState[];
  /** Upgrades to what stands: levels 3, 6 and 10 of the ladder. */
  upgrades: SlotState[];
  /** What an automobile plant builds; cars if it doesn't say. */
  makes?: Makes;
  /** What a food plant packs; milk if it doesn't say. */
  packs?: Packs;
  /** What a pharmaceutical plant makes; pills if it doesn't say. */
  doses?: Doses;
  /** What a steel mill makes; bars if it doesn't say. */
  steel?: Steel;
  /** What a fuel company sells; petrol if it doesn't say. */
  fuel?: Fuel;
  /** What a sugar mill makes besides sugar; molasses if it doesn't say. */
  sugar?: Sugar;
  /** What a refinery is known for; bitumen if it doesn't say. */
  refinery?: Refinery;
  /** What a tech company does; software if it doesn't say. */
  tech?: Tech;
}
