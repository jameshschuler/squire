import { useMemo } from "react";
import type { LocationPage } from "@squire/api/recipe-book";
import { GameDataStatus } from "@/components/shared/GameDataStatus";
import { SearchInput } from "@/components/shared/SearchInput";
import { SkillFilter } from "@/components/shared/SkillFilter";
import { useGameDataContext } from "@/contexts/game-data-context";
import { regionFilters, searchLocations } from "@/lib/locations";
import { knownOption } from "@/lib/skills";
import { LocationListItem } from "./LocationListItem";

const NO_LOCATIONS: LocationPage[] = [];

interface LocationSearchProps {
  query: string;
  region: string | undefined;
  onQueryChange: (query: string) => void;
  onRegionChange: (region: string | undefined) => void;
}

export function LocationSearch({ query, region, onQueryChange, onRegionChange }: LocationSearchProps) {
  const state = useGameDataContext();
  const locations = state.status === "ready" ? state.book.locations : NO_LOCATIONS;
  const filters = useMemo(() => regionFilters(locations), [locations]);
  const filter = knownOption(filters, region);
  const results = useMemo(() => searchLocations(locations, query, filter), [locations, query, filter]);

  return (
    <div className="space-y-3 pt-3">
      <SearchInput value={query} placeholder="Search locations, keywords, services…" onChange={onQueryChange} />
      <SkillFilter skills={filters} selected={filter} onSelect={onRegionChange} />
      {state.status !== "ready" ? (
        <GameDataStatus state={state} />
      ) : results.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No locations match.</p>
      ) : (
        <ul className="divide-y">
          {results.map((location) => (
            <LocationListItem key={location.id} location={location} />
          ))}
        </ul>
      )}
    </div>
  );
}
