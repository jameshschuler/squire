import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { buildRecipeBook, type GameData } from "@squire/api/recipe-book";
import sample from "../../../fixtures/api/gamedata-sample.json";
import { ChestSearch } from "@/components/chests/ChestSearch";
import { CharacterProvider } from "@/contexts/character-context";
import { GameDataProvider } from "@/contexts/game-data-context";
import { renderWithRouter } from "./render-with-router";

const book = buildRecipeBook(sample as unknown as GameData);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function renderSearch(query: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(book))),
  );
  await renderWithRouter(
    <GameDataProvider>
      <CharacterProvider>
        <ChestSearch query={query} onQueryChange={() => {}} />
      </CharacterProvider>
    </GameDataProvider>,
  );
}

describe("ChestSearch", () => {
  it("lists chests by kind, linking to each chest's page", async () => {
    await renderSearch("");
    await screen.findByRole("heading", { name: "Skilling chests" });
    expect(screen.getByRole("link", { name: /Mining chest/ }).getAttribute("href")).toBe("/items/mining_chest");
    expect(screen.queryByText(/owned/)).toBeNull();
  });

  it("says when no chest matches", async () => {
    await renderSearch("dragon");
    expect(await screen.findByText("No chests match.")).toBeDefined();
  });
});
