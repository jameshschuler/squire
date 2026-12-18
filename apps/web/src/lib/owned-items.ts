import type { Character } from "@walkscape-community/gear-optimizer";
import { formatNumber } from "./format";

export function ownedItemIds(character: Character): Set<string> {
  return new Set([
    ...character.owned.map((stack) => stack.id),
    ...character.fineItems.map((stack) => stack.id),
    ...character.collectibles,
  ]);
}

export function heldCount(character: Character, itemId: string): number {
  return [...character.owned, ...character.fineItems]
    .filter((stack) => stack.id === itemId)
    .reduce((sum, stack) => sum + stack.count, 0);
}

export function ownedLabel(character: Character, itemId: string, isCollectible: boolean): string {
  if (isCollectible) {
    return character.collectibles.includes(itemId) ? "Found" : "Not found yet";
  }

  const count = heldCount(character, itemId);

  return count > 0 ? `You have ${formatNumber(count)}` : "You don't have this";
}
