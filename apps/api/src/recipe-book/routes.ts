import { TRAVEL_SKILL, humanize, locationSummary } from "@walkscape-community/gear-optimizer";
import type { LocationDetail, RouteDetail, SkillDetail } from "@walkscape-community/data-api-client";
import type { RouteView } from "./types.js";

interface RouteIndexes {
  locations: LocationDetail[];
  skills: SkillDetail[];
  regions: Map<string, string>;
}

export function routeViews(routes: RouteDetail[], { locations, skills, regions }: RouteIndexes): RouteView[] {
  const byId = new Map(locations.map((location) => [location.id, location]));
  const travelSkill = skills.find((skill) => skill.id === TRAVEL_SKILL);
  const skill = { id: TRAVEL_SKILL, name: travelSkill?.name ?? humanize(TRAVEL_SKILL), level: null };

  return routes
    .flatMap((route) => {
      const stops = route.locations.flatMap((id) => byId.get(id) ?? []);

      return stops.length === route.locations.length
        ? [
            {
              id: route.id,
              name: route.name,
              icon: travelSkill?.iconBig ?? "",
              skill,
              distance: route.distance,
              locations: stops.map((stop) => locationSummary(stop, regions)),
            },
          ]
        : [];
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}
