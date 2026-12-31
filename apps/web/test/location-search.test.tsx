import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { RECIPE_BOOK_SCHEMA, buildRecipeBook, type GameData } from "@squire/api/recipe-book";
import { LocationSearch } from "@/components/locations/LocationSearch";
import { GameDataProvider } from "@/contexts/game-data-context";
import sample from "../../../fixtures/api/gamedata-sample.json";
import { renderWithRouter } from "./render-with-router";

const book = { ...buildRecipeBook(sample as unknown as GameData), schema: RECIPE_BOOK_SCHEMA };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function renderSearch(query: string, region?: string, onRegionChange = () => {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(book))),
  );
  await renderWithRouter(
    <GameDataProvider>
      <LocationSearch query={query} region={region} onQueryChange={() => {}} onRegionChange={onRegionChange} />
    </GameDataProvider>,
  );
}

describe("LocationSearch", () => {
  it("lists locations by region with their keywords, linking to each", async () => {
    await renderSearch("");
    const link = await screen.findByRole("link", { name: /Crown of Cinders/ });

    expect(link.getAttribute("href")).toBe("/locations/crown_of_cinders");
    expect(link.textContent).toContain("Desert");
    expect(screen.getAllByRole("link").map((entry) => entry.querySelector(".font-medium")?.textContent)).toEqual([
      "Bilgemont Port",
      "Blackspell Harbour",
      "Azurazera",
      "Crown of Cinders",
    ]);
  });

  it("filters by the search", async () => {
    await renderSearch("cinders");
    expect(await screen.findByRole("link", { name: /Crown of Cinders/ })).toBeDefined();
    expect(screen.queryByRole("link", { name: /Azurazera/ })).toBeNull();
  });

  it("picks a region", async () => {
    const onRegionChange = vi.fn();

    await renderSearch("", undefined, onRegionChange);
    fireEvent.click(await screen.findByRole("button", { name: "Jarvonia" }));
    expect(onRegionChange).toHaveBeenCalledWith("Jarvonia");
  });

  it("says when nothing matches", async () => {
    await renderSearch("nowhere");
    expect(await screen.findByText("No locations match.")).toBeDefined();
  });
});
