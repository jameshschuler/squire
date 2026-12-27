import type { GearType } from "@walkscape-community/data-api-client";
import { sameStat, type GoalStat } from "./goals.js";
import type { ItemQuality } from "./game-data.js";
import { ownedKey } from "./items.js";
import {
  playerConditionHolds,
  type OwnedFood,
  type OwnedGear,
  type OwnedPetView,
  type PlayerProfile,
} from "./profile.js";
import type { ExtraSlot } from "./slots.js";
import { NO_STATS, addStats, type StatTotals, type WorkTarget } from "./steps.js";
import type { GearCondition, GearData, GearItem, GearStat, LocationView } from "./types.js";

export interface GearPick {
  slot: GearType;
  item: GearItem;
  quality: ItemQuality | null;
}

type SetCondition = Extract<GearCondition, { type: "distinctKeywordItemsEquipped" }>;

export interface SetBonus {
  conditions: SetCondition[];
  totals: StatTotals;
}

// One owned item (or pet, or food) reduced to what the search needs for the current situation. `totals` are the
// stats that always apply here; `setBonuses` depend on how many set pieces end up worn; `best` is
// `totals` plus every helpful set bonus, the most this item could ever add, and `worst` is `totals`
// plus every harmful one, the least it could add. Pruning and dominance compare `worst` with `best`.
export interface Candidate {
  id: string;
  slot: GearType | ExtraSlot;
  keywords: string[];
  pick: GearPick | null;
  pet: OwnedPetView | null;
  food: OwnedFood | null;
  totals: StatTotals;
  setBonuses: SetBonus[];
  best: StatTotals;
  worst: StatTotals;
}

export interface Situation {
  target: WorkTarget;
  skillType: string;
  location: LocationView | null;
  profile: PlayerProfile;
  goalStats: GoalStat[];
}

type CandidateBase = Omit<Candidate, "totals" | "setBonuses" | "best" | "worst">;

export function situationFor(
  gear: GearData,
  profile: PlayerProfile,
  target: WorkTarget,
  location: LocationView | null,
  goalStats: GoalStat[] = [],
): Situation {
  const skillType = gear.skills.find((skill) => skill.id === target.skill)?.type ?? "";

  return { target, skillType, location, profile, goalStats };
}

export function gearCandidate(situation: Situation, owned: OwnedGear): Candidate {
  return toCandidate(
    situation,
    {
      id: ownedKey({ id: owned.item.id, quality: owned.quality }),
      slot: owned.item.slot,
      keywords: owned.item.keywords,
      pick: { slot: owned.item.slot, item: owned.item, quality: owned.quality },
      pet: null,
      food: null,
    },
    owned.stats,
  );
}

export function petCandidate(situation: Situation, pet: OwnedPetView): Candidate {
  return toCandidate(
    situation,
    { id: `pet:${pet.pet.id}`, slot: "pet", keywords: [], pick: null, pet, food: null },
    pet.stats,
  );
}

export function foodCandidate(situation: Situation, food: OwnedFood): Candidate {
  return toCandidate(
    situation,
    { id: `food:${food.food.id}${food.fine ? ":fine" : ""}`, slot: "food", keywords: [], pick: null, pet: null, food },
    food.stats,
  );
}

// Splits an item's stats: ones whose conditions fail here are dropped, set bonuses are kept aside, and
// the rest are added to `totals`.
export function toCandidate(situation: Situation, base: CandidateBase, stats: GearStat[]): Candidate {
  let totals = NO_STATS;
  const setBonuses: SetBonus[] = [];

  for (const stat of stats) {
    const contribution = statTotals(stat, situation.goalStats);
    const setConditions = stat.conditions.filter(
      (condition): condition is SetCondition => condition.type === "distinctKeywordItemsEquipped",
    );
    const others = stat.conditions.filter((condition) => condition.type !== "distinctKeywordItemsEquipped");

    if (contribution === NO_STATS || !others.every((condition) => conditionHolds(situation, condition))) {
      continue;
    }

    if (setConditions.length > 0) {
      setBonuses.push({ conditions: setConditions, totals: contribution });
    } else {
      totals = addStats(totals, contribution);
    }
  }

  const best = setBonuses.reduce((sum, bonus) => addStats(sum, gains(bonus.totals)), totals);
  const worst = setBonuses.reduce((sum, bonus) => addStats(sum, losses(bonus.totals)), totals);

  return { ...base, totals, setBonuses, best, worst };
}

