import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { buildRecipeBook, type ChestView, type GameData } from "@squire/api/recipe-book";
import exportFixture from "../../../fixtures/character/export.json";
import sample from "../../../fixtures/api/gamedata-sample.json";
import { ChestDrops } from "@/components/chests/ChestDrops";
import { CharacterProvider } from "@/contexts/character-context";
import { CHARACTER_STORAGE_KEY, storeCharacter } from "@/lib/character";
import { renderWithRouter } from "./render-with-router";

const [mining] = buildRecipeBook(sample as unknown as GameData).chests as [ChestView];

afterEach(() => {
  cleanup();
  localStorage.clear();
});

function renderDrops(bank: Record<string, number> | null) {
  if (bank) {
    const exportText = JSON.stringify({ ...exportFixture, bank, inventory: {}, gear: {}, collectibles: [] });

    localStorage.setItem(CHARACTER_STORAGE_KEY, storeCharacter(exportText, new Date("2026-12-01T12:00:00Z")));
  }

  return renderWithRouter(
    <CharacterProvider>
      <ChestDrops chest={mining} />
    </CharacterProvider>,
  );
}

describe("ChestDrops", () => {
  it("lists each tier's drops with the amount and the chance per open", async () => {
    await renderDrops(null);
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([
      "Main loot",
      "Valuables",
      "Common",
      "Uncommon",
      "Rare",
      "Epic",
      "Legendary",
    ]);
    expect(screen.getByRole("link", { name: /5–14 × Copper ore/ }).textContent).toContain("26.4% · 1 in 4 opens");
    expect(screen.getByText("10–100 coins")).toBeDefined();
  });

  it("asks for a character when none is imported", async () => {
    await renderDrops(null);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Drops");
    expect(screen.getByRole("link", { name: "Import your character" }).getAttribute("href")).toBe("/character");
    expect(screen.queryByLabelText("Owned")).toBeNull();
  });

  it("checks off the drops the character owns", async () => {
    await renderDrops({ coal: 10, shovel_axe_epic: 1 });
    const total = mining.tiers.flatMap((tier) => tier.items).length;

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(`Drops · 2 of ${total} owned`);
    expect(screen.getAllByLabelText("Owned")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: "Import your character" })).toBeNull();
  });
});
