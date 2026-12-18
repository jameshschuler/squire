import { describe, expect, it } from "vitest";
import { parseCharacterExport } from "@walkscape-community/gear-optimizer";
import exportFixture from "../../../fixtures/character/export.json";
import { heldCount, ownedItemIds, ownedLabel } from "@/lib/owned-items";

const character = (bank: Record<string, number>, gear: Record<string, string> = {}, collectibles: string[] = []) =>
  parseCharacterExport(JSON.stringify({ ...exportFixture, bank, inventory: {}, gear, collectibles }));

describe("ownedItemIds", () => {
  it("counts the bank, worn gear and collectibles, at any quality", () => {
    const owned = ownedItemIds(
      character({ mining_helmet_rare: 1, coal: 3 }, { head: "miners_beard_epic" }, ["soup_kitchen_badge"]),
    );

    expect([...owned].sort()).toEqual(["coal", "miners_beard", "mining_helmet", "soup_kitchen_badge"]);
  });

  it("counts an item held only in its fine version", () => {
    expect([...ownedItemIds(character({ copper_ore_fine: 2 }))]).toEqual(["copper_ore"]);
  });

  it("owns nothing for an empty character", () => {
    expect(ownedItemIds(character({})).size).toBe(0);
  });
});

describe("heldCount", () => {
  it.each([
    ["nothing held", "coal", {}, {}, 0],
    ["a plain stack", "coal", { coal: 3 }, {}, 3],
    ["plain and fine together", "coal", { coal: 3, coal_fine: 2 }, {}, 5],
    [
      "every quality and the worn one",
      "mining_helmet",
      { mining_helmet_rare: 1, mining_helmet_epic: 2 },
      { head: "mining_helmet" },
      4,
    ],
  ])("counts %s", (_, itemId, bank, gear, count) => {
    expect(heldCount(character(bank, gear), itemId)).toBe(count);
  });
});

describe("ownedLabel", () => {
  it.each([
    ["a held item with its full count", "coal", false, { coal: 3191 }, [], "You have 3,191"],
    ["an item not held", "coal", false, {}, [], "You don't have this"],
    ["a found collectible", "rough_sun_stone", true, {}, ["rough_sun_stone"], "Found"],
    ["a collectible not found yet", "rough_sun_stone", true, {}, [], "Not found yet"],
  ])("names %s", (_, itemId, isCollectible, bank, collectibles, label) => {
    expect(ownedLabel(character(bank, {}, collectibles), itemId, isCollectible)).toBe(label);
  });
});
