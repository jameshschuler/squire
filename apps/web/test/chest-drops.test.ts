import { describe, expect, it } from "vitest";
import { buildRecipeBook, type ChestView, type GameData } from "@squire/api/recipe-book";
import sample from "../../../fixtures/api/gamedata-sample.json";
import { chestProgress, groupChests, tierLabel } from "@/lib/chest-drops";

const [mining] = buildRecipeBook(sample as unknown as GameData).chests as [ChestView];

describe("chestProgress", () => {
  const total = mining.tiers.flatMap((tier) => tier.items).length;

  it.each([
    ["nothing", [], 0],
    ["a drop from main loot and one from a tier", ["coal", "shovel_axe"], 2],
    ["items the chest doesn't drop", ["gold_bar"], 0],
  ])("counts %s", (_, ids, owned) => {
    expect(chestProgress(mining, new Set(ids))).toEqual({ owned, total });
  });
});

describe("groupChests", () => {
  const chest = (id: string, name: string, kind: ChestView["kind"]): ChestView => ({
    ...mining,
    id,
    name,
    kind,
  });
  const chests = [
    chest("gem_pouch", "Gem pouch", "other"),
    chest("chest_of_jarvonia", "Chest of Jarvonia", "regional"),
    chest("mining_chest", "Mining chest", "skilling"),
  ];

  it("groups skilling chests, then regional, then the rest", () => {
    expect(groupChests(chests, "").map((group) => [group.label, group.chests.map((entry) => entry.id)])).toEqual([
      ["Skilling chests", ["mining_chest"]],
      ["Regional chests", ["chest_of_jarvonia"]],
      ["Other", ["gem_pouch"]],
    ]);
  });

  it("keeps only the groups with a chest that matches the search", () => {
    expect(groupChests(chests, "jarv").map((group) => group.kind)).toEqual(["regional"]);
    expect(groupChests(chests, "nothing")).toEqual([]);
  });
});

describe("tierLabel", () => {
  it.each([
    ["main", "Main loot"],
    ["money", "Valuables"],
    ["ethereal", "Ethereal"],
  ] as const)("names %s", (tier, label) => {
    expect(tierLabel(tier)).toBe(label);
  });
});
