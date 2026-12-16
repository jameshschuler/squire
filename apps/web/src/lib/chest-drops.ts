import { words, type ChestKind, type ChestTier, type ChestView } from "@squire/api/recipe-book";
import type { Character } from "@walkscape-community/gear-optimizer";
import { matchesWords } from "./match";

export interface ChestGroup {
  kind: ChestKind;
  label: string;
  chests: ChestView[];
}

export interface ChestProgress {
  owned: number;
  total: number;
}

const KIND_LABELS: Record<ChestKind, string> = {
  skilling: "Skilling chests",
  regional: "Regional chests",
  other: "Other",
};

const TIER_LABELS: Record<ChestTier, string> = {
  main: "Main loot",
  money: "Valuables",
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
  ethereal: "Ethereal",
};

export function tierLabel(tier: ChestTier): string {
  return TIER_LABELS[tier];
}

export function ownedItemIds(character: Character): Set<string> {
  return new Set([...character.owned.map((stack) => stack.id), ...character.fineItems, ...character.collectibles]);
}

export function chestProgress(chest: ChestView, owned: Set<string>): ChestProgress {
  const drops = chest.tiers.flatMap((tier) => tier.items);

  return { owned: drops.filter((drop) => owned.has(drop.id)).length, total: drops.length };
}

export function groupChests(chests: ChestView[], query: string): ChestGroup[] {
  const terms = words(query);
  const matching = chests.filter((chest) => matchesWords(terms, [chest.name]));

  return (Object.keys(KIND_LABELS) as ChestKind[]).flatMap((kind) => {
    const inKind = matching.filter((chest) => chest.kind === kind);

    return inKind.length > 0 ? [{ kind, label: KIND_LABELS[kind], chests: inKind }] : [];
  });
}
