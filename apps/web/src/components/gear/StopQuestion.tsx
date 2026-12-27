import { useMemo, useState } from "react";
import type { LocationSummary } from "@squire/api/recipe-book";
import { SearchInput } from "@/components/shared/SearchInput";
import { searchStops } from "@/lib/travel";

interface StopQuestionProps {
  stops: LocationSummary[];
  onChoose: (id: string) => void;
}

export function StopQuestion({ stops, onChoose }: StopQuestionProps) {
  const [query, setQuery] = useState("");
  const suggestions = useMemo(() => searchStops(stops, query), [stops, query]);

  return (
    <div className="space-y-2">
      <SearchInput value={query} placeholder="Search locations…" onChange={setQuery} />
      {suggestions.length > 0 && (
        <ul className="divide-y rounded-md border bg-background">
          {suggestions.map((stop) => (
            <li key={stop.id}>
              <button
                type="button"
                onClick={() => onChoose(stop.id)}
                className="flex w-full items-baseline gap-2 px-3 py-2 text-left"
              >
                <span className="min-w-0 truncate font-medium">{stop.name}</span>
                <span className="shrink-0 text-sm text-muted-foreground">{stop.region}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() && suggestions.length === 0 && (
        <p className="text-sm text-muted-foreground">No location with a route matches.</p>
      )}
    </div>
  );
}
