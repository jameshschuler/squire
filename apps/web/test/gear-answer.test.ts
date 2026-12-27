import { describe, expect, it } from "vitest";
import type { GearSuggestion, Margin, StepsResult } from "@walkscape-community/gear-optimizer";
import { answerNotes, stepsTile } from "@/lib/gear-answer";
import type { GearTarget } from "@/lib/gear-targets";

const target: GearTarget = {
  key: "activity:mine",
  id: "mine",
  name: "Mine",
  icon: "",
  skill: { id: "mining", name: "Mining", level: 40 },
  workRequired: 100,
  maxWorkEfficiency: 1.5,
  locations: [],
  lootTypes: [],
  kind: "activity",
  makesTieredGear: false,
  needs: [],
  baseXp: 20,
};
const steps = (averageSteps: number): StepsResult => ({ efficiency: 1, steps: Math.ceil(averageSteps), averageSteps });
const suggestion = (averageSteps: number, picks = 1, margin: Margin | null = null): GearSuggestion =>
  ({
    location: null,
    picks: Array(picks).fill({}),
    pet: null,
    food: null,
    totals: {},
    result: steps(averageSteps),
    goals: ["steps"],
    margin,
    missingNeeds: [],
  }) as unknown as GearSuggestion;

describe("answerNotes", () => {
  it("adds no note when the set is proven best and the level is fine", () => {
    expect(answerNotes(suggestion(30), target, 50)).toEqual([]);
  });

  it("says when the character's level is too low", () => {
    expect(answerNotes(suggestion(30), target, 20)).toEqual([
      "You need Mining level 40 for this. Here's the set for when you get there.",
    ]);
  });

  it("gives a route's total steps for travel", () => {
    const route: GearTarget = {
      ...target,
      kind: "travel",
      skill: { id: "agility", name: "Agility", level: null },
      legs: [45],
    };

    expect(answerNotes(suggestion(38), route, 30)).toEqual([
      "The whole route takes 380 steps: 10 travel actions of 38, fewer with double action.",
    ]);
    expect(answerNotes(suggestion(40, 0), route, 30)).toEqual([
      "No gear helps with this.",
      "The whole route takes 400 steps: 10 travel actions of 40, fewer with double action.",
    ]);
  });

  it("gives a trip's total over every route, and the stops on the way", () => {
    const stop = (name: string) => ({ id: name.toLowerCase(), name, region: "Jarvonia" });
    const trip: GearTarget = {
      ...target,
      kind: "travel",
      skill: { id: "agility", name: "Agility", level: null },
      locations: [stop("Forest"), stop("Kallaheim"), stop("Frusenholm")],
      legs: [45, 84],
    };

    expect(answerNotes(suggestion(57), trip, 30)).toEqual([
      "The whole trip takes 1,140 steps over 2 routes, via Kallaheim: 20 travel actions, fewer with double action.",
    ]);
  });

  it("says when no gear helps", () => {
    expect(answerNotes(suggestion(80, 0), target, null)).toEqual(["No gear helps with this."]);
  });

  it("doesn't say no gear helps when the food does", () => {
    const withFood = { ...suggestion(80, 0), food: {} } as GearSuggestion;

    expect(answerNotes(withFood, target, null)).toEqual([]);
  });

  it("only says no gear was found when an empty set isn't proven, without saying how close it got", () => {
    expect(answerNotes(suggestion(80, 0, { goal: "steps", gap: 0.02 }), target, null)).toEqual([
      "No gear found that helps.",
    ]);
  });

  it("names the required gear the character doesn't have", () => {
    const missingNeeds = [
      { label: "Pickaxe (Mining 50)", keywords: ["pickaxe"], count: 1, level: null, itemId: null },
      { label: "Light source", keywords: ["light_source"], count: 1, level: null, itemId: null },
    ];

    expect(answerNotes({ ...suggestion(30), missingNeeds }, target, 50)).toEqual([
      "You don't have the gear this needs: Pickaxe (Mining 50), Light source. The set leaves it out.",
    ]);
  });

  it("says both when the level is too low and no gear helps", () => {
    expect(answerNotes(suggestion(80, 0), target, 20)).toEqual([
      "You need Mining level 40 for this. Here's the set for when you get there.",
      "No gear helps with this.",
    ]);
  });

  it("adds no note about how close the set is to the best possible", () => {
    expect(answerNotes(suggestion(30, 1, { goal: "steps", gap: 0.12 }), target, null)).toEqual([]);
  });
});

describe("stepsTile", () => {
  const result: StepsResult = { efficiency: 1.5, steps: 5548, averageSteps: 4604 };
  const withGoals = (goals: string[]) => ({ result, goals }) as unknown as GearSuggestion;

  it.each([
    [["steps", "chests"], true],
    [["chests"], false],
  ])("highlights the steps tile for goals %j: %s", (goals, highlight) => {
    expect(stepsTile(withGoals(goals)).highlight).toBe(highlight);
  });

  it("rounds a trip's average steps per action to one decimal", () => {
    const trip = { result: { ...result, steps: 178 / 15 }, goals: ["steps"] } as unknown as GearSuggestion;

    expect(stepsTile(trip).value).toBe("11.9");
  });

  it("shows the set's steps on their own", () => {
    expect(stepsTile(withGoals(["steps"]))).toEqual({
      key: "steps",
      value: "5,548",
      label: "Steps per action",
      details: [],
      highlight: true,
      over: false,
    });
  });
});
