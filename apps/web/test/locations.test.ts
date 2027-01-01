import { describe, expect, it } from "vitest";
import type { LocationPage, LocationService } from "@squire/api/recipe-book";
import { locationSubtitle, regionFilters, searchLocations, sortByRegion } from "@/lib/locations";

const location = (name: string, region: string) => ({ name, region });

describe("sortByRegion", () => {
  it("sorts by the region name shown, then by location name", () => {
    const sorted = sortByRegion([
      location("Wraithwater", "Empire of Wallisia"),
      location("Centaham", "Jarvonia"),
      location("Salsfirth", "Grand Duchy of Trellin-Erdwise"),
      location("Azurazera", "Jarvonia"),
      location("Blackspell Harbour", "Grand Duchy of Trellin-Erdwise"),
      location("Vastalume", "Syrenthia"),
    ]);

    expect(sorted.map((entry) => entry.name)).toEqual([
      "Blackspell Harbour",
      "Salsfirth",
      "Azurazera",
      "Centaham",
      "Vastalume",
      "Wraithwater",
    ]);
  });

  it("leaves the list it was given unchanged", () => {
    const locations = [location("B", "Jarvonia"), location("A", "Jarvonia")];

    sortByRegion(locations);
    expect(locations.map((entry) => entry.name)).toEqual(["B", "A"]);
  });

  it("returns an empty list for no locations", () => {
    expect(sortByRegion([])).toEqual([]);
  });
});

const service = (name: string): LocationService => ({ id: name, name, icon: "", tier: "advanced", effects: [] });
const page = (
  name: string,
  region: string,
  keywords: string[] = [],
  services: LocationService[] = [],
): LocationPage => ({
  id: name.toLowerCase().replaceAll(" ", "_"),
  name,
  region,
  icon: "",
  keywords,
  activities: [],
  services,
});
const kallaheim = page("Kallaheim", "Jarvonia", ["Snowy"], [service("Frozen Forge"), service("Icy Kitchen")]);
const harbour = page("Blackspell Harbour", "Grand Duchy of Trellin-Erdwise");
const bog = page("Sunless Swamp", "Grand Duchy of Trellin-Erdwise", ["Swampy"], [service("Cursed Sawmill")]);
const pages = [kallaheim, harbour, bog];
const names = (found: LocationPage[]) => found.map((entry) => entry.name);

describe("regionFilters", () => {
  it("offers each region once, A–Z by the name shown", () => {
    expect(regionFilters(pages)).toEqual([
      { id: "Grand Duchy of Trellin-Erdwise", name: "GDTE" },
      { id: "Jarvonia", name: "Jarvonia" },
    ]);
  });
});

describe("searchLocations", () => {
  it.each([
    ["", ["Blackspell Harbour", "Sunless Swamp", "Kallaheim"]],
    ["kalla", ["Kallaheim"]],
    ["snowy", ["Kallaheim"]],
    ["sawmill", ["Sunless Swamp"]],
    ["jarvonia", ["Kallaheim"]],
    ["nowhere", []],
  ])("finds %j: %j", (query, expected) => {
    expect(names(searchLocations(pages, query))).toEqual(expected);
  });

  it("keeps only the region picked", () => {
    expect(names(searchLocations(pages, "", "Grand Duchy of Trellin-Erdwise"))).toEqual([
      "Blackspell Harbour",
      "Sunless Swamp",
    ]);
  });
});

describe("locationSubtitle", () => {
  it.each([
    [kallaheim, "Jarvonia · Snowy · Frozen Forge · Icy Kitchen"],
    [bog, "GDTE · Swampy · Cursed Sawmill"],
    [harbour, "GDTE"],
  ])("sums up %s", (location, expected) => {
    expect(locationSubtitle(location)).toBe(expected);
  });
});
