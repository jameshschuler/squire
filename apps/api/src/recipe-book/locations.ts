import type { LocationDetail, ServiceDetail } from "@walkscape-community/data-api-client";
import { humanize, locationSummary, type GameData } from "@walkscape-community/gear-optimizer";
import { attributeEffects, type EffectNames } from "./effects.js";
import type { ActivitySummary, ActivityView, LocationPage, LocationService } from "./types.js";

interface LocationIndexes {
  regions: Map<string, string>;
  names: EffectNames;
  activities: ActivityView[];
}

export function locationPages(data: GameData, { regions, names, activities }: LocationIndexes): LocationPage[] {
  const services = new Map(data.services.map((service) => [service.id, service]));
  const activitiesAt = activitiesByLocation(activities);

  return data.locations
    .map((location) => ({
      ...locationSummary(location, regions),
      icon: location.icon,
      keywords: (location.keywords ?? []).map(humanize),
      activities: activitiesAt.get(location.id) ?? [],
      services: servicesAt(location, services, names),
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

// The crafting services here that give a bonus of their own.
function servicesAt(
  location: LocationDetail,
  services: Map<string, ServiceDetail>,
  names: EffectNames,
): LocationService[] {
  return (location.serviceList ?? [])
    .flatMap((id) => {
      const service = services.get(id);
      const effects = attributeEffects(service?.attributes ?? [], names);

      return service && effects.length > 0
        ? [{ id: service.id, name: service.name, icon: service.icon, tier: service.tier, effects }]
        : [];
    })
    .sort((left, right) => left.name.localeCompare(right.name));
}

function activitiesByLocation(activities: ActivityView[]): Map<string, ActivitySummary[]> {
  const index = new Map<string, ActivitySummary[]>();

  for (const { id, name, icon, skills, locations } of activities) {
    for (const location of locations) {
      index.set(location.id, [...(index.get(location.id) ?? []), { id, name, icon, skills }]);
    }
  }

  return index;
}
