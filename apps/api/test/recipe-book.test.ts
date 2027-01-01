import { describe, expect, it } from "vitest";
import {
  buildRecipeBook,
  recipeBookIcons,
  findItem,
  RECIPE_BOOK_SCHEMA,
  sourceKey,
  lowestSkillLevels,
  findRecipesByOutput,
  findRecipesByMaterial,
  findRecipesByBlueprint,
  searchActivities,
  searchRecipes,
  words,
  type GameData,
  type RecipeBook,
} from "../src/recipe-book/index.js";
import type { ItemDetail, ServiceTier, UnlockedRequirement } from "@walkscape-community/data-api-client";
import foodItems from "../../../fixtures/api/foods.json";
import gearItems from "../../../fixtures/api/gear.json";
import lootItems from "../../../fixtures/api/loot.json";
import sample from "../../../fixtures/api/gamedata-sample.json";

const book = buildRecipeBook(sample as unknown as GameData);
const { recipes } = book;
const byId = (id: string) => recipes.find((recipe) => recipe.id === id);
const ids = (list: { id: string }[]) => list.map((entry) => entry.id);

describe("buildRecipeBook", () => {
  it("stamps the book with its schema version", () => {
    expect(book.schema).toBe(RECIPE_BOOK_SCHEMA);
  });

  it("says when the game data was loaded from WalkScape", () => {
    expect(
      buildRecipeBook({ ...(sample as unknown as GameData), fetchedAt: "2026-11-01T12:00:00.000Z" }).updatedAt,
    ).toBe("2026-11-01T12:00:00.000Z");
  });

  it("sorts recipes by level, lowest first", () => {
    expect(ids(recipes)).toEqual(["smelt_a_gold_bar", "bake_a_bagel", "assemble_dynamite"]);
  });

  it("breaks level ties by the name of the item made, not the recipe name", () => {
    const data = structuredClone(sample) as unknown as GameData;
    const [bagel, bar] = [
      data.recipes.find((recipe) => recipe.id === "bake_a_bagel")!,
      data.recipes.find((recipe) => recipe.id === "smelt_a_gold_bar")!,
    ];

    bar.relatedSkills = bagel.relatedSkills;
    bar.requirements = bagel.requirements;
    bar.name = "Craft a gold bar";
    expect(ids(buildRecipeBook(data).recipes)).toEqual(["bake_a_bagel", "smelt_a_gold_bar", "assemble_dynamite"]);
  });

  it("lists material alternatives in each slot", () => {
    expect(byId("smelt_a_gold_bar")?.materials).toEqual([
      [
        {
          id: "gold_nugget",
          name: "Gold nugget",
          icon: expect.any(String),
          quality: "common",
          isCollectible: false,
          keywords: ["nugget", "light"],
          amount: 7,
        },
        {
          id: "gold_ore",
          name: "Gold ore",
          icon: expect.any(String),
          quality: "common",
          isCollectible: false,
          keywords: ["ore"],
          amount: 2,
        },
      ],
    ]);
  });

  it("gives items their in-game keywords, each once", () => {
    expect(findItem(book, "bagel")?.keywords).toEqual(["food", "sandwich", "agility"]);
  });

  it("pulls skill levels and the service out of requirements", () => {
    const recipe = byId("smelt_a_gold_bar");

    expect(recipe?.skills).toEqual([{ id: "smithing", name: "Smithing", level: 15 }]);
    expect(recipe?.service?.label).toBe("Forge (basic)");
  });

  it("lists locations that have the required service", () => {
    expect(byId("assemble_dynamite")?.service?.locations.length).toBeGreaterThan(0);
  });

  it("names each location's region from its faction", () => {
    const regions = byId("smelt_a_gold_bar")?.service?.locations.map((location) => [location.name, location.region]);

    expect(regions).toContainEqual(["Bilgemont Port", "Grand Duchy of Trellin-Erdwise"]);
  });

  it("falls back to a readable region name for an unknown faction", () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.factions = [];
    const location = buildRecipeBook(data).recipes.find((recipe) => recipe.id === "smelt_a_gold_bar")?.service
      ?.locations[0];

    expect(location?.region).toBe("Grand duchy of trellin erdwise");
  });

  it("labels keyword-list services with their modifiers", () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.recipes[0]!.requirements = [
      {
        type: "service",
        name: "",
        opposite: false,
        requirement: { keywords: ["kitchen", "cursed"], tier: "advanced" },
      },
    ];
    expect(buildRecipeBook(data).recipes.find((recipe) => recipe.id === data.recipes[0]!.id)?.service).toEqual({
      label: "Cursed kitchen (advanced)",
      tier: "advanced",
      locations: [],
    });
  });

  it.each([
    ["crafting", true],
    ["wardrobe", false],
  ] as const)("only lists locations with a crafting service (%s: %s)", (serviceType, listed) => {
    const data = structuredClone(sample) as unknown as GameData;
    const kitchen = data.services.find((service) => service.id === "alight_kitchen_basic")!;

    data.services.push({ ...kitchen, id: "closet_service", serviceType });
    data.locations.push({ ...data.locations[0]!, id: "closet", name: "Closet", serviceList: ["closet_service"] });
    const bagel = buildRecipeBook(data).recipes.find((recipe) => recipe.id === "bake_a_bagel")!;

    expect(bagel.service!.locations.some((location) => location.id === "closet")).toBe(listed);
  });

  describe("service tiers", () => {
    function forgeRecipe(requiredTier: ServiceTier, forges: Record<string, ServiceTier[]>) {
      const data = structuredClone(sample) as unknown as GameData;

      data.services = Object.values(forges)
        .flat()
        .map((tier) => ({
          id: `${tier}_forge`,
          name: `${tier} forge`,
          icon: "",
          smallIcon: "",
          tier,
          serviceType: "crafting",
          keywords: ["forge"],
          relatedSkills: [],
        }));
      data.locations = Object.entries(forges).map(([id, tiers]) => ({
        id,
        name: id,
        icon: "",
        smallIcon: "",
        faction: "jarvonia",
        keywords: [],
        serviceList: tiers.map((tier) => `${tier}_forge`),
      }));
      data.recipes = data.recipes.filter((recipe) => recipe.id === "smelt_a_gold_bar");
      data.recipes[0]!.requirements = [
        { type: "service", name: null, opposite: false, requirement: { serviceKeyword: "forge", tier: requiredTier } },
      ];

      return buildRecipeBook(data).recipes[0]!.service!;
    }

    it.each<[ServiceTier, ServiceTier, string[]]>([
      ["basic", "basic", ["town"]],
      ["advanced", "basic", ["town"]],
      ["advanced", "advanced", ["town"]],
      ["basic", "advanced", []],
    ])("a %s forge for a %s recipe lists %j", (serviceTier, requiredTier, expected) => {
      expect(forgeRecipe(requiredTier, { town: [serviceTier] }).locations.map((location) => location.id)).toEqual(
        expected,
      );
    });

    it("marks each location with the lowest qualifying tier it has", () => {
      const service = forgeRecipe("basic", { both: ["basic", "advanced"], city: ["advanced"] });

      expect(service.locations).toEqual([
        { id: "both", name: "both", region: "Jarvonia", tier: "basic" },
        { id: "city", name: "city", region: "Jarvonia", tier: "advanced" },
      ]);
    });

    it("keeps the label and tier at the recipe's required tier", () => {
      const service = forgeRecipe("basic", { city: ["advanced"] });

      expect(service.label).toBe("Forge (basic)");
      expect(service.tier).toBe("basic");
    });
  });

  it("falls back to a readable name for unknown items", () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.items = [];
    expect(buildRecipeBook(data).recipes.find((recipe) => recipe.id === "smelt_a_gold_bar")?.outputs[0]?.name).toBe(
      "Gold bar",
    );
  });
});

