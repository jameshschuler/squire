import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen, within } from "@testing-library/react";
import type { LocationPage } from "@squire/api/recipe-book";
import { LocationDetail } from "@/components/locations/LocationDetail";
import { renderWithRouter } from "./render-with-router";

afterEach(cleanup);

const kallaheim: LocationPage = {
  id: "kallaheim",
  name: "Kallaheim",
  region: "Jarvonia",
  icon: "",
  keywords: ["Snowy"],
  activities: [{ id: "flame_stoking", name: "Flame stoking", icon: "", skills: [] }],
  services: [
    {
      id: "frozen_forge",
      name: "Frozen Forge",
      icon: "",
      tier: "advanced",
      effects: [
        { condition: "While doing Smithing", stat: "Work efficiency", normal: "-20%", fine: null },
        { condition: "While doing Smithing", stat: "Double rewards", normal: "+5%", fine: null },
      ],
    },
  ],
};

describe("LocationDetail", () => {
  it("shows the region and keywords", async () => {
    await renderWithRouter(<LocationDetail location={kallaheim} />);
    expect(screen.getByRole("heading", { name: "Kallaheim" })).toBeDefined();
    expect(screen.getByText("Jarvonia")).toBeDefined();
    expect(screen.getByText("Snowy")).toBeDefined();
  });

  it("lists each crafting service's bonuses", async () => {
    await renderWithRouter(<LocationDetail location={kallaheim} />);
    const services = screen.getByRole("heading", { name: "Crafting service bonuses" }).closest("section")!;

    expect(within(services).getByText("Frozen Forge")).toBeDefined();
    expect(within(services).getByText("While doing Smithing")).toBeDefined();
    expect(within(services).getByText("-20%")).toBeDefined();
    expect(within(services).getByText("+5%")).toBeDefined();
  });

  it("links to the activities done there", async () => {
    await renderWithRouter(<LocationDetail location={kallaheim} />);
    expect(screen.getByRole("link", { name: /Flame stoking/ }).getAttribute("href")).toBe("/activities/flame_stoking");
  });

  it("says when no service gives a bonus, and hides activities when there are none", async () => {
    await renderWithRouter(<LocationDetail location={{ ...kallaheim, services: [], activities: [] }} />);
    expect(screen.getByText("No crafting service here gives a bonus.")).toBeDefined();
    expect(screen.queryByRole("heading", { name: "Activities" })).toBeNull();
  });
});
