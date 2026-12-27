import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { buildGearData, type GearItem } from "@walkscape-community/gear-optimizer";
import { RECIPE_BOOK_SCHEMA, buildRecipeBook, type GameData } from "@squire/api/recipe-book";
import exportFixture from "../../../fixtures/character/export.json";
import sample from "../../../fixtures/api/gamedata-sample.json";
import { GearPage } from "@/components/gear/GearPage";
import { CharacterProvider } from "@/contexts/character-context";
import { GameDataProvider } from "@/contexts/game-data-context";
import { GearDataProvider } from "@/contexts/gear-data-context";
import { CHARACTER_STORAGE_KEY, storeCharacter } from "@/lib/character";
import { gearSetCode } from "@/lib/gear-set-code";
import { solveInBackground } from "@/lib/gear-solver";
import type { GearSearch } from "@/lib/gear-search";
import type { GearRequest } from "@/lib/gear-solution";
import { renderWithRouter } from "./render-with-router";

vi.mock("@/lib/gear-set-code", () => ({ gearSetCode: vi.fn(async () => "GEAR-SET-CODE") }));
vi.mock("@/lib/gear-solver", async () => {
  const { solveGear } = await import("@/lib/gear-solution");

  return {
    solveInBackground: vi.fn((request: GearRequest) => ({
      result: Promise.resolve(solveGear(request)),
      cancel: () => {},
    })),
  };
});

const data = sample as unknown as GameData;
const book = { ...buildRecipeBook(data), schema: RECIPE_BOOK_SCHEMA };
const miningGear = (id: string, slot: GearItem["slot"], steps: number): GearItem => ({
  id,
  name: id.replace(/_/g, " "),
  icon: "",
  quality: null,
  isCollectible: false,
  keywords: [],
  gameId: `game-${id}`,
  slot,
  requirements: [],
  stats: [
    {
      stat: "stepsRequired",
      value: steps,
      isPercent: false,
      conditions: [{ type: "mainSkill", opposite: false, requirement: { skill: "mining" } }],
    },
  ],
  tierStats: {},
});
const baseGear = buildGearData(data);
const withGear = (items: GearItem[]) => ({ ...baseGear, items, bannedKeywords: { pickaxe: ["pickaxe"] } });
const pickaxe = { ...miningGear("iron_pickaxe", "tool", -2), keywords: ["pickaxe"] };
let gear = withGear([miningGear("journeyman_handwear", "hands", -3), pickaxe]);

function Harness({ initial }: { initial: GearSearch }) {
  const [search, setSearch] = useState(initial);

  return <GearPage search={search} onSearchChange={setSearch} />;
}

const serveData = async (url: string) => new Response(JSON.stringify(url.includes("/api/gear") ? gear : book));

async function renderPage(initial: GearSearch = {}, fetchData = serveData) {
  vi.stubGlobal("fetch", vi.fn(fetchData));
  await renderWithRouter(
    <GameDataProvider>
      <CharacterProvider>
        <GearDataProvider>
          <Harness initial={initial} />
        </GearDataProvider>
      </CharacterProvider>
    </GameDataProvider>,
  );
}

async function clickCopy() {
  const button = await screen.findByRole("button", { name: /Copy gear set for WalkScape/ });

  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(button);
}

const addCharacter = () =>
  localStorage.setItem(CHARACTER_STORAGE_KEY, storeCharacter(JSON.stringify(exportFixture), new Date()));

beforeEach(() => {
  localStorage.clear();
  gear = withGear([miningGear("journeyman_handwear", "hands", -3), pickaxe]);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const loggedSearches = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([url]) => String(url).endsWith("/api/gear-searches"))
    .map(([, init]) => JSON.parse(String(init?.body)) as Record<string, unknown>);

describe("Gear page search log", () => {
  it("sends one line per finished search, with what was asked and how the search went", async () => {
    addCharacter();
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    await screen.findByText("journeyman handwear");
    await waitFor(() => expect(loggedSearches()).toHaveLength(1));
    const [line] = loggedSearches();

    expect(line).toMatchObject({
      target: "mine_gold_ore",
      kind: "activity",
      location: "crown_of_cinders",
      goals: ["steps"],
      recommended: false,
      withCharacter: true,
      bookVersion: book.version,
      failed: false,
    });
    expect(Object.keys(line!).sort()).toEqual([
      "bookVersion",
      "failed",
      "goals",
      "kind",
      "location",
      "margin",
      "proven",
      "recommended",
      "searchMs",
      "target",
      "withCharacter",
    ]);
  });

  it("sends nothing new when the page comes back to the same search", async () => {
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps,xp" });
    await screen.findByText("journeyman handwear");
    await waitFor(() => expect(loggedSearches()).toHaveLength(1));
    const [first] = loggedSearches();

    cleanup();
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps,xp" });
    await screen.findByText("journeyman handwear");
    expect(first).toMatchObject({ goals: ["steps", "xp"] });
    expect(loggedSearches()).toEqual([]);
  });

  it("sends nothing before the search is set up", async () => {
    await renderPage({ target: "activity:mine_gold_ore" });
    await screen.findByText(/What matters most/);
    expect(loggedSearches()).toEqual([]);
  });

  it("shows the answer even when the log request fails", async () => {
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" }, async (url: string) => {
      if (url.endsWith("/api/gear-searches")) {
        throw new TypeError("Failed to fetch");
      }

      return serveData(url);
    });
    expect(await screen.findByText("journeyman handwear")).toBeDefined();
    expect(screen.getByRole("button", { name: /Copy gear set for WalkScape/ })).toBeDefined();
  });
});

