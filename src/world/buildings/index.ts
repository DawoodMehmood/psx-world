import type { ComponentType } from 'react';
import type { Archetype } from '../../config/companies';
import { AutoPlant } from './AutoPlant';
import { BankComplex } from './BankComplex';
import { CementPlant } from './CementPlant';
import { FertilizerPlant } from './FertilizerPlant';
import { FoodPlant } from './FoodPlant';
import { FuelDepot } from './FuelDepot';
import { OilField } from './OilField';
import { PharmaPlant } from './PharmaPlant';
import { PowerPlant } from './PowerPlant';
import { SteelMill } from './SteelMill';
import { TechCampus } from './TechCampus';
import { TextileMill } from './TextileMill';
import type { ArchetypeProps } from './types';

/** Building recipe per archetype, drawn in site coordinates (origin at the lot's front corner, site in −x/−z). */
export const ARCHETYPES: Record<Archetype, ComponentType<ArchetypeProps>> = {
  bank: BankComplex,
  oil: OilField,
  cement: CementPlant,
  tech: TechCampus,
  power: PowerPlant,
  fertilizer: FertilizerPlant,
  auto: AutoPlant,
  textile: TextileMill,
  food: FoodPlant,
  pharma: PharmaPlant,
  steel: SteelMill,
  fuel: FuelDepot,
};

/** Rough top of each archetype, used to place the hover label and event effects. */
export function archetypeHeight(archetype: Archetype, scale: number): number {
  switch (archetype) {
    case 'bank':
      return Math.round(5 + scale * 6) + 3;
    case 'oil':
      return 6.5 + scale * 2.5;
    case 'cement':
      return 7 + scale * 2.2;
    case 'tech':
      return Math.round(4 + scale * 6) * 0.9 + 2.5;
    case 'power':
      return 6.5 + scale * 2;
    case 'fertilizer':
      return 8 + scale * 2.4;
    case 'auto':
      return 6.2 + scale * 2.8;
    case 'textile':
      return 6 + scale * 2.2;
    case 'food':
      return 5.6 + scale * 2.6;
    case 'fuel':
      return 4.6 + scale * 1.7;
    case 'steel':
      return 5.2 + scale * 1.9;
    case 'pharma':
      return 5.8 + scale * 2.2;
  }
}