describe("searchRecipes", () => {
  it.each([
    ["recipe name", "gold bar", "smelt_a_gold_bar"],
    ["name prefix", "dynam", "assemble_dynamite"],
    ["output", "bagel", "bake_a_bagel"],
    ["material", "salt", "assemble_dynamite"],
  ])("matches by %s", (_, query, expected) => {
    expect(ids(searchRecipes(recipes, query))).toContain(expected);
  });

  it("returns nothing when a word doesn't match", () => {
    expect(searchRecipes(recipes, "gold nonsense")).toEqual([]);
  });

  it("returns everything for an empty query, filtered by skill", () => {
    expect(ids(searchRecipes(recipes, "  ", { skill: "smithing" }))).toEqual(["smelt_a_gold_bar"]);
  });

  it("orders equally good matches by level", () => {
    expect(ids(searchRecipes(recipes, "a"))).toEqual(["assemble_dynamite", "smelt_a_gold_bar", "bake_a_bagel"]);
  });
});

describe("activities", () => {
  const goldOre = book.activities[0]!;

  function activitiesWith(edit: (data: GameData) => void) {
    const data = structuredClone(sample) as unknown as GameData;

    edit(data);

    return buildRecipeBook(data).activities;
  }

  const needs = (edit: (data: GameData) => void) =>
    activitiesWith(edit)[0]!.needs.map(({ label, level, item }) => ({ label, level, item: item?.id ?? null }));

  it("lists an activity with its level, locations and steps", () => {
    expect(goldOre).toMatchObject({
      id: "mine_gold_ore",
      name: "Mine gold ore",
      icon: "assets/icons/items/materials/ores/gold_ore.png",
      skills: [{ id: "mining", name: "Mining", level: 40 }],
      locations: [{ id: "crown_of_cinders", name: "Crown of Cinders", region: "Wrentmark" }],
      workRequired: 68,
      maxWorkEfficiency: 1.7,
      uses: [],
    });
  });

  it("lists the base XP an action gives each skill", () => {
    expect(goldOre.xp).toEqual([{ id: "mining", name: "Mining", amount: 48 }]);
  });

  it("groups drops by loot type: main loot, then gems, then chests", () => {
    expect(goldOre.drops.map((drop) => [drop.lootType, ids(drop.items)])).toEqual([
      ["main", ["gold_ore"]],
      ["gem", ["rough_wrentmarine", "rough_sun_stone"]],
      ["chestTable", ["mining_chest"]],
    ]);
  });

  it("puts each kind of drop in the same order whatever order the game lists its tables in", () => {
    const [activity] = activitiesWith((data) => {
      data.activities[0]!.tables!.reverse();
    });

    expect(activity!.drops.map((drop) => drop.lootType)).toEqual(["main", "gem", "chestTable"]);
  });

  it("gives every drop its steps each", () => {
    expect(goldOre.drops.map((drop) => [drop.lootType, drop.items.map((item) => item.rate.stepsEach)])).toEqual([
      ["main", [40]],
      ["gem", [4_600, 30_667]],
      ["chestTable", [10_000]],
    ]);
  });

  it("gives every drop its chance per action and its steps at base rate, with no work efficiency", () => {
    const rates = goldOre.drops.flatMap((drop) => drop.items.map((item) => item.rate));

    expect(rates.map((rate) => rate.chance)).toEqual(
      [1, 40 / 4_600, 40 / 30_667, 40 / 10_000].map((chance) => expect.closeTo(chance, 4)),
    );
    expect(rates.map((rate) => rate.baseSteps)).toEqual([68, 7_820, 52_133, 17_000]);
  });

  it("counts every table in an activity's steps each for an item more than one drops", () => {
    const [activity] = activitiesWith((data) => {
      data.activities[0]!.tables!.push({ isPrimary: false, type: [], rollAmount: 1, tables: ["mine_gold_ore"] });
    });

    expect(activity!.drops.map((drop) => [drop.lootType, drop.items[0]!.rate.stepsEach]).slice(0, 2)).toEqual([
      ["main", 20],
      ["secondary", 20],
    ]);
  });

  it("gives a drop whose rate changes with skill level its steps range", () => {
    const [activity] = activitiesWith((data) => {
      const sunStone = data.lootTables[1]!.tableRows![1]!;

      sunStone.minWeightScale = 0.05;
      sunStone.requirementsBonuses = [
        {
          relatedSkill: "mining",
          levelRequirement: 40,
          levelMinScaling: 40,
          levelMaxScaling: 50,
          scalingWeight: 1,
          xpBonus: 0,
        },
      ];
    });
    const gems = activity!.drops.find((drop) => drop.lootType === "gem")!;

    const [wrentmarine, sunStone] = gems.items;

    expect([wrentmarine!.rateRange?.stepsEach, sunStone!.rateRange?.stepsEach]).toEqual([
      { min: Math.round(40 / ((0.01 * 20) / (20 + 3 / 11))), max: 4_600 },
      { min: 30_667, max: Math.round(40 / ((0.01 * 3) / 11 / (20 + 3 / 11))) },
    ]);
    const [gold] = activity!.drops.find((drop) => drop.lootType === "main")!.items;

    expect(gold!.rateRange).toBeNull();
  });

  it("lists an item once per loot type, even when several tables drop it", () => {
    const [activity] = activitiesWith((data) => {
      data.activities[0]!.tables![0]!.tables.push("mine_gold_ore");
    });

    expect(ids(activity!.drops[0]!.items)).toEqual(["gold_ore"]);
  });

  it("leaves out activities that drop nothing", () => {
    const activities = activitiesWith((data) => {
      data.activities.push({ ...data.activities[0]!, id: "travelling", requirements: null, tables: null });
      data.activities.push({ ...data.activities[0]!, id: "emergency_escape", tables: [] });
    });

    expect(ids(activities)).toEqual(["mine_gold_ore"]);
  });

  it("sorts activities by level, then name", () => {
    const activities = activitiesWith((data) => {
      const [mine] = data.activities;

      data.activities.push(
        { ...mine!, id: "pan_for_gold", name: "Pan for gold" },
        { ...mine!, id: "chip_rocks", name: "Chip rocks", requirements: [] },
      );
    });

    expect(ids(activities)).toEqual(["chip_rocks", "mine_gold_ore", "pan_for_gold"]);
  });

  it("names the gear an activity needs", () => {
    expect(
      needs((data) => {
        data.activities[0]!.requirements!.push(
          {
            type: "keywordWithLevelEquipped",
            name: "",
            opposite: false,
            requirement: { keyword: "light_source", skill: "mining", level: 50 },
          },
          {
            type: "distinctKeywordItemsEquipped",
            name: null,
            opposite: false,
            requirement: { quantity: 3, keywords: ["diving_gear"] },
          },
          {
            type: "distinctKeywordItemsEquipped",
            name: null,
            opposite: false,
            requirement: { quantity: 1, keywords: ["weapon", "shield"] },
          },
          { type: "itemEquipped", name: "", opposite: false, requirement: { item: "gold_bar" } },
          { type: "itemAnywhereWithYou", name: "", opposite: false, requirement: { item: "wheat" } },
          { type: "achievementPoint", name: null, opposite: false, requirement: { isPercentage: false, value: 20 } },
          { type: "achievementPoint", name: null, opposite: false, requirement: { isPercentage: true, value: 50 } },
        );
      }),
    ).toEqual([
      { label: "Pickaxe", level: null, item: null },
      { label: "Light source", level: { id: "mining", name: "Mining", level: 50 }, item: null },
      { label: "3 different diving gear items", level: null, item: null },
      { label: "Weapon or shield", level: null, item: null },
      { label: "Gold bar", level: null, item: "gold_bar" },
      { label: "Wheat with you", level: null, item: "wheat" },
      { label: "20 achievement points", level: null, item: null },
      { label: "50% of achievement points", level: null, item: null },
    ]);
  });

  it("turns the gear an activity needs into rules the gear optimizer can check", () => {
    const [activity] = activitiesWith((data) => {
      data.activities[0]!.requirements!.push(
        {
          type: "keywordWithLevelEquipped",
          name: "",
          opposite: false,
          requirement: { keyword: "light_source", skill: "mining", level: 50 },
        },
        {
          type: "distinctKeywordItemsEquipped",
          name: null,
          opposite: false,
          requirement: { quantity: 3, keywords: ["diving_gear"] },
        },
        { type: "itemEquipped", name: "", opposite: false, requirement: { item: "gold_bar" } },
        { type: "itemAnywhereWithYou", name: "", opposite: false, requirement: { item: "wheat" } },
        { type: "keywordEquipped", name: "", opposite: true, requirement: { keyword: "hatchet" } },
      );
    });

    expect(activity!.gearNeeds).toEqual([
      { label: "Pickaxe", keywords: ["pickaxe"], count: 1, level: null, itemId: null },
      {
        label: "Light source (Mining 50)",
        keywords: ["light_source"],
        count: 1,
        level: { skill: "mining", level: 50 },
        itemId: null,
      },
      { label: "3 different diving gear items", keywords: ["diving_gear"], count: 3, level: null, itemId: null },
      { label: "Gold bar", keywords: [], count: 1, level: null, itemId: "gold_bar" },
    ]);
  });

  it("skips requirements a player can't act on: hidden ones, opposites and game history", () => {
    expect(
      needs((data) => {
        data.activities[0]!.requirements = [
          { type: "keywordEquipped", name: "", opposite: true, requirement: { keyword: "light_source" } },
          {
            type: "historyData",
            name: "requirements.singulars.uniques.wraithwaterBankRebuild",
            opposite: false,
            requirement: { category: "actionCompleted", data: "repair_the_bank", value: 1, distinct: false },
          },
        ];
      }),
    ).toEqual([]);
  });

  it("lists the items an activity uses up, with the level a keyword input needs", () => {
    const [activity] = activitiesWith((data) => {
      data.activities[0]!.options = [
        {
          type: "inputActivity",
          inputs: [
            { type: "specific", item: "salt_crystal", quantity: 50, quality: null, isOptional: false },
            {
              type: "keyword",
              keyword: "arrows",
              requirements: [
                {
                  type: "inputKeywordWithLevel",
                  name: "",
                  opposite: false,
                  requirement: { skill: "hunting", level: 30 },
                },
              ],
            },
            { type: "keyword", keyword: "hunting_trap" },
          ],
        },
        { type: "limitedActivity", maxCompletions: 1 },
      ];
    });

    expect(activity!.uses.map(({ label, level, item }) => ({ label, level, item: item?.id ?? null }))).toEqual([
      { label: "50 × Salt crystal", level: null, item: "salt_crystal" },
      { label: "Arrows", level: { id: "hunting", name: "Hunting", level: 30 }, item: null },
      { label: "Hunting trap", level: null, item: null },
    ]);
  });
});

