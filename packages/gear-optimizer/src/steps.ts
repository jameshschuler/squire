export interface WorkTarget {
  skill: string;
  level: number;
  workRequired: number;
  maxWorkEfficiency: number | null;
  // Travelling a route: Agility levels count from 0 at TRAVEL_LEVEL_BONUS each, uncapped, and
  // "while travelling" bonuses apply.
  traveling?: boolean;
  // A trip over several routes: each route's work per action. Each route rounds its own steps, and `steps`
  // is their average, so a trip's total is steps × ROUTE_ACTIONS × legs.
  legs?: number[];
}

export interface StatTotals {
  workEfficiency: number;
  stepsPercent: number;
  stepsFlat: number;
  doubleAction: number;
  goalStats: number[];
}

export interface StepsResult {
  efficiency: number;
  steps: number;
  averageSteps: number;
}

export const NO_STATS: StatTotals = {
  workEfficiency: 0,
  stepsPercent: 0,
  stepsFlat: 0,
  doubleAction: 0,
  goalStats: [],
};

export function addStats(left: StatTotals, right: StatTotals): StatTotals {
  return {
    workEfficiency: left.workEfficiency + right.workEfficiency,
    stepsPercent: left.stepsPercent + right.stepsPercent,
    stepsFlat: left.stepsFlat + right.stepsFlat,
    doubleAction: left.doubleAction + right.doubleAction,
    goalStats: Array.from(
      { length: Math.max(left.goalStats.length, right.goalStats.length) },
      (_, index) => (left.goalStats[index] ?? 0) + (right.goalStats[index] ?? 0),
    ),
  };
}

const LEVEL_BONUS = 0.0125;
const MAX_BONUS_LEVELS = 20;
const TRAVEL_LEVEL_BONUS = 0.005;

export const TRAVEL_SKILL = "agility";
// Each route is split into this many travel actions, each costing a tenth of its distance.
export const ROUTE_ACTIONS = 10;
const MIN_EFFICIENCY = 0.01;
const MIN_STEPS = 10;

export const STEP_STATS = ["workEfficiency", "stepsRequired", "doubleAction"] as const;
export const STEP_STAT_SET = new Set<string>(STEP_STATS);

export const MAX_DOUBLE_ACTION = 1;
// Stops floating-point error from rounding an exact whole number of steps up by one.
const ROUNDING_SLACK = 1e-9;

// The game's formula: work efficiency (capped at the activity's max) divides the work, step changes
// apply on top, the result is rounded up with a floor of 10, and double action (capped at 100%)
// spreads it over more actions on average.
export function stepsPerAction(target: WorkTarget, skillLevel: number, totals: StatTotals): StepsResult {
  const cap = efficiencyCap(target);
  const efficiency = Math.max(
    1 + Math.min(levelBonus(target, skillLevel) + totals.workEfficiency, cap),
    MIN_EFFICIENCY,
  );
  const stepsFor = (work: number) =>
    Math.ceil(Math.max((work / efficiency) * (1 + totals.stepsPercent) + totals.stepsFlat, MIN_STEPS) - ROUNDING_SLACK);
  const legs = target.legs ?? [target.workRequired];
  const steps = legs.reduce((sum, work) => sum + stepsFor(work), 0) / legs.length;

  return { efficiency, steps, averageSteps: steps / (1 + Math.min(totals.doubleAction, MAX_DOUBLE_ACTION)) };
}

// How much work efficiency can be added on top of the base 100%, from the activity's max.
export function efficiencyCap(target: WorkTarget): number {
  return target.maxWorkEfficiency === null ? Number.POSITIVE_INFINITY : target.maxWorkEfficiency - 1;
}

export function levelBonus(target: WorkTarget, skillLevel: number): number {
  if (target.traveling) {
    return skillLevel * TRAVEL_LEVEL_BONUS;
  }

  return Math.min(Math.max(skillLevel - target.level, 0), MAX_BONUS_LEVELS) * LEVEL_BONUS;
}
