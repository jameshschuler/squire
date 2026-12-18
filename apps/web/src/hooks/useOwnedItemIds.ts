import { useMemo } from "react";
import { useCharacterContext } from "@/contexts/character-context";
import { ownedItemIds } from "@/lib/owned-items";

export function useOwnedItemIds(): Set<string> | null {
  const { character } = useCharacterContext();

  return useMemo(() => (character ? ownedItemIds(character) : null), [character]);
}