describe("searchActivities", () => {
  const activities = buildRecipeBook(
    (() => {
      const data = structuredClone(sample) as unknown as GameData;
      const [mine] = data.activities;

      data.activities.push({
        ...mine!,
        id: "gold_panning",
        name: "Gold panning",
        relatedSkillsList: ["fishing"],
        requirements: [],
        tables: [{ isPrimary: true, type: [], rollAmount: 1, tables: ["wrentmark_gem_table"] }],
      });

      return data;
    })(),
  ).activities;

  it.each([
    ["activity name", "mine gold", ["mine_gold_ore"]],
    ["name prefix", "pann", ["gold_panning"]],
    ["drop", "wrentmarine", ["gold_panning", "mine_gold_ore"]],
    ["name before drop", "gold", ["gold_panning", "mine_gold_ore"]],
  ])("matches by %s", (_, query, expected) => {
    expect(ids(searchActivities(activities, query))).toEqual(expected);
  });

  it("returns nothing when a word doesn't match", () => {
    expect(searchActivities(activities, "gold nonsense")).toEqual([]);
  });

  it("returns everything for an empty query, filtered by skill", () => {
    expect(ids(searchActivities(activities, "", { skill: "mining" }))).toEqual(["mine_gold_ore"]);
  });
});

describe("findRecipesByOutput / findRecipesByMaterial", () => {
  it("finds recipes that make or use an item", () => {
    expect(ids(findRecipesByOutput(recipes, "gold_bar"))).toEqual(["smelt_a_gold_bar"]);
    expect(ids(findRecipesByMaterial(recipes, "salt_crystal"))).toEqual(["assemble_dynamite"]);
    expect(findRecipesByMaterial(recipes, "unknown")).toEqual([]);
  });
});

