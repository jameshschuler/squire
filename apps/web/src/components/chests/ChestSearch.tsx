import { useMemo } from "react";
import { GameDataStatus } from "@/components/shared/GameDataStatus";
import { SearchInput } from "@/components/shared/SearchInput";
import { Section } from "@/components/shared/Section";
import { useGameDataContext } from "@/contexts/game-data-context";
import { useOwnedItemIds } from "@/hooks/useOwnedItemIds";
import { groupChests } from "@/lib/chest-drops";
import { ChestListItem } from "./ChestListItem";

interface ChestSearchProps {
  query: string;
  onQueryChange: (query: string) => void;
}

export function ChestSearch({ query, onQueryChange }: ChestSearchProps) {
  const state = useGameDataContext();
  const owned = useOwnedItemIds();
  const chests = state.status === "ready" ? state.book.chests : undefined;
  const groups = useMemo(() => (chests ? groupChests(chests, query) : []), [chests, query]);

  return (
    <div className="space-y-3 pt-3">
      <SearchInput value={query} placeholder="Search chests…" onChange={onQueryChange} />
      {state.status !== "ready" ? (
        <GameDataStatus state={state} />
      ) : groups.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground">No chests match.</p>
      ) : (
        groups.map((group) => (
          <Section key={group.kind} title={group.label}>
            <ul className="divide-y">
              {group.chests.map((chest) => (
                <ChestListItem key={chest.id} chest={chest} owned={owned} />
              ))}
            </ul>
          </Section>
        ))
      )}
    </div>
  );
}
