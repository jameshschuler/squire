import { describe, expect, it } from "vitest";
import type { LocationSummary, RouteView } from "@squire/api/recipe-book";
import { matchesTravel, searchStops, shortestTrip, travelOption, travelStops, travelTargetFor } from "@/lib/travel";

const stop = (id: string, name: string, region = "Jarvonia"): LocationSummary => ({ id, name, region });
const kallaheim = stop("kallaheim", "Kallaheim");
const frusenholm = stop("frusenholm", "Frusenholm");
const forest = stop("disenchanted_forest", "Disenchanted Forest");
const fort = stop("fort_of_permafrost", "Fort of Permafrost");
const island = stop("lost_island", "Lost Island", "Syrenthia");
const route = (from: LocationSummary, to: LocationSummary, distance: number): RouteView => ({
  id: `${from.id}-to-${to.id}`,
  name: `${from.name} to ${to.name}`,
  icon: "assets/icons/skills/agility.png",
  skill: { id: "agility", name: "Agility", level: null },
  distance,
  locations: [from, to],
});
const routes = [
  route(kallaheim, frusenholm, 840),
  route(forest, kallaheim, 450),
  route(frusenholm, fort, 300),
  route(forest, fort, 2000),
];
const ids = (stops: LocationSummary[]) => stops.map((entry) => entry.id);

describe("travelOption", () => {
  it("offers Travel with the travel skill's icon, and nothing without routes", () => {
    expect(travelOption(routes)).toEqual({
      key: "travel",
      name: "Travel",
      icon: "assets/icons/skills/agility.png",
      skill: { id: "agility", name: "Agility", level: null },
    });
    expect(travelOption([])).toBeNull();
  });
});

describe("matchesTravel", () => {
  it.each([
    ["trav", true],
    ["Travel", true],
    ["", false],
    ["mine", false],
  ])("%j matches: %s", (query, matches) => {
    expect(matchesTravel(query)).toBe(matches);
  });
});

describe("travelStops / searchStops", () => {
  it("lists every location a route touches once, A–Z", () => {
    expect(ids(travelStops(routes))).toEqual(["disenchanted_forest", "fort_of_permafrost", "frusenholm", "kallaheim"]);
  });

  it("finds stops by name or region, and none for an empty search", () => {
    const stops = travelStops(routes);

    expect(ids(searchStops(stops, "kal"))).toEqual(["kallaheim"]);
    expect(searchStops(stops, "jarv")).toHaveLength(4);
    expect(searchStops(stops, " ")).toEqual([]);
  });
});

describe("shortestTrip", () => {
  it("takes one route between neighbours, either way", () => {
    expect(shortestTrip(routes, "kallaheim", "disenchanted_forest")).toEqual({
      stops: [kallaheim, forest],
      legs: [450],
      distance: 450,
    });
  });

  it("chains routes along the fewest base steps", () => {
    expect(shortestTrip(routes, "disenchanted_forest", "fort_of_permafrost")).toEqual({
      stops: [forest, kallaheim, frusenholm, fort],
      legs: [450, 840, 300],
      distance: 1590,
    });
  });

  it.each([
    ["the same place", "kallaheim", "kallaheim"],
    ["a place no route reaches", "kallaheim", island.id],
    ["an unknown start", "nowhere", "kallaheim"],
  ])("finds no trip to %s", (_, from, to) => {
    expect(shortestTrip(routes, from, to)).toBeNull();
  });
});

describe("travelTargetFor", () => {
  it("travels a trip as 10 Agility actions per route, each a tenth of that route, with no efficiency cap", () => {
    expect(travelTargetFor(routes, "disenchanted_forest", "frusenholm")).toMatchObject({
      key: "trip:disenchanted_forest:frusenholm",
      name: "Disenchanted Forest to Frusenholm",
      kind: "travel",
      skill: { id: "agility" },
      legs: [45, 84],
      maxWorkEfficiency: null,
      locations: [forest, kallaheim, frusenholm],
    });
  });

  it.each([
    ["no start", undefined, "kallaheim"],
    ["no destination", "kallaheim", undefined],
    ["no way there", "kallaheim", island.id],
  ])("has no target with %s", (_, from, to) => {
    expect(travelTargetFor(routes, from, to)).toBeUndefined();
  });
});