export function itemId(candidate: Candidate): string {
  return candidate.pick?.item.id ?? candidate.id;
}

// Distinct items worn with any of the keywords. Two copies of one ring count once, as in the game.
export function setCount(chosen: Candidate[], keywords: string[]): number {
  const counted = new Set(keywords);

  return new Set(chosen.filter((candidate) => candidate.keywords.some((keyword) => counted.has(keyword))).map(itemId))
    .size;
}

// A finished set's real stats, with each set bonus added only when its piece count holds.
export function withSetBonuses(chosen: Candidate[]): StatTotals {
  return chosen.reduce((sum, candidate) => {
    const active = candidate.setBonuses.filter((bonus) =>
      bonus.conditions.every(
        (condition) =>
          setCount(chosen, condition.requirement.keywords) >= condition.requirement.quantity !== condition.opposite,
      ),
    );

    return active.reduce((total, bonus) => addStats(total, bonus.totals), addStats(sum, candidate.totals));
  }, NO_STATS);
}

function statTotals(stat: GearStat, goalStats: GoalStat[]): StatTotals {
  const goal = goalStats.findIndex((goalStat) => sameStat(goalStat, stat));

  if (goal >= 0) {
    return { ...NO_STATS, goalStats: goalStats.map((_, index) => (index === goal ? stat.value : 0)) };
  }

  switch (stat.stat) {
    case "workEfficiency":
      return { ...NO_STATS, workEfficiency: stat.value };
    case "stepsRequired":
      return stat.isPercent ? { ...NO_STATS, stepsPercent: stat.value } : { ...NO_STATS, stepsFlat: stat.value };
    case "doubleAction":
      return { ...NO_STATS, doubleAction: stat.value };
    default:
      return NO_STATS;
  }
}

export function conditionHolds(situation: Situation, condition: GearCondition): boolean {
  const holds = situationHolds(situation, condition) ?? playerConditionHolds(situation.profile, condition);

  return (holds ?? false) !== condition.opposite;
}

function situationHolds({ target, skillType, location }: Situation, condition: GearCondition): boolean | undefined {
  switch (condition.type) {
    case "mainSkill":
      return condition.requirement.skill === target.skill;
    case "mainSkillType":
      return condition.requirement.type === skillType;
    case "traveling":
      return target.traveling ?? false;
    case "realm":
      return location?.realms.includes(condition.requirement.realm) ?? false;
    case "locationHasKeywords": {
      const here = new Set(location?.keywords);

      return condition.requirement.keywords.some((keyword) => here.has(keyword));
    }

    default:
      return undefined;
  }
}

// Only the harmful part of a set bonus, for the pessimistic `worst` stats.
function losses(totals: StatTotals): StatTotals {
  return {
    workEfficiency: Math.min(totals.workEfficiency, 0),
    stepsPercent: Math.max(totals.stepsPercent, 0),
    stepsFlat: Math.max(totals.stepsFlat, 0),
    doubleAction: Math.min(totals.doubleAction, 0),
    goalStats: totals.goalStats.map((value) => Math.min(value, 0)),
  };
}

// Only the helpful part of a set bonus, for the optimistic `best` stats.
function gains(totals: StatTotals): StatTotals {
  return {
    workEfficiency: Math.max(totals.workEfficiency, 0),
    stepsPercent: Math.min(totals.stepsPercent, 0),
    stepsFlat: Math.min(totals.stepsFlat, 0),
    doubleAction: Math.max(totals.doubleAction, 0),
    goalStats: totals.goalStats.map((value) => Math.max(value, 0)),
  };
}