describe("locations", () => {
  const template = sample.pets[0]!.levels[1]!.attributes[0]!;
  const location = (from: RecipeBook, id: string) => from.locations.find((entry) => entry.id === id)!;

  function withKitchenBonus(): RecipeBook {
    const data = structuredClone(sample) as unknown as GameData;
    const kitchen = data.services.find((service) => service.id === "alight_kitchen_basic")!;

    kitchen.attributes = [
      {
        ...template,
        statText: "Bonus experience",
        requirements: [{ type: "mainSkill", name: "", opposite: false, requirement: { skill: "cooking" } }],
        stats: [{ ...template.stats[0]!, value: 0.1 }],
      },
    ] as never;

    return buildRecipeBook(data);
  }

  it("lists every location A–Z with its region, keywords and the activities done there", () => {
    expect(book.locations.map((entry) => entry.id)).toEqual([
      "azurazera",
      "bilgemont_port",
      "blackspell_harbour",
      "crown_of_cinders",
    ]);
    expect(location(book, "crown_of_cinders")).toMatchObject({
      name: "Crown of Cinders",
      keywords: ["Desert"],
      activities: [{ id: "mine_gold_ore", name: expect.any(String), skills: expect.any(Array) }],
      services: [],
    });
  });

  it("lists the crafting services there that give a bonus, with the bonus", () => {
    expect(location(withKitchenBonus(), "azurazera").services).toEqual([
      {
        id: "alight_kitchen_basic",
        name: "Alight Kitchen (Basic)",
        icon: "assets/icons/services/kitchen.png",
        tier: "basic",
        effects: [{ condition: "While doing Cooking", stat: "Bonus experience", normal: "+10%", fine: null }],
      },
    ]);
  });

  it("leaves out services without a bonus and services the game data doesn't list", () => {
    const withBonus = withKitchenBonus();

    expect(location(withBonus, "bilgemont_port").services).toEqual([]);
    expect(location(withBonus, "blackspell_harbour").services).toEqual([]);
  });
});

describe("routes", () => {
  it("lists routes by name with their distance and both stops", () => {
    expect(book.routes.map((route) => route.id)).toEqual([
      "bilgemont_port-to-blackspell_harbour",
      "blackspell_harbour-to-crown_of_cinders",
    ]);
    expect(book.routes[0]).toEqual({
      id: "bilgemont_port-to-blackspell_harbour",
      name: "Bilgemont Port to Blackspell Harbour",
      icon: "",
      skill: { id: "agility", name: "Agility", level: null },
      distance: 450,
      locations: [
        { id: "bilgemont_port", name: "Bilgemont Port", region: expect.any(String) },
        { id: "blackspell_harbour", name: "Blackspell Harbour", region: expect.any(String) },
      ],
    });
  });

  it("uses the Agility skill's name and icon when the game lists it", () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.skills.push({
      ...data.skills[0]!,
      id: "agility",
      name: "Agility",
      iconBig: "assets/icons/skills/agility.png",
    });
    const [route] = buildRecipeBook(data).routes;

    expect(route).toMatchObject({ icon: "assets/icons/skills/agility.png", skill: { name: "Agility" } });
    expect(recipeBookIcons(buildRecipeBook(data))).toContain("assets/icons/skills/agility.png");
  });

  it("skips a route to a location the game doesn't list", () => {
    expect(book.routes.map((route) => route.id)).not.toContain("azurazera-to-lost_island");
  });
});

