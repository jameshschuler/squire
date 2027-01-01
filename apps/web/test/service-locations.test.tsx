import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { RecipeService } from "@squire/api/recipe-book";
import { ServiceLocations } from "@/components/recipes/ServiceLocations";
import { renderWithRouter } from "./render-with-router";

afterEach(cleanup);

const service = (locations: RecipeService["locations"]): RecipeService => ({
  label: "Forge (basic)",
  tier: "basic",
  locations,
});

describe("ServiceLocations", () => {
  it("marks locations that only have a higher tier", async () => {
    await renderWithRouter(
      <ServiceLocations
        service={service([
          { id: "town", name: "Town", region: "Jarvonia", tier: "basic" },
          { id: "city", name: "City", region: "Syrenthia", tier: "advanced" },
        ])}
      />,
    );
    const row = (name: string) => screen.getByText(name, { exact: false }).closest("li")!;

    expect(row("City").textContent).toBe("City (Syrenthia)advanced");
    expect(row("Town").textContent).toBe("Town (Jarvonia)");
    expect(within(row("City")).getByRole("link").textContent).toBe("City (Syrenthia)");
  });

  it("lists locations by region, then by name, with the region in brackets, linking to each", async () => {
    await renderWithRouter(
      <ServiceLocations
        service={service([
          { id: "frusenholm", name: "Frusenholm", region: "Jarvonia", tier: "basic" },
          { id: "salsfirth", name: "Salsfirth", region: "Grand Duchy of Trellin-Erdwise", tier: "basic" },
          { id: "centaham", name: "Centaham", region: "Jarvonia", tier: "basic" },
        ])}
      />,
    );
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Salsfirth (GDTE)",
      "Centaham (Jarvonia)",
      "Frusenholm (Jarvonia)",
    ]);
    expect(screen.getByRole("link", { name: /Salsfirth/ }).getAttribute("href")).toBe("/locations/salsfirth");
  });

  it("says when no location has the service", () => {
    render(<ServiceLocations service={service([])} />);
    expect(screen.getByText("No known location")).toBeDefined();
  });
});
