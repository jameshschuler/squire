import { afterEach, describe, expect, it } from "vitest";
import { cleanup, screen } from "@testing-library/react";
import { PageSwitch } from "@/components/shared/PageSwitch";
import { ACTIVITY_PAGES, ITEM_PAGES } from "@/lib/layout";
import { renderWithRouter } from "./render-with-router";

afterEach(cleanup);

const links = (name: string) =>
  [...screen.getByRole("navigation", { name }).querySelectorAll("a")].map((link) => [
    link.textContent,
    link.getAttribute("href"),
  ]);

describe("PageSwitch", () => {
  it("links to materials, food, loot and chests", async () => {
    await renderWithRouter(<PageSwitch label="Item type" pages={ITEM_PAGES} />);

    expect(links("Item type")).toEqual([
      ["Materials", "/materials"],
      ["Food", "/food"],
      ["Loot", "/loot"],
      ["Chests", "/chests"],
    ]);
  });

  it("links to activities and locations", async () => {
    await renderWithRouter(<PageSwitch label="Activity pages" pages={ACTIVITY_PAGES} />);

    expect(links("Activity pages")).toEqual([
      ["Activities", "/activities"],
      ["Locations", "/locations"],
    ]);
  });
});