describe("blueprints", () => {
  const unlocked = (data: string, opposite = false): UnlockedRequirement => ({
    type: "unlocked",
    name: "",
    opposite,
    requirement: { data },
  });

  function withBlueprints(...requirements: UnlockedRequirement[]): RecipeBook {
    const data = structuredClone(sample) as unknown as GameData;

    for (const [id, name] of [
      ["bagel_blueprint", "Bagel blueprint"],
      ["oven_plans", "Oven plans"],
    ]) {
      data.items.push({
        ...data.items[0]!,
        id,
        name,
        icon: "assets/icons/items/consumables/blueprint_consumable.png",
        type: "blueprint",
      } as GameData["items"][number]);
    }

    data.recipes.find((recipe) => recipe.id === "bake_a_bagel")!.visibilityRequirements = requirements;
    data.rewards[0]!.rewardItems[0]!.id = "bagel_blueprint";

    return buildRecipeBook(data);
  }

  const bagelBlueprints = (unlockedBook: RecipeBook) =>
    ids(unlockedBook.recipes.find((recipe) => recipe.id === "bake_a_bagel")!.blueprints);

  it("names the blueprint that unlocks a recipe", () => {
    const bagel = withBlueprints(unlocked("bagel_blueprint")).recipes.find((recipe) => recipe.id === "bake_a_bagel");

    expect(bagel?.blueprints).toMatchObject([{ id: "bagel_blueprint", name: "Bagel blueprint" }]);
  });

  it("names every blueprint a recipe needs", () => {
    expect(bagelBlueprints(withBlueprints(unlocked("bagel_blueprint"), unlocked("oven_plans")))).toEqual([
      "bagel_blueprint",
      "oven_plans",
    ]);
  });

  it("has no blueprints for a recipe that's always unlocked", () => {
    expect(byId("smelt_a_gold_bar")?.blueprints).toEqual([]);
  });

  it("skips a recipe shown only until something is unlocked", () => {
    expect(bagelBlueprints(withBlueprints(unlocked("bagel_blueprint", true)))).toEqual([]);
  });

  it("skips an unlock that names an item the game doesn't have", () => {
    const unlockedBook = withBlueprints(unlocked("lost_blueprint"));

    expect(bagelBlueprints(unlockedBook)).toEqual([]);
    expect(findItem(unlockedBook, "lost_blueprint")).toBeUndefined();
  });

  it("finds the recipes a blueprint unlocks", () => {
    const unlockedBook = withBlueprints(unlocked("bagel_blueprint"));

    expect(ids(findRecipesByBlueprint(unlockedBook.recipes, "bagel_blueprint"))).toEqual(["bake_a_bagel"]);
    expect(findRecipesByBlueprint(unlockedBook.recipes, "gold_bar")).toEqual([]);
  });

  it("gives a blueprint an item page with where to get it", () => {
    const unlockedBook = withBlueprints(unlocked("bagel_blueprint"));

    expect(findItem(unlockedBook, "bagel_blueprint")).toMatchObject({ name: "Bagel blueprint", effects: null });
    expect(unlockedBook.sources.bagel_blueprint?.map((source) => source.kind)).toEqual(["reward"]);
    expect(recipeBookIcons(unlockedBook)).toContain("assets/icons/items/consumables/blueprint_consumable.png");
  });
});

describe("chests", () => {
  const [mining] = book.chests;

  it("lists every item that opens, with its kind and rolls per open", () => {
    expect(book.chests.map(({ id, kind, rolls }) => ({ id, kind, rolls }))).toEqual([
      { id: "mining_chest", kind: "skilling", rolls: 4 },
    ]);
  });

  it("groups drops by tier, main loot first, leaving out empty tiers", () => {
    expect(mining?.tiers.map((tier) => tier.tier)).toEqual([
      "main",
      "money",
      "common",
      "uncommon",
      "rare",
      "epic",
      "legendary",
    ]);
  });

  it("gives each drop its chance per open and amount range, most likely first", () => {
    const [first, ...rest] = mining!.tiers[0]!.items;

    expect(first).toMatchObject({ id: "copper_ore", name: "Copper ore", amount: { min: 5, max: 14 } });
    expect(first!.chance).toBeCloseTo(1 - (1 - (0.5 * 9) / 61) ** 4, 3);
    expect(rest.every((drop) => drop.chance <= first!.chance)).toBe(true);
  });

  it("puts coins in one place, whichever tiers hold them", () => {
    expect(mining?.coins).toMatchObject({ amount: { min: 10, max: 100 } });
    expect(mining?.tiers.flatMap((tier) => tier.items).some((drop) => drop.name === "")).toBe(false);
  });

  it("names the kind from the chest's keywords", () => {
    const data = structuredClone(sample) as unknown as GameData;
    const chest = data.items.find((item) => item.id === "mining_chest")!;

    chest.keywords = ["chest", "regional_chest"];
    expect(buildRecipeBook(data).chests[0]?.kind).toBe("regional");
    chest.keywords = ["chest"];
    expect(buildRecipeBook(data).chests[0]?.kind).toBe("other");
  });

  it("gives items that only come from a chest an item page", () => {
    expect(findItem(book, "shovel_axe")).toMatchObject({ id: "shovel_axe" });
    expect(book.sources.shovel_axe?.map((source) => source.kind)).toEqual(["chest"]);
  });

  it("gives a chest that no activity drops its own item page", () => {
    expect(findItem({ ...book, activities: [] }, "mining_chest")).toMatchObject({
      id: "mining_chest",
      name: "Mining chest",
      effects: null,
    });
  });

  it("counts a roll for each table a chest rolls on", () => {
    const data = structuredClone(sample) as unknown as GameData;
    const ref = data.items.find((item) => item.id === "mining_chest")!.tables![0]!;

    ref.tables = [...ref.tables, ...ref.tables];
    expect(buildRecipeBook(data).chests[0]?.rolls).toBe(8);
  });
});

describe("pets", () => {
  it("gives each pet its description, adult icon and effects per level", () => {
    expect(book.pets).toEqual([
      {
        id: "mummy",
        name: "Mummy",
        description: "An unruffled mummy, may look dressed in rags, but knows all best ways to make them last.",
        icon: "assets/icons/pets/mummy/adult_basic_mummy_static.png",
        egg: null,
        levels: [
          {
            level: 1,
            stage: "juvenile",
            effects: [
              { condition: "While doing tailoring", stat: "Chest finding", normal: "+2%", fine: null },
              { condition: "While doing tailoring", stat: "Work efficiency", normal: "+2%", fine: null },
            ],
          },
          expect.objectContaining({ level: 4, stage: "adult" }),
        ],
      },
    ]);
  });

  it("links a pet to its egg when the egg has an item page", () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.items.push({ ...data.items[0]!, id: "mummy_egg", name: "Mummy egg", type: "egg" } as ItemDetail);
    data.lootTables[1]!.tableRows![1]!.rowItemID = "mummy_egg";

    expect(buildRecipeBook(data).pets[0]!.egg).toMatchObject({ id: "mummy_egg", name: "Mummy egg" });
  });

  it("finds the egg by the name the pet gives it, whatever the item's id", () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.items.push({ ...data.items[0]!, id: "egg_of_the_mummy", name: "Mummy egg", type: "egg" } as ItemDetail);
    data.lootTables[1]!.tableRows![1]!.rowItemID = "egg_of_the_mummy";

    expect(buildRecipeBook(data).pets[0]!.egg?.id).toBe("egg_of_the_mummy");
  });

  it("leaves out an egg nothing drops, sells or makes, since it has no page", () => {
    const data = structuredClone(sample) as unknown as GameData;

    data.items.push({ ...data.items[0]!, id: "mummy_egg", name: "Mummy egg", type: "egg" } as ItemDetail);

    expect(buildRecipeBook(data).pets[0]!.egg).toBeNull();
  });
});

