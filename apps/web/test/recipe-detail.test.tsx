import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { buildRecipeBook, type RecipeView, type GameData } from "@squire/api/recipe-book";
import { RecipeDetail } from "@/components/recipes/RecipeDetail";
import { FavoritesProvider } from "@/contexts/favorites-context";
import sample from "../../../fixtures/api/gamedata-sample.json";
import { renderWithRouter } from "./render-with-router";

const goldBar = buildRecipeBook(sample as unknown as GameData).recipes.find(
  (recipe) => recipe.id === "smelt_a_gold_bar",
)!;

afterEach(cleanup);

const renderRecipe = (recipe: RecipeView) =>
  renderWithRouter(
    <FavoritesProvider>
      <RecipeDetail recipe={recipe} />
    </FavoritesProvider>,
  );

describe("RecipeDetail", () => {
  it("links to each blueprint that unlocks the recipe", async () => {
    const blueprint = (id: string, name: string) => ({
      id,
      name,
      icon: "",
      quality: "common" as const,
      isCollectible: false,
      keywords: [],
    });

    await renderRecipe({
      ...goldBar,
      blueprints: [blueprint("gold_bar_blueprint", "Gold bar blueprint"), blueprint("forge_plans", "Forge plans")],
    });
    expect(screen.getByRole("link", { name: "Gold bar blueprint" }).getAttribute("href")).toBe(
      "/items/gold_bar_blueprint",
    );
    expect(screen.getByRole("link", { name: "Forge plans" }).getAttribute("href")).toBe("/items/forge_plans");
  });

  it("has no blueprint section for a recipe that's always unlocked", async () => {
    await renderRecipe(goldBar);
    expect(screen.queryByRole("heading", { name: "Unlocked by" })).toBeNull();
  });

  it("shows the steps and max efficiency", async () => {
    await renderRecipe(goldBar);
    expect(screen.getByText(/base steps/)).toBeDefined();
    expect(screen.getByText(/Max efficiency/)).toBeDefined();
  });

  it("hides the steps and max efficiency when the game data has none", async () => {
    await renderRecipe({ ...goldBar, workRequired: null, maxWorkEfficiency: null });
    expect(screen.queryByText(/base steps/)).toBeNull();
    expect(screen.queryByText(/Max efficiency/)).toBeNull();
  });

  it("shows base steps alone when the max efficiency is unknown", async () => {
    await renderRecipe({ ...goldBar, workRequired: 110, maxWorkEfficiency: null });
    expect(screen.getByText("110 base steps")).toBeDefined();
    expect(screen.queryByText(/Max efficiency/)).toBeNull();
  });

  it("hides only the steps when the work needed is unknown", async () => {
    await renderRecipe({ ...goldBar, workRequired: null });
    expect(screen.queryByText(/base steps/)).toBeNull();
    expect(screen.getByText(/Max efficiency/)).toBeDefined();
  });
});
