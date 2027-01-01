import { words, type LocationPage } from "@squire/api/recipe-book";
import { formatRegion } from "./format";
import { matchesWords } from "./match";
import type { SkillOption } from "./skills";

export function sortByRegion<T extends { name: string; region: string }>(locations: T[]): T[] {
  return [...locations].sort(
    (left, right) =>
      formatRegion(left.region).localeCompare(formatRegion(right.region)) || left.name.localeCompare(right.name),
  );
}

export function regionFilters(locations: LocationPage[]): SkillOption[] {
  const regions = [...new Set(locations.map((location) => location.region))];

  return regions
    .map((region) => ({ id: region, name: formatRegion(region) }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

// Matches a location by its name, region or keywords, or by a crafting service there with a bonus.
export function searchLocations(locations: LocationPage[], query: string, region?: string): LocationPage[] {
  const terms = words(query);

  return sortByRegion(
    locations.filter(
      (location) =>
        (!region || location.region === region) &&
        matchesWords(terms, [
          location.name,
          location.region,
          ...location.keywords,
          ...location.services.map((service) => service.name),
        ]),
    ),
  );
}

export function locationSubtitle(location: LocationPage): string {
  const services = location.services.map((service) => service.name);

  return [formatRegion(location.region), ...location.keywords, ...services].join(" · ");
}
