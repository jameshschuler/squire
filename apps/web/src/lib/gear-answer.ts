import {
  efficiencyCap,
  goalStats,
  levelBonus,
  locationBonuses,
  ROUTE_ACTIONS,
  setStats,
  setStatsBySource,
  skillLevelOf,
  toolSlotsOf,
  type GearData,
  type GearSuggestion,
  type OptimizeTarget,
  type PlayerProfile,
} from "@walkscape-community/gear-optimizer";
import { formatNumber } from "./format";
import { locationTiles, statGroups, type StatGroups, type StatTile } from "./gear-stats";
import type { GearTarget } from "./gear-targets";
import { stepsBreakdown, type BreakdownStep } from "./steps-breakdown";

export interface AnswerLocation {
  name: string;
  region: string;
  tiles: StatTile[];
}

export interface GearAnswerView {
  suggestion: GearSuggestion;
  location: AnswerLocation | null;
  stats: StatGroups;
  breakdown: BreakdownStep[];
  notes: string[];
  toolSlots: number;
}

export function gearAnswer(
  gear: GearData,
  profile: PlayerProfile,
  target: GearTarget,
  optimize: OptimizeTarget,
  suggestion: GearSuggestion,
): GearAnswerView {
  const lines = setStats(gear, profile, optimize, suggestion);
  const level = skillLevelOf(profile, optimize.skill);
  const parts = {
    cap: efficiencyCap(optimize),
    gear: lines.find((line) => line.stat === "workEfficiency" && line.isPercent)?.value ?? 0,
    level: levelBonus(optimize, level),
  };
  const { location } = suggestion;
  const tiles = locationTiles(locationBonuses(gear, profile, optimize, suggestion));

  return {
    suggestion,
    location: location && tiles.length > 0 ? { name: location.name, region: location.region, tiles } : null,
    stats: statGroups(lines, parts, goalStats(suggestion.goals), stepsTile(suggestion)),
    // The breakdown walks one route's formula, so a trip over several routes has none.
    breakdown:
      (optimize.legs?.length ?? 1) > 1
        ? []
        : stepsBreakdown({
            workRequired: optimize.workRequired,
            levelBonus: parts.level,
            cap: parts.cap,
            result: suggestion.result,
            sources: setStatsBySource(gear, profile, optimize, suggestion),
          }),
    notes: answerNotes(suggestion, target, profile.kind === "character" ? level : null),
    toolSlots: toolSlotsOf(profile),
  };
}

export function answerNotes(suggestion: GearSuggestion, target: GearTarget, skillLevel: number | null): string[] {
  const required = target.skill.level ?? 1;
  const tooLow =
    skillLevel !== null && skillLevel < required
      ? [`You need ${target.skill.name} level ${required} for this. Here's the set for when you get there.`]
      : [];
  const missing = suggestion.missingNeeds.map((need) => need.label);
  const lacking =
    missing.length > 0 ? [`You don't have the gear this needs: ${missing.join(", ")}. The set leaves it out.`] : [];
  const before = [...tooLow, ...lacking];
  const after = target.kind === "travel" ? [tripNote(target, suggestion.result.steps)] : [];

  if (suggestion.picks.length === 0 && !suggestion.pet && !suggestion.food) {
    return [...before, suggestion.margin ? "No gear found that helps." : "No gear helps with this.", ...after];
  }

  return [...before, ...after];
}

function tripNote(target: GearTarget, stepsPerAction: number): string {
  const routes = target.legs?.length ?? 1;
  const actions = ROUTE_ACTIONS * routes;
  const total = formatNumber(Math.round(stepsPerAction * actions));

  if (routes === 1) {
    return `The whole route takes ${total} steps: ${actions} travel actions of ${formatNumber(stepsPerAction)}, fewer with double action.`;
  }

  const via = target.locations.slice(1, -1).map((stop) => stop.name);

  return `The whole trip takes ${total} steps over ${routes} routes, via ${via.join(", ")}: ${actions} travel actions, fewer with double action.`;
}

export function stepsTile({ result, goals }: GearSuggestion): StatTile {
  return {
    key: "steps",
    value: formatNumber(Math.round(result.steps * 10) / 10),
    label: "Steps per action",
    details: [],
    highlight: goals.includes("steps"),
    over: false,
  };
}