describe("recipeBookIcons", () => {
  it("lists every recipe, material, output, activity, drop, source, pet and location icon once", () => {
    const icons = recipeBookIcons(book);
    const expected = [
      ...recipes.flatMap((recipe) => [
        recipe.icon,
        ...recipe.outputs.map((output) => output.icon),
        ...recipe.materials.flat().map((material) => material.icon),
      ]),
      ...book.activities.flatMap((activity) => [
        activity.icon,
        ...activity.drops.flatMap((drop) => drop.items.map((item) => item.icon)),
      ]),
      ...Object.values(book.sources)
        .flat()
        .map((source) => source.icon),
      ...book.pets.map((pet) => pet.icon),
      ...book.locations.map((location) => location.icon),
    ];

    expect(new Set(icons)).toEqual(new Set(expected.filter(Boolean)));
    expect(icons).toHaveLength(new Set(icons).size);
    expect(icons).toContain(book.sources.gold_ore![0]!.icon);
  });

  it("includes the icons of items an activity needs or uses", () => {
    const data = structuredClone(sample) as unknown as GameData;
    const wheat = data.items.find((item) => item.id === "wheat")!;

    wheat.icon = "assets/icons/wheat-only-needed.png";
    data.activities[0]!.requirements!.push({
      type: "itemEquipped",
      name: "",
      opposite: false,
      requirement: { item: "wheat" },
    });
    expect(recipeBookIcons(buildRecipeBook(data))).toContain("assets/icons/wheat-only-needed.png");
  });

  it("skips items without an icon", () => {
    const [recipe] = recipes;

    expect(
      recipeBookIcons({
        schema: RECIPE_BOOK_SCHEMA,
        version: "v",
        updatedAt: "2026-11-01T12:00:00.000Z",
        recipes: [{ ...recipe!, icon: "", outputs: [], materials: [] }],
        activities: [],
        pets: [],
        chests: [],
        foods: [],
        loot: [],
        gear: [],
        routes: [],
        locations: [],
        sources: {},
      }),
    ).toEqual([]);
  });
});

