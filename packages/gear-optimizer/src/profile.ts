import { MAX_LEVEL, toolSlots, type Character, type OwnedPet } from "./character.js";
import { QUALITIES, QUALITY_RANK, type ItemQuality } from "./game-data.js";
import { stackedStats } from "./items.js";
import { copiesAllowed } from "./slots.js";
import type { FoodView, GearCondition, GearItem, GearStat, PetView } from "./types.js";

export type PlayerProfile = { kind: "best" } | { kind: "character"; character: Character };

export interface OwnedGear {
  item: GearItem;
  quality: ItemQuality | null;
  stats: GearStat[];
}

export interface OwnedPetView {
  pet: PetView;
  level: number;
  stats: GearStat[];
}

export interface OwnedFood {
  food: FoodView;
  fine: boolean;
  stats: GearStat[];
}

// Owns every item at its best quality and every pet at its top level, at max skill levels.
export const BEST_IN_GAME: PlayerProfile = { kind: "best" };

export function skillLevelOf(profile: PlayerProfile, skill: string): number {
  return profile.kind === "best" ? MAX_LEVEL : (profile.character.skillLevels[skill] ?? 1);
}

export function toolSlotsOf(profile: PlayerProfile): number {
  return profile.kind === "best" ? toolSlots(MAX_LEVEL) : profile.character.toolSlots;
}

// The gear a profile can wear. A character only gets as many copies of an item as its slot allows,
// best qualities first, since a higher quality always includes the lower tiers' stats.
export function ownedGear(profile: PlayerProfile, items: GearItem[]): OwnedGear[] {
  if (profile.kind === "best") {
    return items.flatMap((item) => {
      const quality = bestQuality(item);

      return copies({ item, quality, stats: stackedStats(item, quality) }, Number.POSITIVE_INFINITY);
    });
  }

  const byId = new Map(items.map((item) => [item.id, item]));
  const worn = new Map<string, number>();
  const rank = (quality: ItemQuality | null) => (quality ? (QUALITY_RANK.get(quality) ?? -1) : -1);

  return [...profile.character.owned]
    .sort((left, right) => rank(right.quality) - rank(left.quality))
    .flatMap(({ id, quality, count }) => {
      const item = byId.get(id);

      if (!item || !meetsRequirements(profile.character, item.requirements)) {
        return [];
      }

      const already = worn.get(id) ?? 0;
      const kept = Math.min(count, copiesAllowed(item.slot) - already);

      worn.set(id, already + kept);

      return Array.from({ length: kept }, () => ({ item, quality, stats: stackedStats(item, quality) }));
    });
}

function copies(owned: OwnedGear, count: number): OwnedGear[] {
  return Array.from({ length: Math.min(count, copiesAllowed(owned.item.slot)) }, () => owned);
}

export function ownedPets(profile: PlayerProfile, pets: PetView[]): OwnedPetView[] {
  if (profile.kind === "best") {
    return pets.flatMap((pet) => {
      const top = pet.levels.at(-1);

      return top ? [{ pet, level: top.level, stats: top.stats }] : [];
    });
  }

  return profile.character.pets.flatMap((owned) => petAt(pets, owned) ?? []);
}

// The foods a profile can eat, normal and fine apart, since a fine buff is stronger but can also
// strengthen a food's penalty.
export function ownedFoods(profile: PlayerProfile, foods: FoodView[]): OwnedFood[] {
  const normal = (food: FoodView): OwnedFood => ({ food, fine: false, stats: food.stats });
  const fine = (food: FoodView): OwnedFood[] => (food.fineStats ? [{ food, fine: true, stats: food.fineStats }] : []);

  if (profile.kind === "best") {
    return foods.flatMap((food) => [normal(food), ...fine(food)]);
  }

  const owned = new Set(profile.character.owned.map((item) => item.id));
  const ownedFine = new Set(profile.character.fineItems.map((item) => item.id));

  return foods.flatMap((food) => [
    ...(owned.has(food.id) ? [normal(food)] : []),
    ...(ownedFine.has(food.id) ? fine(food) : []),
  ]);
}

export function petAt(pets: PetView[], { species, level }: OwnedPet): OwnedPetView | undefined {
  const pet = petOf(pets, species);
  const reached = pet?.levels.filter((petLevel) => petLevel.level <= level).at(-1);

  return pet && reached ? { pet, level: reached.level, stats: reached.stats } : undefined;
}

// Whether a condition about the player holds. Undefined means it isn't about the player (or can't be
// checked), and the caller decides. The best-in-game profile returns true for every condition, so
// callers check location and skill conditions first.
export function playerConditionHolds(profile: PlayerProfile, condition: GearCondition): boolean | undefined {
  if (profile.kind === "best") {
    return true;
  }

  const { character } = profile;

  switch (condition.type) {
    case "collectiblesOwned":
      return character.collectibles.length >= condition.requirement.amount;
    case "achievementPoint":
      return condition.requirement.isPercentage
        ? undefined
        : character.achievementPoints >= condition.requirement.value;
    case "totalSkillLevel":
      return character.totalSkillLevel >= condition.requirement.levels;
    case "skillLevel":
      return (character.skillLevels[condition.requirement.skill] ?? 1) >= condition.requirement.level;
    case "characterLevel":
      return character.characterLevel >= condition.requirement.level;
    case "itemAnywhere":
      return character.owned.some((owned) => owned.id === condition.requirement.item);
    default:
      return undefined;
  }
}

function meetsRequirements(character: Character, requirements: GearCondition[]): boolean {
  const profile: PlayerProfile = { kind: "character", character };

  return requirements.every((requirement) => {
    const holds = playerConditionHolds(profile, requirement);

    return holds === undefined || holds !== requirement.opposite;
  });
}

function bestQuality(item: GearItem): ItemQuality | null {
  return QUALITIES.filter((quality) => item.tierStats[quality]).at(-1) ?? null;
}

// A rare pet's species is its `rareId`; it's still the same pet.
export function petOf(pets: PetView[], species: string): PetView | undefined {
  return pets.find((option) => option.id === species || option.rareId === species);
}
