import { words, type LocationSummary, type RouteView, type SkillLevel } from "@squire/api/recipe-book";
import { ROUTE_ACTIONS } from "@walkscape-community/gear-optimizer";
import { matchesWords } from "./match";
import type { GearTarget } from "./gear-targets";

export const TRAVEL = "travel";

export interface TravelOption {
  key: string;
  name: string;
  icon: string;
  skill: SkillLevel;
}

// The shortest way between two locations: every stop in order, and each route's distance on the way.
export interface Trip {
  stops: LocationSummary[];
  legs: number[];
  distance: number;
}

interface Neighbour {
  stop: LocationSummary;
  distance: number;
}

interface Reached {
  distance: number;
  previous: string | null;
}

const SUGGESTION_LIMIT = 8;

// The one "Travel" answer to "What do you want to do?", or null when the game lists no routes.
export function travelOption(routes: RouteView[]): TravelOption | null {
  const [route] = routes;

  return route ? { key: TRAVEL, name: "Travel", icon: route.icon, skill: route.skill } : null;
}

export function matchesTravel(query: string): boolean {
  const terms = words(query);

  return terms.length > 0 && matchesWords(terms, ["Travel"]);
}

export function travelStops(routes: RouteView[]): LocationSummary[] {
  const stops = new Map(routes.flatMap((route) => route.locations.map((stop) => [stop.id, stop] as const)));

  return [...stops.values()].sort((left, right) => left.name.localeCompare(right.name));
}

export function searchStops(stops: LocationSummary[], query: string): LocationSummary[] {
  const terms = words(query);

  if (terms.length === 0) {
    return [];
  }

  return stops.filter((stop) => matchesWords(terms, [stop.name, stop.region])).slice(0, SUGGESTION_LIMIT);
}

// Routes run both ways. The trip with the fewest base steps wins.
export function shortestTrip(routes: RouteView[], from: string, to: string): Trip | null {
  const neighbours = neighboursByStop(routes);
  const stops = new Map(travelStops(routes).map((stop) => [stop.id, stop]));
  const reached = new Map<string, Reached>([[from, { distance: 0, previous: null }]]);
  const done = new Set<string>();

  for (let current = closestOpen(reached, done); current && current.id !== to; current = closestOpen(reached, done)) {
    done.add(current.id);

    for (const { stop, distance } of neighbours.get(current.id) ?? []) {
      const through = current.distance + distance;

      if (through < (reached.get(stop.id)?.distance ?? Number.POSITIVE_INFINITY)) {
        reached.set(stop.id, { distance: through, previous: current.id });
      }
    }
  }

  const end = reached.get(to);

  if (from === to || !end) {
    return null;
  }

  const path = [to];

  for (let previous = end.previous; previous; previous = reached.get(previous)?.previous ?? null) {
    path.unshift(previous);
  }

  const distances = path.map((id) => reached.get(id)?.distance ?? 0);

  return {
    stops: path.flatMap((id) => stops.get(id) ?? []),
    legs: distances.slice(1).map((distance, index) => distance - (distances[index] ?? 0)),
    distance: end.distance,
  };
}

// Travel XP grows with Agility level, so there's no fixed base to weigh flat bonus XP against; travel gear
// only gives percent bonus XP anyway.
export function travelTarget(trip: Trip, option: TravelOption): GearTarget {
  const first = trip.stops[0];
  const last = trip.stops[trip.stops.length - 1];
  const legs = trip.legs.map((distance) => distance / ROUTE_ACTIONS);

  return {
    key: `trip:${first?.id}:${last?.id}`,
    id: `${first?.id}-to-${last?.id}`,
    name: `${first?.name} to ${last?.name}`,
    icon: option.icon,
    skill: option.skill,
    workRequired: trip.distance / ROUTE_ACTIONS / legs.length,
    maxWorkEfficiency: null,
    locations: trip.stops,
    lootTypes: ["chestTable"],
    kind: "travel",
    makesTieredGear: false,
    needs: [],
    baseXp: 0,
    legs,
  };
}

export function travelTargetFor(
  routes: RouteView[],
  from: string | undefined,
  to: string | undefined,
): GearTarget | undefined {
  const option = travelOption(routes);
  const trip = from && to ? shortestTrip(routes, from, to) : null;

  return trip && option ? travelTarget(trip, option) : undefined;
}

function neighboursByStop(routes: RouteView[]): Map<string, Neighbour[]> {
  const index = new Map<string, Neighbour[]>();

  for (const route of routes) {
    const [first, second] = route.locations;

    if (first && second) {
      index.set(first.id, [...(index.get(first.id) ?? []), { stop: second, distance: route.distance }]);
      index.set(second.id, [...(index.get(second.id) ?? []), { stop: first, distance: route.distance }]);
    }
  }

  return index;
}

function closestOpen(reached: Map<string, Reached>, done: Set<string>): (Reached & { id: string }) | null {
  let closest: (Reached & { id: string }) | null = null;

  for (const [id, entry] of reached) {
    if (!done.has(id) && (!closest || entry.distance < closest.distance)) {
      closest = { id, ...entry };
    }
  }

  return closest;
}