describe("sources", () => {
  function withActivity(edit: (data: GameData) => void) {
    const data = structuredClone(sample) as unknown as GameData;

    edit(data);

    return buildRecipeBook(data).sources;
  }

  it("lists the activity that drops a material, with its level and locations", () => {
    expect(book.sources.gold_ore).toEqual([
      {
        kind: "activity",
        id: "mine_gold_ore",
        name: "Mine gold ore",
        icon: expect.any(String),
        skills: [{ id: "mining", name: "Mining", level: 40 }],
        lootType: "main",
        locations: [{ id: "crown_of_cinders", name: "Crown of Cinders", region: "Wrentmark" }],
        rate: { chance: 1, stepsEach: 40, baseSteps: 68 },
        rateRange: null,
      },
    ]);
  });

  it("gives a source its steps each: average steps per item at max work efficiency", () => {
    const sources = withActivity((data) => {
      data.items.push({ ...data.items[0]!, id: "rough_sun_stone", type: "collectible" } as ItemDetail);
    });

    expect(sources.rough_sun_stone).toMatchObject([
      { id: "mine_gold_ore", rate: { stepsEach: Math.round(40 / (0.01 * (3 / 23))) } },
    ]);
  });

  it("rounds steps per action up before working out steps each", () => {
    const sources = withActivity((data) => {
      data.items.push({ ...data.items[0]!, id: "rough_sun_stone", type: "collectible" } as ItemDetail);
      data.activities[0]!.maxWorkEfficiency = 1.6;
    });

    expect(sources.rough_sun_stone).toMatchObject([{ rate: { stepsEach: Math.round(43 / (0.01 * (3 / 23))) } }]);
  });

  it("has no steps each for an activity without max work efficiency", () => {
    const sources = withActivity((data) => {
      data.items.push({ ...data.items[0]!, id: "rough_sun_stone", type: "collectible" } as ItemDetail);
      data.activities[0]!.maxWorkEfficiency = null;
    });

    expect(sources.rough_sun_stone).toMatchObject([{ rate: { stepsEach: null, baseSteps: expect.any(Number) } }]);
  });

  it("has no entry for a material nothing drops", () => {
    expect(book.sources.salt_crystal).toBeUndefined();
  });

  it("covers items only an activity drops", () => {
    expect(book.sources.rough_sun_stone?.map((source) => source.id)).toEqual(["mine_gold_ore"]);
  });

  it("leaves out items nothing in the book links to", () => {
    const sources = withActivity((data) => {
      data.activities = [];
    });

    expect(sources.rough_sun_stone).toBeUndefined();
  });

  it("labels drops from special tables and secondary rolls, main loot first", () => {
    const sources = withActivity((data) => {
      const [main, gem] = data.lootTables;

      gem!.tableRows![0]!.rowItemID = "gold_ore";
      data.activities[0]!.tables!.push({ isPrimary: false, type: [], rollAmount: 1, tables: [main!.id] });
    });

    expect(sources.gold_ore?.map((source) => (source.kind === "activity" ? source.lootType : source.kind))).toEqual([
      "main",
      "secondary",
      "gem",
    ]);
  });

  it("finds items in sub-tables", () => {
    const sources = withActivity((data) => {
      const main = data.lootTables[0]!;

      main.subTables = [{ type: "uncommon", weight: 1, tableRows: main.tableRows }];
      main.tableRows = [];
    });

    expect(sources.gold_ore).toHaveLength(1);
  });

  it("lists an activity once per loot type, even if several tables drop the item", () => {
    const sources = withActivity((data) => {
      data.activities[0]!.tables![0]!.tables.push(data.lootTables[0]!.id);
    });

    expect(sources.gold_ore).toHaveLength(1);
  });

  it("handles an activity without requirements or loot tables", () => {
    const sources = withActivity((data) => {
      data.activities.push({ ...data.activities[0]!, id: "travelling", requirements: null, tables: null });
      data.activities[0]!.requirements = null;
    });

    expect(sources.gold_ore?.[0]).toMatchObject({ skills: [{ id: "mining", name: "Mining", level: null }] });
  });

  it("lists a chest that contains the material, with the levels of the activities that drop the chest", () => {
    const sources = withActivity((data) => {
      data.lootTables.find((lootTable) => lootTable.id === "mining_chest_table")!.tableRows![0]!.rowItemID =
        "salt_crystal";
    });

    expect(sources.salt_crystal).toEqual([
      {
        kind: "chest",
        id: "mining_chest",
        name: "Mining chest",
        icon: expect.any(String),
        skills: [{ id: "mining", name: "Mining", level: 40 }],
      },
    ]);
  });

  it("lists a shop that sells the material, with its location when a location has the shop", () => {
    const sources = withActivity((data) => {
      data.shops[0]!.soldItems.push("salt_crystal");
      data.locations[0]!.buildingList = [data.shops[0]!.id];
    });

    expect(sources.salt_crystal).toEqual([
      {
        kind: "shop",
        id: "granfiddich_tool_stall",
        name: "granfiddich tool stall",
        icon: "",
        locations: [{ id: "azurazera", name: "Azurazera", region: "Jarvonia" }],
      },
    ]);
  });

  it("orders activities first, then shops, then chests", () => {
    const sources = withActivity((data) => {
      data.lootTables.find((lootTable) => lootTable.id === "mining_chest_table")!.tableRows![0]!.rowItemID = "gold_ore";
      data.shops[0]!.soldItems.push("gold_ore");
    });

    expect(sources.gold_ore?.map((source) => source.kind)).toEqual(["activity", "shop", "chest"]);
  });

  it("sorts chests no activity drops after the others, by name", () => {
    const sources = withActivity((data) => {
      const chest = data.items.find((item) => item.id === "mining_chest")!;

      data.items.push(
        { ...chest, id: "chest_of_zeta", name: "Chest of Zeta" },
        { ...chest, id: "chest_of_alpha", name: "Chest of Alpha" },
      );
      data.lootTables.find((lootTable) => lootTable.id === "mining_chest_table")!.tableRows![0]!.rowItemID =
        "salt_crystal";
    });

    expect(sources.salt_crystal?.map((source) => source.name)).toEqual([
      "Mining chest",
      "Chest of Alpha",
      "Chest of Zeta",
    ]);
  });

  it("gives an activity with no location an empty location list", () => {
    const sources = withActivity((data) => {
      data.locations = data.locations.filter((location) => !location.activityList?.length);
    });

    expect(sources.gold_ore?.[0]).toMatchObject({ locations: [] });
  });
});

describe("findItem", () => {
  it.each([
    ["an output", "gold_bar", "Gold bar"],
    ["a material", "salt_crystal", "Salt crystal"],
    ["a material alternative", "gold_ore", "Gold ore"],
  ])("finds %s", (_, id, name) => {
    expect(findItem(book, id)).toEqual({
      id,
      name,
      icon: expect.any(String),
      quality: "common",
      isCollectible: false,
      keywords: expect.any(Array),
      effects: null,
    });
  });

  it.each([
    ["an activity drop", "rough_sun_stone", "Rough sun stone"],
    ["a chest an activity drops", "mining_chest", "Mining chest"],
  ])("finds %s no recipe or list mentions", (_, id, name) => {
    expect(findItem(book, id)).toMatchObject({ id, name, effects: null });
  });

  it("returns undefined for an item that isn't in any recipe or the food list", () => {
    expect(findItem(book, "unknown")).toBeUndefined();
  });
});

describe("sourceKey", () => {
  it("tells apart an activity's loot types, and other kinds by id", () => {
    const activity = book.sources.gold_ore![0]!;

    expect(sourceKey(activity)).toBe("activity:mine_gold_ore:main");
    expect(sourceKey({ ...activity, lootType: "gem" } as typeof activity)).toBe("activity:mine_gold_ore:gem");
    expect(sourceKey({ kind: "shop", id: "stall", name: "stall", icon: "", locations: [] })).toBe("shop:stall");
  });
});

describe("lowestSkillLevels", () => {
  it("keeps the lowest level per skill, lowest first", () => {
    expect(
      lowestSkillLevels([
        { id: "mining", name: "Mining", level: 40 },
        { id: "mining", name: "Mining", level: 20 },
        { id: "foraging", name: "Foraging", level: 5 },
      ]),
    ).toEqual([
      { id: "foraging", name: "Foraging", level: 5 },
      { id: "mining", name: "Mining", level: 20 },
    ]);
  });

  it("returns nothing for no skills", () => {
    expect(lowestSkillLevels([])).toEqual([]);
  });
});

describe("words", () => {
  it.each([
    ["Smelt a gold bar", ["smelt", "a", "gold", "bar"]],
    ["Pâté en croûte", ["pate", "en", "croute"]],
    ["fish-bone, (cooked)!", ["fish", "bone", "cooked"]],
    ["", []],
    ["  --  ", []],
  ])("splits %j", (text, expected) => {
    expect(words(text)).toEqual(expected);
  });
});

