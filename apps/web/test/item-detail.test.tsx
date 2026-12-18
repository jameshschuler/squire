import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import { buildRecipeBook, findItem, type GameData } from "@squire/api/recipe-book";
import { ItemDetail } from "@/components/items/ItemDetail";
import { CharacterProvider } from "@/contexts/character-context";
import { CHARACTER_STORAGE_KEY, storeCharacter } from "@/lib/character";
import exportFixture from "../../../fixtures/character/export.json";
import sample from "../../../fixtures/api/gamedata-sample.json";
import { renderWithRouter } from "./render-with-router";

const book = buildRecipeBook(sample as unknown as GameData);

afterEach(cleanup);

function renderDetail(detail: ReactNode) {
  return renderWithRouter(<CharacterProvider>{detail}</CharacterProvider>);
}

async function renderItem(itemId: string) {
  await renderDetail(<ItemDetail item={findItem(book, itemId)!} book={book} />);
}

const sectionTitles = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);

function section(title: string) {
  return within(screen.getByRole("heading", { name: title }).parentElement!);
}

describe("ItemDetail", () => {
  function bagelUnlockedBy(itemId: string) {
    const data = structuredClone(sample) as unknown as GameData;

    data.items.push({
      ...data.items[0]!,
      id: "bagel_blueprint",
      name: "Bagel blueprint",
      type: "blueprint",
    } as GameData["items"][number]);
    data.recipes.find((recipe) => recipe.id === "bake_a_bagel")!.visibilityRequirements = [
      { type: "unlocked", name: "", opposite: false, requirement: { data: itemId } },
    ] as unknown as GameData["recipes"][number]["visibilityRequirements"];

    return buildRecipeBook(data);
  }

  it("lists the recipes a blueprint unlocks, with no empty used in section", async () => {
    const withBlueprint = bagelUnlockedBy("bagel_blueprint");

    await renderDetail(<ItemDetail item={findItem(withBlueprint, "bagel_blueprint")!} book={withBlueprint} />);
    expect(section("Unlocks").getByText(/bagel/i)).toBeDefined();
    expect(sectionTitles()).not.toContain("Used in");
  });

  it("keeps the recipes an item is used in when it also unlocks one", async () => {
    const withBlueprint = bagelUnlockedBy("salt_crystal");

    await renderDetail(<ItemDetail item={findItem(withBlueprint, "salt_crystal")!} book={withBlueprint} />);
    expect(section("Unlocks").getByText(/bagel/i)).toBeDefined();
    expect(section("Used in").getByText(/dynamite/i)).toBeDefined();
  });

  it("links an egg to the pet it hatches into", async () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.items.push({
      ...data.items[0]!,
      id: "mummy_egg",
      name: "Mummy egg",
      type: "egg",
    } as GameData["items"][number]);
    data.lootTables[1]!.tableRows![1]!.rowItemID = "mummy_egg";
    const withEgg = buildRecipeBook(data);

    await renderDetail(<ItemDetail item={findItem(withEgg, "mummy_egg")!} book={withEgg} />);
    expect(section("Hatches into").getByRole("link", { name: "Mummy" }).getAttribute("href")).toBe("/pets/mummy");
  });

  it("tags a collectible with its chance and average steps under the header", async () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.items.push({
      ...data.items[0]!,
      id: "rough_sun_stone",
      name: "Rough sun stone",
      type: "collectible",
    } as GameData["items"][number]);
    const withCollectible = buildRecipeBook(data);

    await renderDetail(<ItemDetail item={findItem(withCollectible, "rough_sun_stone")!} book={withCollectible} />);
    expect(screen.getByText("0.13% · 1 in 767 actions").getAttribute("title")).toBe(
      "Chance per action of getting at least one",
    );
    expect(screen.getByText("~30,667 steps · 52,133 at base rate")).toBeDefined();
  });

  it("has no rate tags for a material, even though its activity has an average", async () => {
    await renderItem("gold_ore");
    expect(screen.queryByText(/at base rate/)).toBeNull();
  });

  it("shows a crafted item's recipe, with no used-in or sources section when nothing uses or drops it", async () => {
    await renderItem("gold_bar");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Gold bar");
    expect(screen.getByText("common")).toBeDefined();
    expect(sectionTitles()).toEqual(["Keywords", "Made by"]);
    expect(section("Made by").getByRole("link", { name: /Smelt a gold bar/ })).toBeDefined();
  });

  it("shows what uses a raw material, then where to get it, with its activity and location", async () => {
    await renderItem("gold_ore");
    expect(sectionTitles()).toEqual(["Keywords", "Used in", "Where to get it"]);
    const sources = section("Where to get it");

    expect(sources.getByText("Mine gold ore")).toBeDefined();
    expect(sources.getByText("Mining lvl. 40")).toBeDefined();
    expect(sources.getByText("Crown of Cinders").textContent).toBe("Crown of Cinders (Wrentmark)");
    expect(section("Used in").getByRole("link", { name: /Smelt a gold bar/ })).toBeDefined();
  });

  it("says when a raw material has no known source", async () => {
    await renderItem("salt_crystal");
    expect(sectionTitles()).toEqual(["Keywords", "Used in", "Where to get it"]);
    expect(section("Where to get it").getByText("No known source yet.")).toBeDefined();
  });

  it("lists the item's in-game keywords", async () => {
    await renderItem("gold_nugget");
    expect(
      section("Keywords")
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["nugget", "light"]);
  });

  it("tags a collectible", async () => {
    const goldBar = findItem(book, "gold_bar")!;

    await renderDetail(<ItemDetail item={{ ...goldBar, isCollectible: true }} book={book} />);
    expect(screen.getByText("Collectible")).toBeDefined();
  });

  describe("owned icon", () => {
    function importCharacter(bank: Record<string, number>, collectibles: string[] = []) {
      const exportText = JSON.stringify({ ...exportFixture, bank, inventory: {}, gear: {}, collectibles });

      localStorage.setItem(CHARACTER_STORAGE_KEY, storeCharacter(exportText, new Date("2026-12-01T12:00:00Z")));
    }

    afterEach(() => localStorage.clear());

    it("shows nothing when no character is imported", async () => {
      await renderItem("gold_bar");
      expect(screen.queryByText(/You (have|don't have)|found/i)).toBeNull();
      expect(document.querySelector("[title*='You']")).toBeNull();
    });

    it("shows the item is owned when it's in the bank", async () => {
      importCharacter({ gold_bar: 1200, gold_bar_fine: 34 });
      await renderItem("gold_bar");
      expect(screen.getByText("You have 1,234")).toBeDefined();
      expect(screen.getByText("1.2K").getAttribute("aria-hidden")).toBe("true");
    });

    it("shows a collectible is owned once it's found", async () => {
      const goldBar = findItem(book, "gold_bar")!;

      importCharacter({}, ["gold_bar"]);
      await renderDetail(<ItemDetail item={{ ...goldBar, isCollectible: true }} book={book} />);
      expect(screen.getByText("Found")).toBeDefined();
    });

    it("shows a collectible isn't found yet", async () => {
      const goldBar = findItem(book, "gold_bar")!;

      importCharacter({});
      await renderDetail(<ItemDetail item={{ ...goldBar, isCollectible: true }} book={book} />);
      expect(screen.getByText("Not found yet")).toBeDefined();
    });

    it("shows the item isn't owned when the character doesn't have it", async () => {
      importCharacter({ coal: 3 });
      await renderItem("gold_bar");
      expect(screen.getByText("You don't have this")).toBeDefined();
    });
  });

  it("leaves out the tier badge on crafted gear, whose tiers are picked under Effects", async () => {
    const goldBar = findItem(book, "gold_bar")!;
    const tier = { quality: "uncommon" as const, effects: [] };

    await renderDetail(
      <ItemDetail item={{ ...goldBar, effects: { steps: null, effects: [], tiers: [tier] } }} book={book} />,
    );
    expect(screen.queryByText("common")).toBeNull();
  });

  it("shows what a food does right after its keywords", async () => {
    const goldBar = findItem(book, "gold_bar")!;
    const effects = {
      steps: 1000,
      tiers: [],
      effects: [
        {
          condition: "While doing Woodcutting",
          scope: null,
          stat: "Work efficiency",
          normal: "+7%",
          fine: "+14%",
          appliesTo: [],
        },
      ],
    };

    await renderDetail(<ItemDetail item={{ ...goldBar, effects }} book={book} />);
    expect(sectionTitles().slice(0, 2)).toEqual(["Keywords", "Effects · 1,000 steps"]);
    const rows = section("Effects · 1,000 steps")
      .getAllByRole("row")
      .map((row) => [...row.children].map((cell) => cell.textContent));

    expect(rows).toEqual([
      ["While doing Woodcutting", "Normal", "Fine"],
      ["Work efficiency", "+7%", "+14%"],
    ]);
  });

  it("shows keywords with spaces instead of underscores", async () => {
    const goldBar = findItem(book, "gold_bar")!;

    await renderDetail(<ItemDetail item={{ ...goldBar, keywords: ["cooked_fish"] }} book={book} />);
    expect(section("Keywords").getByText("cooked fish")).toBeDefined();
  });
});