describe("Gear page", () => {
  it("asks what to do and suggests activities and recipes as you type", async () => {
    await renderPage();
    fireEvent.change(await screen.findByPlaceholderText("Search activities, recipes and travel…"), {
      target: { value: "gold" },
    });
    expect(screen.getByRole("button", { name: /Mine gold ore/ })).toBeDefined();
    expect(screen.getByRole("button", { name: /Smelt a gold bar/ })).toBeDefined();
  });

  it("uses the best gear in the game without a character, and says so", async () => {
    await renderPage();
    fireEvent.change(await screen.findByPlaceholderText("Search activities, recipes and travel…"), {
      target: { value: "mine" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Mine gold ore/ }));
    expect(screen.getByText(/^Only at /)).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Change answer: Only at/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Fastest/ }));
    fireEvent.click(screen.getByRole("button", { name: "Find gear" }));
    expect(screen.getByRole("link", { name: "Add your character" }).getAttribute("href")).toBe("/character");
    expect(await screen.findByText("journeyman handwear")).toBeDefined();
    expect((await screen.findByRole("region", { name: "Set stats" })).textContent).toMatch(/[\d,]+Steps/);
    expect(screen.getByRole("button", { name: /Copy gear set for WalkScape/ })).toBeDefined();
  });

  it("puts the copy button right below the gear, before the set stats", async () => {
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    const gear = await screen.findByText("journeyman handwear");
    const copy = await screen.findByRole("button", { name: /Copy gear set for WalkScape/ });
    const stats = screen.getByRole("region", { name: "Set stats" });

    expect(gear.compareDocumentPosition(copy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(copy.compareDocumentPosition(stats) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("travels between two picked locations, without asking where", async () => {
    gear = withGear([
      pickaxe,
      {
        ...miningGear("cape_of_the_trailblazer", "back", -3),
        stats: [
          {
            stat: "workEfficiency",
            value: 0.2,
            isPercent: true,
            conditions: [{ type: "traveling", opposite: false, requirement: {} }],
          },
        ],
      },
    ]);
    await renderPage();
    fireEvent.change(await screen.findByPlaceholderText("Search activities, recipes and travel…"), {
      target: { value: "trav" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Travel/ }));
    expect(screen.getByText("From where?")).toBeDefined();
    fireEvent.change(screen.getByPlaceholderText("Search locations…"), { target: { value: "bilge" } });
    fireEvent.click(screen.getByRole("button", { name: /^Bilgemont Port/ }));
    fireEvent.change(screen.getByPlaceholderText("Search locations…"), { target: { value: "black" } });
    fireEvent.click(screen.getByRole("button", { name: /^Blackspell Harbour/ }));
    expect(screen.getByRole("button", { name: "Change answer: Blackspell Harbour" }).textContent).toMatch(
      /450 base steps/,
    );
    expect(screen.queryByText("Where?")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Fastest/ }));
    fireEvent.click(screen.getByRole("button", { name: "Find gear" }));
    expect(await screen.findByText("cape of the trailblazer")).toBeDefined();
    expect(screen.getByText(/^The whole route takes [\d,]+ steps: 10 travel actions/)).toBeDefined();
  });

  it("chains routes to a place no single route reaches, and names the stops on the way", async () => {
    await renderPage({ target: "travel", from: "bilgemont_port", to: "crown_of_cinders", goals: "steps" });
    expect(
      await screen.findByText(
        /^The whole trip takes [\d,]+ steps over 2 routes, via Blackspell Harbour: 20 travel actions/,
      ),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: "How the steps are worked out" })).toBeNull();
  });

  it("goes back to picking the start when the start changes", async () => {
    await renderPage({ target: "travel", from: "bilgemont_port", to: "blackspell_harbour" });
    fireEvent.click(await screen.findByRole("button", { name: "Change answer: Bilgemont Port" }));
    expect(screen.getByPlaceholderText("Search locations…")).toBeDefined();
    expect(screen.queryByText("To where?")).toBeNull();
  });

  it("asks where when the activity has several locations, with a best-location choice", async () => {
    await renderPage({ target: "recipe:bake_a_bagel" });
    expect(await screen.findByText("Where?")).toBeDefined();
    expect(screen.getByRole("button", { name: "Best location" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /^Blackspell Harbour\W+Grand Duchy/ }));
    expect(screen.getByRole("button", { name: "Change answer: Blackspell Harbour" })).toBeDefined();
  });

  it("names the location it picked for the best location", async () => {
    await renderPage({ target: "recipe:bake_a_bagel", location: "best", goals: "steps" });
    expect(await screen.findByRole("button", { name: /^Change answer: Best location: \S/ })).toBeDefined();
  });

  it("says when the gear search fails instead of working forever", async () => {
    vi.mocked(solveInBackground).mockImplementationOnce(() => ({
      result: Promise.reject(new Error("boom")),
      cancel: () => {},
    }));
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn't work out a gear set");
  });

  it("lists the set's bonuses that depend on the location it picked", async () => {
    const harbour = baseGear.locations.find((location) => location.id === "blackspell_harbour")!;
    const bakersHat: GearItem = {
      ...miningGear("bakers_hat", "head", 0),
      stats: [
        {
          stat: "doubleRewards",
          value: 0.05,
          isPercent: true,
          conditions: [{ type: "realm", opposite: false, requirement: { realm: harbour.realms[0]! } }],
        },
      ],
    };

    gear = withGear([bakersHat]);
    await renderPage({ target: "recipe:bake_a_bagel", location: "blackspell_harbour", goals: "steps" });
    const location = await screen.findByRole("region", { name: "Location" });

    expect(location.textContent).toContain(`Blackspell Harbour ${harbour.region}`);
    expect(location.textContent).toContain("+5%Double rewardsbakers hat");
  });

  it("shows on each location choice the gear bonuses it unlocks", async () => {
    const harbour = baseGear.locations.find((location) => location.id === "blackspell_harbour")!;

    gear = withGear([
      {
        ...miningGear("bakers_hat", "head", 0),
        stats: [
          {
            stat: "doubleAction",
            value: 0.05,
            isPercent: true,
            conditions: [{ type: "realm", opposite: false, requirement: { realm: harbour.realms[0]! } }],
          },
        ],
      },
    ]);
    await renderPage({ target: "recipe:bake_a_bagel" });
    expect(
      await screen.findByRole("button", {
        name: /^Blackspell Harbour\W+Grand Duchy of Trellin-Erdwise\W+\+5% Double action$/,
      }),
    ).toBeDefined();
  });

  it("leaves out the location section when no gear bonus depends on the location", async () => {
    await renderPage({ target: "recipe:bake_a_bagel", location: "best", goals: "steps" });
    await screen.findByRole("region", { name: "Set stats" });
    expect(screen.queryByRole("region", { name: "Location" })).toBeNull();
  });

  it("says when no gear helps", async () => {
    await renderPage({ target: "recipe:bake_a_bagel", location: "best", goals: "steps" });
    expect(await screen.findByText("No gear helps with this.")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Copy gear set for WalkScape/ })).toBeNull();
    expect(screen.getByRole("region", { name: "Set stats" }).textContent).toMatch(/\d+ \(priority\)Steps/);
  });

  it("uses the character's gear without asking", async () => {
    addCharacter();
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    expect(await screen.findByRole("region", { name: "Set stats" })).toBeDefined();
    expect(screen.queryByText("Whose gear?")).toBeNull();
  });

  it("asks for priorities in order, up to three, offering only goals the activity can give", async () => {
    await renderPage({ target: "activity:mine_gold_ore" });
    expect(await screen.findByText("What matters most? Pick up to 3, in order.")).toBeDefined();
    expect(screen.getByRole("button", { name: /^Most chests/ })).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Most bird nests/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Save materials/ })).toBeNull();
    expect((screen.getByRole("button", { name: "Find gear" }) as HTMLButtonElement).disabled).toBe(true);
    for (const goal of ["Most chests", "Fastest", "Most XP", "Most items"]) {
      fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${goal}`) }));
    }

    expect(screen.getByRole("button", { name: /^1\s*Most chests/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /^Most items/ }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Find gear" }));
    expect(screen.getByRole("button", { name: "Change answer: Most chests › Fastest › Most XP" })).toBeDefined();
  });

  it("explains each goal, including that Fastest counts double action", async () => {
    await renderPage({ target: "activity:mine_gold_ore" });
    expect((await screen.findByRole("button", { name: /^Fastest/ })).textContent).toContain("double action");
  });

  it("offers a recommended set of priorities in one tap", async () => {
    await renderPage({ target: "activity:mine_gold_ore" });
    fireEvent.click(await screen.findByRole("button", { name: /Use recommended/ }));
    expect(screen.getByRole("button", { name: "Change answer: Fastest › Most items › Most chests" })).toBeDefined();
  });

  it("offers crafting goals for recipes", async () => {
    await renderPage({ target: "recipe:smelt_a_gold_bar" });
    expect(await screen.findByRole("button", { name: /^Save materials/ })).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Best quality/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Most chests/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Use recommended/ }).textContent).toContain(
      "Fastest › Save materials › Most XP",
    );
  });

  it("shows steps per action even when fewest steps isn't a priority", async () => {
    await renderPage({ target: "activity:mine_gold_ore", goals: "chests" });
    const stats = await screen.findByRole("region", { name: "Set stats" });

    expect(stats.textContent).toMatch(/\d+Steps/);
  });

  it("fills slots that don't change the priority with the recommended next priorities", async () => {
    const luckyRing: GearItem = {
      ...miningGear("lucky_ring", "ring", 0),
      stats: [{ ...miningGear("lucky_ring", "ring", 0).stats[0]!, stat: "chestFind", value: 0.1, isPercent: true }],
    };

    gear = withGear([miningGear("journeyman_handwear", "hands", -3), luckyRing]);
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    expect(await screen.findByRole("link", { name: /Ring 1.*lucky ring/ })).toBeDefined();
    const stats = screen.getByRole("region", { name: "Set stats" });

    expect(stats.textContent).toContain("+20%Chest finding");
    expect(stats.textContent).not.toContain("(priority)Chest finding");
  });

  it("puts steps first in the stats and highlights the priority stats", async () => {
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps,chests" });
    const stats = await screen.findByRole("region", { name: "Set stats" });

    expect(stats.textContent).toMatch(/^Steps[\d,]+ \(priority\)Steps per action/);
    expect(stats.textContent).toMatch(/\+[\d.]+% \(priority\)Chest finding/);
    expect(screen.queryByRole("region", { name: "Summary" })).toBeNull();
  });

  it("shows the set's stats and work efficiency against the max, with a breakdown of the steps", async () => {
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    const stats = await screen.findByRole("region", { name: "Set stats" });

    expect(stats.textContent).toMatch(/Steps per action/);
    expect(stats.textContent).not.toMatch(/Steps after work efficiency/);
    expect(stats.textContent).not.toMatch(/Best in game/);
    fireEvent.click(screen.getByRole("button", { name: "How the steps are worked out" }));
    expect(
      [...screen.getByRole("list", { name: "Steps breakdown" }).querySelectorAll("li")].map(
        (step) => step.querySelector("span")?.textContent,
      ),
    ).toEqual(expect.arrayContaining(["Base steps", "Rounded up"]));
    expect(stats.textContent).toMatch(/\d+(\.\d)?\/\d+(\.\d)?%Work efficiency/);
    expect(stats.textContent).toContain("−5Steps required (flat)");
  });

  it("outlines each gear square in its item's tier", async () => {
    gear = withGear([{ ...miningGear("journeyman_handwear", "hands", -3), quality: "rare" }]);
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    const hands = await screen.findByRole("link", { name: /Hands.*journeyman handwear\W+rare$/ });

    expect(hands.className).toContain("border-teal-400");
  });

  it("shows the game's gear layout, with empty slots left to the player", async () => {
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    expect(await screen.findByRole("link", { name: /Hands.*journeyman handwear$/ })).toBeDefined();
    expect(screen.getAllByText("Player's choice").length).toBeGreaterThan(0);
    expect(screen.getByText("Tool 6")).toBeDefined();
  });

  it("adds the food that helps most next to the gear, linked to its page", async () => {
    const bugBait = miningGear("bug_bait", "tool", -1);

    gear = {
      ...withGear([pickaxe]),
      foods: [{ ...bugBait, stats: bugBait.stats, fineStats: [{ ...bugBait.stats[0]!, value: -2 }] }],
    };
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    const food = await screen.findByRole("link", { name: /^Food · fine.*bug bait\W+fine$/ });

    expect(food.getAttribute("href")).toBe("/items/bug_bait");
    expect(food.className).toContain("border-blue-500");
  });

  it("says when the character's level is too low, and still shows the set", async () => {
    addCharacter();
    await renderPage({ target: "recipe:smelt_a_gold_bar", goals: "steps" });
    expect(
      await screen.findByText("You need Smithing level 15 for this. Here's the set for when you get there."),
    ).toBeDefined();
  });

  it("starts over from the first question", async () => {
    await renderPage({ target: "recipe:bake_a_bagel", location: "best", goals: "steps" });
    fireEvent.click(await screen.findByRole("button", { name: "Start over" }));
    expect(screen.getByPlaceholderText("Search activities, recipes and travel…")).toBeDefined();
    expect(screen.queryByText("Where?")).toBeNull();
    expect(screen.queryByRole("button", { name: "Start over" })).toBeNull();
  });

  it.each([
    ["activity:mine_gold_ore", "Mine gold ore", "/activities/mine_gold_ore"],
    ["recipe:smelt_a_gold_bar", "Smelt a gold bar", "/recipes/smelt_a_gold_bar"],
  ])("links the chosen %s to its page", async (target, name, href) => {
    await renderPage({ target, goals: "steps" });
    expect((await screen.findByRole("link", { name })).getAttribute("href")).toBe(href);
  });

  it("goes back to the question when you tap an answer", async () => {
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    fireEvent.click(await screen.findByRole("button", { name: "Change answer: Mine gold ore" }));
    expect(screen.getByPlaceholderText("Search activities, recipes and travel…")).toBeDefined();
    expect(screen.queryByText(/steps per action/)).toBeNull();
  });

  it("copies the gear set for WalkScape", async () => {
    const writeText = vi.fn(async () => {});

    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    await clickCopy();
    expect((await screen.findByRole("status")).textContent).toBe("Copied");
    expect(screen.getByRole("button", { name: /Copied gear set for WalkScape/ })).toBeDefined();
    expect(writeText).toHaveBeenCalledWith("GEAR-SET-CODE");
  });

  it("says when the browser has no clipboard", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    await clickCopy();
    expect(await screen.findByText(/Couldn't copy/)).toBeDefined();
  });

  it("says when copying fails", async () => {
    vi.stubGlobal("navigator", {
      ...navigator,
      clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("denied"))) },
    });
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    await clickCopy();
    expect(await screen.findByText(/Couldn't copy/)).toBeDefined();
  });

  it("shows a single loading line until both the game data and gear data arrive", async () => {
    await renderPage({}, async (url) => (url.includes("/api/gear") ? new Promise<Response>(() => {}) : serveData(url)));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByText("Loading game data…")).toBeDefined();
    expect(
      screen.getAllByRole("paragraph").filter((paragraph) => paragraph.textContent?.includes("Loading")),
    ).toHaveLength(1);
    expect(screen.queryByPlaceholderText("Search activities, recipes and travel…")).toBeNull();
  });

  it.each([
    ["game data", "/api/recipes", "Failed to load game data (503)"],
    ["gear data", "/api/gear", "Failed to load gear data (503)"],
  ])("shows the %s error while the other is still loading", async (_, failing, message) => {
    await renderPage({}, async (url) =>
      url.includes(failing) ? new Response("", { status: 503 }) : new Promise<Response>(() => {}),
    );
    expect(await screen.findByText(message)).toBeDefined();
    expect(screen.queryByText("Loading game data…")).toBeNull();
  });

  it("shows the gear data error", async () => {
    await renderPage({}, async (url) =>
      url.includes("/api/gear") ? new Response("", { status: 503 }) : serveData(url),
    );
    expect(await screen.findByText("Failed to load gear data (503)")).toBeDefined();
  });

  it("asks where again when the location in the link isn't one of the activity's", async () => {
    await renderPage({ target: "recipe:bake_a_bagel", location: "somewhere_else" });
    expect(await screen.findByRole("button", { name: "Best location" })).toBeDefined();
    expect(screen.queryByText(/steps per action/)).toBeNull();
  });

  it("says so when this browser can't build the code", async () => {
    vi.mocked(gearSetCode).mockRejectedValueOnce(new Error("CompressionStream is not defined"));
    await renderPage({ target: "activity:mine_gold_ore", goals: "steps" });
    expect(await screen.findByText("This browser can't build a gear-set code.")).toBeDefined();
    expect((screen.getByRole("button", { name: /Copy gear set for WalkScape/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