describe("foods", () => {
  const data = structuredClone(sample) as unknown as GameData;
  const known = new Set(data.items.map((item) => item.id));

  data.items.push(...(foodItems as unknown as ItemDetail[]).filter((food) => !known.has(food.id)));
  const withFoods = buildRecipeBook(data);

  it("lists every food in the game data A–Z, including ones no recipe uses", () => {
    const names = withFoods.foods.map((food) => food.name);

    expect(names).toContain("Dried fruit");
    expect(names).toEqual([...names].sort((left, right) => left.localeCompare(right)));
    expect(withFoods.foods.every((food) => food.effects)).toBe(true);
  });

  it("finds a food no recipe mentions", () => {
    expect(findItem(withFoods, "dried_fruit")?.effects?.steps).toBe(5000);
  });

  it("includes food icons in the icons to prefetch", () => {
    const driedFruit = withFoods.foods.find((food) => food.id === "dried_fruit")!;

    expect(recipeBookIcons(withFoods)).toContain(driedFruit.icon);
  });
});

describe("loot", () => {
  const data = structuredClone(sample) as unknown as GameData;

  data.items.push(...(lootItems as unknown as ItemDetail[]));
  const withLoot = buildRecipeBook(data);

  it("lists loot items with effects, A–Z", () => {
    expect(withLoot.loot.map((lootItem) => lootItem.name)).toEqual([
      "Absorbing amulet",
      "Adjustable wrench",
      "Birch skis",
      "Bogwood boots",
    ]);
  });

  it("leaves out loot items a recipe makes", () => {
    const crafted = structuredClone(data);

    crafted.recipes[0]!.itemRewards = { birch_skis: 1 };
    expect(buildRecipeBook(crafted).loot.map((lootItem) => lootItem.name)).not.toContain("Birch skis");
  });

  it("keeps each item's tier", () => {
    expect(withLoot.loot.map((lootItem) => lootItem.quality)).toEqual(["epic", "rare", "common", "uncommon"]);
  });

  it("has no tier for an item missing from the game data", () => {
    const missing = structuredClone(data);

    missing.recipes[0]!.itemRewards = { not_in_game_data: 1 };
    const output = buildRecipeBook(missing).recipes[0]!.outputs[0]!;

    expect(output.quality).toBeNull();
  });

  it("lists an achievement points reward as a source, without its threshold", () => {
    expect(withLoot.sources.absorbing_amulet).toEqual([
      { kind: "reward", id: "achievementPoints", name: "Achievement points reward", icon: "" },
    ]);
  });

  it("lists an achievement as a source, after the activities that drop the item", () => {
    const rewarded = structuredClone(data);

    rewarded.achievements[0]!.itemRewards[0]!.id = "gold_ore";
    const sources = buildRecipeBook(rewarded).sources.gold_ore!;

    expect(sources.at(0)?.kind).toBe("activity");
    expect(sources.at(-1)).toEqual({
      kind: "achievement",
      id: "my_back_hurts",
      name: "My Back Hurts",
      icon: "",
    });
  });

  it("names faction reputation rewards, once per item however many levels give it", () => {
    const rewarded = structuredClone(data);
    const level = rewarded.rewards[0]!;

    level.rewardItems[0]!.id = "salt_crystal";
    rewarded.rewards.push({ ...structuredClone(level), id: "reward_progress-jarvonia_lvl_4" });
    expect(buildRecipeBook(rewarded).sources.salt_crystal?.map((source) => source.name)).toEqual([
      "Faction reputation reward",
    ]);
  });

  it("skips rewards that aren't items", () => {
    const rewarded = structuredClone(data);

    rewarded.rewards[0]!.rewardItems[0]! = {
      ...rewarded.rewards[0]!.rewardItems[0]!,
      type: "pfpOption",
      id: "salt_crystal",
    };
    expect(buildRecipeBook(rewarded).sources.salt_crystal).toBeUndefined();
  });

  it("lists collectibles with the loot", () => {
    const withCollectible = structuredClone(data);

    withCollectible.items.push(...(gearItems as unknown as ItemDetail[]));
    const names = buildRecipeBook(withCollectible).loot.map((lootItem) => lootItem.name);

    expect(names).toContain("Ancient ankh");
    expect(names).toContain("99-year-old wine");
    expect(names).not.toContain("Steel hatchet");
    expect(
      buildRecipeBook(withCollectible).loot.find((lootItem) => lootItem.id === "ancient_ankh")?.isCollectible,
    ).toBe(true);
  });

  it("keeps a collectible with the loot even when a recipe makes it", () => {
    const crafted = structuredClone(data);

    crafted.items.push(...(gearItems as unknown as ItemDetail[]));
    crafted.recipes[0]!.itemRewards = { ancient_ankh: 1 };
    expect(buildRecipeBook(crafted).loot.map((lootItem) => lootItem.id)).toContain("ancient_ankh");
  });

  it("finds a loot item no recipe mentions", () => {
    expect(findItem(withLoot, "adjustable_wrench")?.name).toBe("Adjustable wrench");
  });
});

describe("crafted gear", () => {
  const data = structuredClone(sample) as unknown as GameData;

  data.items.push(...(gearItems as unknown as ItemDetail[]));
  data.recipes[0]!.itemRewards = { steel_hatchet: 1 };
  const withGear = buildRecipeBook(data);

  it("lists crafted items with effects once, in the gear list", () => {
    expect(withGear.gear.map((gearItem) => gearItem.id)).toEqual(["steel_hatchet"]);
  });

  it("finds a crafted item with its tier effects", () => {
    expect(findItem(withGear, "steel_hatchet")?.effects?.tiers).toHaveLength(5);
  });

  it("keeps effects off recipe outputs and materials", () => {
    const items = withGear.recipes.flatMap((recipe) => [...recipe.outputs, ...recipe.materials.flat()]);

    expect(items.some((item) => "effects" in item)).toBe(false);
  });

  it("keeps the effects of a loot item a recipe makes", () => {
    const crafted = structuredClone(data);

    crafted.items.push(...(lootItems as unknown as ItemDetail[]));
    crafted.recipes[1]!.itemRewards = { adjustable_wrench: 1 };
    const book = buildRecipeBook(crafted);

    expect(book.loot.map((lootItem) => lootItem.id)).not.toContain("adjustable_wrench");
    expect(findItem(book, "adjustable_wrench")?.effects?.effects[0]?.stat).toBe("Work efficiency");
  });

  it("gives recipe-only items no effects", () => {
    expect(findItem(withGear, "gold_ore")?.effects).toBeNull();
  });
});
