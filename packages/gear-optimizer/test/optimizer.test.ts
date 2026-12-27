import { describe, expect, it } from "vitest";
import { stepsPerAction } from "../src/steps.js";
import tailoringGear from "../../../fixtures/gear/tailoring.json";
import type { GearType } from "@walkscape-community/data-api-client";
import type { Character } from "../src/character.js";
import type { GearNeed } from "../src/game-data.js";
import {
  BEST_IN_GAME,
  optimizeGear,
  type FoodView,
  type GearCondition,
  type GearData,
  type GearItem,
  type GearStat,
  type OptimizeTarget,
  type PlayerProfile,
  type GoalId,
  type Score,
  compareScores,
  goalScorer,
  marginHolds,
  gearBonusesByLocation,
  locationBonuses,
  setStats,
  setStatsBySource,
} from "../src/index.js";

const stat = (stat: GearStat["stat"], value: number, isPercent: boolean, ...conditions: GearCondition[]): GearStat => ({
  stat,
  value,
  isPercent,
  conditions,
});
const efficiency = (value: number, ...conditions: GearCondition[]) =>
  stat("workEfficiency", value, true, ...conditions);
const flatSteps = (value: number, ...conditions: GearCondition[]) => stat("stepsRequired", value, false, ...conditions);
const doubleAction = (value: number) => stat("doubleAction", value, true);
const food = (id: string, stats: GearStat[], fineStats: GearStat[] | null = null): FoodView => ({
  id,
  name: id,
  icon: "",
  quality: null,
  isCollectible: false,
  keywords: [],
  stats,
  fineStats,
});
const mainSkill = (skill: string): GearCondition => ({ type: "mainSkill", opposite: false, requirement: { skill } });

function item(id: string, slot: GearType, stats: GearStat[], extra: Partial<GearItem> = {}): GearItem {
  return {
    id,
    name: id,
    icon: "",
    quality: null,
    isCollectible: false,
    keywords: [],
    gameId: null,
    slot,
    requirements: [],
    stats,
    tierStats: {},
    ...extra,
  };
}

function gearData(items: GearItem[], extra: Partial<GearData> = {}): GearData {
  return {
    schema: 1,
    version: "v1",
    items,
    pets: [],
    foods: [],
    bannedKeywords: {},
    skills: [
      { id: "mining", name: "Mining", type: "gathering" },
      { id: "cooking", name: "Cooking", type: "artisan" },
    ],
    locations: [],
    ...extra,
  };
}

function character(owned: string[], extra: Partial<Character> = {}): PlayerProfile {
  return {
    kind: "character",
    character: {
      name: "Test Walker",
      skillLevels: { mining: 50, cooking: 50 },
      skillXp: { mining: 101_333, cooking: 101_333 },
      totalSkillLevel: 100,
      lifetimeSteps: 0,
      characterLevel: 50,
      toolSlots: 3,
      achievementPoints: 0,
      collectibles: [],
      equipped: {},
      owned: owned.map((entry) => {
        const [item = "", count = "1"] = entry.split("*");
        const [id = "", quality] = item.split("@");

        return { id, quality: (quality as GearItem["quality"]) ?? null, count: Number(count) };
      }),
      fineItems: [],
      pets: [],
      ...extra,
    },
  };
}

const mining: OptimizeTarget = {
  skill: "mining",
  level: 50,
  workRequired: 100,
  maxWorkEfficiency: 1.5,
  locationIds: [],
  needs: [],
  baseXp: 20,
};
const picked = (gear: GearData, profile: PlayerProfile, target: OptimizeTarget = mining) =>
  optimizeGear(gear, profile, target)
    .picks.map((pick) => (pick.quality ? `${pick.item.id}@${pick.quality}` : pick.item.id))
    .sort();

describe("optimizeGear", () => {
  it("picks the item that cuts the most steps in a slot", () => {
    const gear = gearData([
      item("small_gloves", "hands", [flatSteps(-2)]),
      item("big_gloves", "hands", [flatSteps(-5)]),
    ]);
    const suggestion = optimizeGear(gear, BEST_IN_GAME, mining);

    expect(suggestion.picks.map((pick) => pick.item.id)).toEqual(["big_gloves"]);
    expect(suggestion.result.steps).toBe(75);
  });

  it("only counts an effect while doing its skill", () => {
    const gear = gearData([item("chef_hat", "head", [efficiency(0.2, mainSkill("cooking"))])]);

    expect(picked(gear, BEST_IN_GAME)).toEqual([]);
  });

  it("stops adding work efficiency past the activity's cap and cuts steps instead", () => {
    const gear = gearData([
      item("fast_gloves", "hands", [efficiency(0.3)]),
      item("light_gloves", "hands", [flatSteps(-3)]),
      item("pickaxe", "tool", [efficiency(0.25)]),
    ]);

    expect(
      picked(gear, character(["fast_gloves", "light_gloves", "pickaxe"], { skillLevels: { mining: 70 } })),
    ).toEqual(["light_gloves", "pickaxe"]);
  });

  it("keeps efficiency past the cap when a penalty pulls the set back under it", () => {
    const gear = gearData([
      item("brisk_gloves", "hands", [efficiency(0.5)]),
      item("swift_gloves", "hands", [efficiency(0.6)]),
      item("heavy_pickaxe", "tool", [efficiency(-0.1), flatSteps(-10)]),
    ]);

    expect(picked(gear, character(["brisk_gloves", "swift_gloves", "heavy_pickaxe"]))).toEqual([
      "heavy_pickaxe",
      "swift_gloves",
    ]);
  });

  it("keeps efficiency past the cap when a pet's penalty pulls the set back under it", () => {
    const gear = gearData(
      [item("brisk_gloves", "hands", [efficiency(0.5)]), item("swift_gloves", "hands", [efficiency(0.6)])],
      {
        pets: [
          {
            id: "camel",
            name: "Camel",
            rareId: "two_hump_camel",
            icon: "",
            levels: [{ level: 1, stats: [efficiency(-0.1), flatSteps(-10)] }],
          },
        ],
      },
    );
    const owned = character(["brisk_gloves", "swift_gloves"], { pets: [{ species: "camel", level: 1 }] });
    const suggestion = optimizeGear(gear, owned, mining);

    expect(suggestion.picks.map((pick) => pick.item.id)).toEqual(["swift_gloves"]);
    expect(suggestion.pet).toMatchObject({ pet: { id: "camel" } });
  });

  it("never wears two tools that ban each other", () => {
    const hatchet = (id: string, value: number) => item(id, "tool", [flatSteps(value)], { keywords: ["hatchet"] });
    const gear = gearData(
      [hatchet("iron_hatchet", -3), hatchet("steel_hatchet", -4), item("watch", "tool", [flatSteps(-1)])],
      {
        bannedKeywords: { hatchet: ["hatchet"] },
      },
    );

    expect(picked(gear, BEST_IN_GAME)).toEqual(["steel_hatchet", "watch"]);
  });

  it("fills only the tool slots the character has", () => {
    const tools = [1, 2, 3, 4].map((rank) => item(`tool_${rank}`, "tool", [flatSteps(-rank)]));

    expect(
      picked(
        gearData(tools),
        character(
          tools.map((tool) => tool.id),
          { toolSlots: 3 },
        ),
      ),
    ).toEqual(["tool_2", "tool_3", "tool_4"]);
  });

  it("wears two rings", () => {
    const rings = [1, 2, 3].map((rank) => item(`ring_${rank}`, "ring", [flatSteps(-rank)]));

    expect(picked(gearData(rings), character(rings.map((ring) => ring.id)))).toEqual(["ring_2", "ring_3"]);
  });

  it("uses only gear the character owns, at the quality they own it", () => {
    const pickaxe = item("pickaxe", "tool", [flatSteps(-1)], {
      tierStats: { uncommon: [flatSteps(-1)], rare: [flatSteps(-1)] },
    });
    const suggestion = optimizeGear(
      gearData([pickaxe, item("unowned", "tool", [flatSteps(-9)])]),
      character(["pickaxe@uncommon"]),
      mining,
    );

    expect(suggestion.picks.map((pick) => `${pick.item.id}@${pick.quality}`)).toEqual(["pickaxe@uncommon"]);
    expect(suggestion.totals.stepsFlat).toBe(-2);
  });

  it("assumes every item at its best quality when there's no character", () => {
    const pickaxe = item("pickaxe", "tool", [flatSteps(-1)], {
      tierStats: { uncommon: [flatSteps(-1)], ethereal: [flatSteps(-5)] },
    });
    const suggestion = optimizeGear(gearData([pickaxe]), BEST_IN_GAME, mining);

    expect(suggestion.picks[0]?.quality).toBe("ethereal");
    expect(suggestion.totals.stepsFlat).toBe(-7);
  });

  it("skips gear the character can't equip yet", () => {
    const locked = item("locked_boots", "feet", [flatSteps(-5)], {
      requirements: [{ type: "skillLevel", opposite: false, requirement: { skill: "mining", level: 80 } }],
    });

    expect(picked(gearData([locked]), character(["locked_boots"]))).toEqual([]);
    expect(picked(gearData([locked]), BEST_IN_GAME)).toEqual(["locked_boots"]);
  });

  it("wears two copies of a ring the character owns twice", () => {
    const rings = [item("good_ring", "ring", [flatSteps(-5)]), item("weak_ring", "ring", [flatSteps(-1)])];

    expect(picked(gearData(rings), character(["good_ring*2", "weak_ring"]))).toEqual(["good_ring", "good_ring"]);
  });

  it("wears at most two copies of a ring, however many the character owns", () => {
    expect(picked(gearData([item("good_ring", "ring", [flatSteps(-5)])]), character(["good_ring*5"]))).toEqual([
      "good_ring",
      "good_ring",
    ]);
  });

  it("wears one copy of a ring the character owns once", () => {
    const rings = [item("good_ring", "ring", [flatSteps(-5)]), item("weak_ring", "ring", [flatSteps(-1)])];

    expect(picked(gearData(rings), character(["good_ring", "weak_ring"]))).toEqual(["good_ring", "weak_ring"]);
  });

  it("assumes two of every ring with no character", () => {
    expect(picked(gearData([item("good_ring", "ring", [flatSteps(-5)])]), BEST_IN_GAME)).toEqual([
      "good_ring",
      "good_ring",
    ]);
  });

  it("never wears two copies of a tool", () => {
    expect(picked(gearData([item("watch", "tool", [flatSteps(-5)])]), character(["watch*3"]))).toEqual(["watch"]);
  });

  it("picks the location where location bonuses apply, and says which", () => {
    const gear = gearData(
      [
        item("snow_boots", "feet", [
          flatSteps(-5, { type: "locationHasKeywords", opposite: false, requirement: { keywords: ["snowy"] } }),
        ]),
      ],
      {
        locations: [
          { id: "beach", name: "Beach", region: "Jarvonia", realms: ["jarvonia"], keywords: [] },
          { id: "peak", name: "Peak", region: "Jarvonia", realms: ["jarvonia"], keywords: ["snowy"] },
        ],
      },
    );
    const suggestion = optimizeGear(gear, BEST_IN_GAME, { ...mining, locationIds: ["beach", "peak"] });

    expect(suggestion.location?.id).toBe("peak");
    expect(suggestion.picks.map((pick) => pick.item.id)).toEqual(["snow_boots"]);
  });

  it("counts a region bonus in a location's sub-region", () => {
    const gear = gearData(
      [
        item("trellin_badge", "neck", [
          flatSteps(-3, { type: "realm", opposite: false, requirement: { realm: "trellin" } }),
        ]),
      ],
      { locations: [{ id: "town", name: "Town", region: "GDTE", realms: ["gdte", "trellin"], keywords: [] }] },
    );

    expect(picked(gear, BEST_IN_GAME, { ...mining, locationIds: ["town"] })).toEqual(["trellin_badge"]);
  });

  describe("travelling", () => {
    const traveling: GearCondition = { type: "traveling", opposite: false, requirement: {} };
    const inRealm = (realm: string): GearCondition => ({ type: "realm", opposite: false, requirement: { realm } });
    const route = { ...mining, skill: "agility", level: 1, maxWorkEfficiency: null, traveling: true };
    const stops = [
      { id: "kallaheim", name: "Kallaheim", region: "Jarvonia", realms: ["jarvonia"], keywords: ["snowy"] },
      { id: "frusenholm", name: "Frusenholm", region: "Jarvonia", realms: ["jarvonia"], keywords: [] },
      { id: "beach", name: "Beach", region: "GDTE", realms: ["gdte"], keywords: [] },
    ];

    it("counts bonuses while travelling, and only then", () => {
      const gear = gearData([item("trail_cape", "back", [efficiency(0.2, traveling)])]);

      expect(picked(gear, BEST_IN_GAME, route)).toEqual(["trail_cape"]);
      expect(picked(gear, BEST_IN_GAME)).toEqual([]);
    });

    it("counts a realm bonus when both ends of the route are in that realm", () => {
      const gear = gearData([item("map_of_jarvonia", "tool", [efficiency(0.1, traveling, inRealm("jarvonia"))])], {
        locations: stops,
      });
      const suggestion = optimizeGear(gear, BEST_IN_GAME, { ...route, locationIds: ["kallaheim", "frusenholm"] });

      expect(suggestion.totals.workEfficiency).toBeCloseTo(0.1);
      expect(suggestion.location).toMatchObject({ name: "Kallaheim to Frusenholm", region: "Jarvonia" });
      expect(
        optimizeGear(gear, BEST_IN_GAME, { ...route, locationIds: ["frusenholm", "kallaheim"] }).location?.name,
      ).toBe("Frusenholm to Kallaheim");
    });

    it("skips a realm or keyword bonus that only holds at one end of the route", () => {
      const snowy: GearCondition = {
        type: "locationHasKeywords",
        opposite: false,
        requirement: { keywords: ["snowy"] },
      };
      const gear = gearData(
        [
          item("map_of_jarvonia", "tool", [efficiency(0.1, traveling, inRealm("jarvonia"))]),
          item("medieval_sneakers", "feet", [efficiency(0.15, traveling, snowy)]),
        ],
        { locations: stops },
      );

      expect(picked(gear, BEST_IN_GAME, { ...route, locationIds: ["kallaheim", "beach"] })).toEqual([]);
      expect(picked(gear, BEST_IN_GAME, { ...route, locationIds: ["kallaheim", "frusenholm"] })).toEqual([
        "map_of_jarvonia",
      ]);
    });
  });

  it("counts a skill-type bonus for skills of that type", () => {
    const gear = gearData([
      item("gatherer_vest", "chest", [
        flatSteps(-3, { type: "mainSkillType", opposite: false, requirement: { type: "gathering" } }),
      ]),
    ]);

    expect(picked(gear, BEST_IN_GAME)).toEqual(["gatherer_vest"]);
    expect(picked(gear, BEST_IN_GAME, { ...mining, skill: "cooking" })).toEqual([]);
  });

  it("wears a set together when its bonus beats the single best pieces", () => {
    const setBonus = flatSteps(-6, {
      type: "distinctKeywordItemsEquipped",
      opposite: false,
      requirement: { quantity: 2, keywords: ["miner_set"] },
    });
    const gear = gearData([
      item("miner_helm", "head", [flatSteps(-1), setBonus], { keywords: ["miner_set"] }),
      item("miner_boots", "feet", [flatSteps(-1)], { keywords: ["miner_set"] }),
      item("good_helm", "head", [flatSteps(-4)]),
      item("good_boots", "feet", [flatSteps(-2)]),
    ]);

    expect(picked(gear, BEST_IN_GAME)).toEqual(["miner_boots", "miner_helm"]);
  });

  it("keeps a weaker set ring when two copies of a stronger one would count as only one set piece", () => {
    const setBonus = flatSteps(-10, {
      type: "distinctKeywordItemsEquipped",
      opposite: false,
      requirement: { quantity: 3, keywords: ["gem_set"] },
    });
    const gear = gearData([
      item("gem_hat", "head", [setBonus], { keywords: ["gem_set"] }),
      item("ruby_ring", "ring", [flatSteps(-3)], { keywords: ["gem_set"] }),
      item("opal_ring", "ring", [flatSteps(-1)], { keywords: ["gem_set"] }),
    ]);
    const owned = character(["gem_hat", "ruby_ring*2", "opal_ring"]);

    expect(picked(gear, owned)).toEqual(["gem_hat", "opal_ring", "ruby_ring"]);
  });

  it("never prunes an item for one whose set bonus can make it worse", () => {
    const curse = flatSteps(8, {
      type: "distinctKeywordItemsEquipped",
      opposite: false,
      requirement: { quantity: 2, keywords: ["cursed_set"] },
    });
    const gear = gearData([
      item("cursed_hat", "head", [flatSteps(-5), curse], { keywords: ["cursed_set"] }),
      item("plain_hat", "head", [flatSteps(-4)]),
      item("cursed_boots", "feet", [flatSteps(-3)], { keywords: ["cursed_set"] }),
    ]);

    expect(picked(gear, BEST_IN_GAME)).toEqual(["cursed_boots", "plain_hat"]);
  });

  it("keeps a plain set piece when a later slot's set bonus needs it", () => {
    const gear = gearData([
      item("set_helm", "head", [], { keywords: ["miner_set"] }),
      item("plain_helm", "head", [flatSteps(-1)]),
      item(
        "set_boots",
        "feet",
        [
          flatSteps(-10, {
            type: "distinctKeywordItemsEquipped",
            opposite: false,
            requirement: { quantity: 2, keywords: ["miner_set"] },
          }),
        ],
        { keywords: ["miner_set"] },
      ),
    ]);

    expect(picked(gear, BEST_IN_GAME)).toEqual(["set_boots", "set_helm"]);
  });

  it("counts the same set item at two qualities as one piece", () => {
    const setBonus = flatSteps(-10, {
      type: "distinctKeywordItemsEquipped",
      opposite: false,
      requirement: { quantity: 2, keywords: ["ring_set"] },
    });
    const gear = gearData([item("set_ring", "ring", [setBonus], { keywords: ["ring_set"], tierStats: { epic: [] } })]);
    const suggestion = optimizeGear(gear, character(["set_ring@uncommon", "set_ring@epic"]), mining);

    expect(suggestion.totals.stepsFlat).toBe(0);
  });

  it("follows an equip requirement that applies below a level", () => {
    const beginner = item("beginner_boots", "feet", [flatSteps(-3)], {
      requirements: [{ type: "skillLevel", opposite: true, requirement: { skill: "mining", level: 60 } }],
    });

    expect(picked(gearData([beginner]), character(["beginner_boots"]))).toEqual(["beginner_boots"]);
    expect(picked(gearData([beginner]), character(["beginner_boots"], { skillLevels: { mining: 70 } }))).toEqual([]);
  });

  it("counts unknowable conditions as met with no character, and unmet for a character", () => {
    const gear = gearData([
      item("quest_ring", "ring", [
        flatSteps(-4, {
          type: "historyData",
          opposite: false,
          requirement: { category: "actionCompleted", value: 1, distinct: false },
        }),
      ]),
    ]);

    expect(picked(gear, BEST_IN_GAME)).toEqual(["quest_ring", "quest_ring"]);
    expect(picked(gear, character(["quest_ring"]))).toEqual([]);
  });

  it("checks a character's collectibles for collectible bonuses", () => {
    const gear = gearData([
      item("collector_cape", "cape", [
        flatSteps(-4, { type: "collectiblesOwned", opposite: false, requirement: { amount: 2 } }),
      ]),
    ]);

    expect(picked(gear, character(["collector_cape"], { collectibles: ["a"] }))).toEqual([]);
    expect(picked(gear, character(["collector_cape"], { collectibles: ["a", "b"] }))).toEqual(["collector_cape"]);
  });

  it("picks the best pet the character has, at its level", () => {
    const gear = gearData([], {
      pets: [
        {
          id: "mummy",
          name: "Mummy",
          rareId: "silky_mummy",
          icon: "",
          levels: [
            { level: 1, stats: [flatSteps(-1)] },
            { level: 4, stats: [flatSteps(-8)] },
          ],
        },
        {
          id: "camel",
          name: "Camel",
          rareId: "two_hump_camel",
          icon: "",
          levels: [{ level: 1, stats: [flatSteps(-3)] }],
        },
      ],
    });
    const owned = character([], {
      pets: [
        { species: "silky_mummy", level: 2 },
        { species: "camel", level: 1 },
      ],
    });

    expect(optimizeGear(gear, owned, mining).pet).toMatchObject({ pet: { id: "camel" }, level: 1 });
    expect(optimizeGear(gear, BEST_IN_GAME, mining).pet).toMatchObject({ pet: { id: "mummy" }, level: 4 });
  });

  describe("food", () => {
    const gear = gearData([item("pickaxe", "tool", [efficiency(0.2)])], {
      foods: [
        food("pancake", [efficiency(0.1, mainSkill("mining"))], [efficiency(0.2, mainSkill("mining"))]),
        food("bug_bait", [flatSteps(-1, mainSkill("mining"))], [flatSteps(-2, mainSkill("mining"))]),
        food("cooked_shrimp", [flatSteps(-30, mainSkill("cooking"))]),
        food("beef_stew", [stat("inventorySpace", 5, false)]),
      ],
    });
    const eaten = (profile: PlayerProfile) => {
      const chosen = optimizeGear(gear, profile, mining).food;

      return chosen && `${chosen.food.id}${chosen.fine ? ":fine" : ""}`;
    };

    it("eats the food that saves the most steps, alongside the gear", () => {
      const suggestion = optimizeGear(gear, character(["pickaxe", "pancake", "bug_bait"]), mining);

      expect(suggestion.food).toMatchObject({ food: { id: "pancake" }, fine: false });
      expect(suggestion.picks.map((pick) => pick.item.id)).toEqual(["pickaxe"]);
      expect(suggestion.result.steps).toBe(Math.ceil(100 / 1.3));
    });

    it("uses the fine buff only when the character has a fine one", () => {
      expect(eaten(character(["bug_bait"]))).toBe("bug_bait");
      expect(eaten(character([], { fineItems: [{ id: "bug_bait", count: 1 }] }))).toBe("bug_bait:fine");
    });

    it("assumes every food at its best without a character", () => {
      expect(eaten(BEST_IN_GAME)).toBe("pancake:fine");
    });

    it("eats nothing when no food the character has helps here", () => {
      expect(eaten(character(["cooked_shrimp", "beef_stew"]))).toBeNull();
    });

    it("lists the food among the set's stat sources", () => {
      const owned = character(["bug_bait"]);
      const suggestion = optimizeGear(gear, owned, mining);

      expect(setStatsBySource(gear, owned, mining, suggestion)).toEqual([
        { stat: "stepsRequired", isPercent: false, value: -1, source: "bug_bait" },
      ]);
    });

    it("names a fine food as fine", () => {
      const owned = character([], { fineItems: [{ id: "bug_bait", count: 1 }] });
      const suggestion = optimizeGear(gear, owned, mining);

      expect(setStatsBySource(gear, owned, mining, suggestion)[0]?.source).toBe("bug_bait (fine)");
    });
  });

  it("weighs double action once steps can't go lower", () => {
    const gear = gearData([
      item("heavy_boots", "feet", [flatSteps(-200)]),
      item("lucky_charm", "neck", [doubleAction(0.5)]),
      item("lighter_charm", "neck", [flatSteps(-10)]),
    ]);
    const suggestion = optimizeGear(gear, BEST_IN_GAME, mining);

    expect(suggestion.picks.map((pick) => pick.item.id).sort()).toEqual(["heavy_boots", "lucky_charm"]);
    expect(suggestion.result).toMatchObject({ steps: 10, averageSteps: 10 / 1.5 });
  });

  it("leaves out gear that doesn't change the steps", () => {
    const gear = gearData([
      item("pickaxe", "tool", [efficiency(0.25)]),
      item("spare_pickaxe", "tool", [efficiency(0.25)]),
    ]);

    expect(picked(gear, character(["pickaxe", "spare_pickaxe"], { skillLevels: { mining: 70 } }))).toHaveLength(1);
  });

  it("fills slots that don't change steps with the second priority once efficiency is maxed", () => {
    const gear = gearData([
      item("pickaxe", "tool", [efficiency(0.25)]),
      item("lucky_hat", "head", [stat("chestFind", 0.3, true)]),
    ]);
    const walker = character(["pickaxe", "lucky_hat"], { skillLevels: { mining: 70 } });

    expect(picked(gear, walker)).toEqual(["lucky_hat", "pickaxe"]);
    expect(
      optimizeGear(gear, walker, mining, ["steps", "chests"])
        .picks.map((pick) => pick.item.id)
        .sort(),
    ).toEqual(["lucky_hat", "pickaxe"]);
  });

  it("trades steps for the first priority when it comes first", () => {
    const gear = gearData([
      item("fast_hat", "head", [flatSteps(-20)]),
      item("lucky_hat", "head", [stat("chestFind", 0.5, true)]),
    ]);

    expect(optimizeGear(gear, BEST_IN_GAME, mining, ["chests"]).picks.map((pick) => pick.item.id)).toEqual([
      "lucky_hat",
    ]);
    expect(optimizeGear(gear, BEST_IN_GAME, mining, ["steps"]).picks.map((pick) => pick.item.id)).toEqual(["fast_hat"]);
  });

  it("saves materials first when asked, trading steps for it", () => {
    const gear = gearData([
      item("fast_gloves", "hands", [flatSteps(-20)]),
      item("thrifty_gloves", "hands", [stat("noMaterialsConsumed", 0.1, true)]),
    ]);

    expect(optimizeGear(gear, BEST_IN_GAME, mining, ["materials"]).picks.map((pick) => pick.item.id)).toEqual([
      "thrifty_gloves",
    ]);
  });

  it("counts double rewards as saving materials, against refunds", () => {
    const gear = gearData([
      item("thrifty_gloves", "hands", [stat("noMaterialsConsumed", 0.1, true)]),
      item("doubling_gloves", "hands", [stat("doubleRewards", 0.2, true)]),
    ]);

    expect(optimizeGear(gear, BEST_IN_GAME, mining, ["materials"]).picks.map((pick) => pick.item.id)).toEqual([
      "doubling_gloves",
    ]);
  });

  it("counts quality outcome, a flat stat, for the best quality goal", () => {
    const gear = gearData([
      item("plain_apron", "chest", [stat("qualityOutcome", 10, false)]),
      item("fine_apron", "chest", [stat("qualityOutcome", 25, false)]),
    ]);
    const suggestion = optimizeGear(gear, BEST_IN_GAME, mining, ["quality", "steps"]);

    expect(suggestion.picks.map((pick) => pick.item.id)).toEqual(["fine_apron"]);
    expect(suggestion.score[0]).toBe(25);
  });

  it.each([
    [22, "tutor_gloves"],
    [100, "scholar_gloves"],
  ])("weighs flat bonus XP against the action's base XP (base %d wears %s)", (baseXp, wears) => {
    const gear = gearData([
      item("scholar_gloves", "hands", [stat("bonusExperience", 0.06, true)]),
      item("tutor_gloves", "hands", [stat("bonusExperience", 2, false)]),
    ]);
    const suggestion = optimizeGear(gear, BEST_IN_GAME, { ...mining, baseXp }, ["xp"]);

    expect(suggestion.picks.map((pick) => pick.item.id)).toEqual([wears]);
  });

  it("suggests nothing when no gear helps", () => {
    const suggestion = optimizeGear(gearData([item("hat", "head", [])]), BEST_IN_GAME, mining);

    expect(suggestion).toMatchObject({ picks: [], pet: null, location: null });
    expect(suggestion.result.steps).toBe(80);
  });
});

describe("required gear", () => {
  const need = (fields: Partial<GearNeed>): GearNeed => ({
    label: "Pickaxe",
    keywords: ["pickaxe"],
    count: 1,
    level: null,
    itemId: null,
    ...fields,
  });
  const withNeeds = (...needs: GearNeed[]) => ({ ...mining, needs });
  const miningLevel = (level: number) => ({
    type: "skillLevel" as const,
    opposite: false,
    requirement: { skill: "mining", level },
  });

  it("wears a required tool even when it adds nothing", () => {
    const gear = gearData([
      item("light_gloves", "hands", [flatSteps(-5)]),
      item("rusty_pickaxe", "tool", [], { keywords: ["pickaxe"] }),
    ]);

    expect(picked(gear, BEST_IN_GAME, withNeeds(need({})))).toEqual(["light_gloves", "rusty_pickaxe"]);
  });

  it("wears enough different items for a need, over better items that don't count", () => {
    const diving = (id: string, slot: GearType) => item(id, slot, [], { keywords: ["diving_gear"] });
    const gear = gearData([
      diving("diving_helm", "head"),
      diving("diving_boots", "feet"),
      diving("diving_gloves", "hands"),
      item("fast_hat", "head", [flatSteps(-4)]),
      item("fast_boots", "feet", [flatSteps(-4)]),
      item("fast_gloves", "hands", [flatSteps(-4)]),
    ]);
    const divingGear = need({ label: "2 different diving gear items", keywords: ["diving_gear"], count: 2 });

    const worn = picked(gear, BEST_IN_GAME, withNeeds(divingGear));

    expect(worn.filter((id) => id.startsWith("diving_"))).toHaveLength(2);
    expect(worn.filter((id) => id.startsWith("fast_"))).toHaveLength(1);
  });

  it("wears a tool of the required level, over a better lower-level one", () => {
    const gear = gearData([
      item("swift_pickaxe", "tool", [flatSteps(-8)], { keywords: ["pickaxe"], requirements: [miningLevel(20)] }),
      item("adamant_pickaxe", "tool", [flatSteps(-2)], { keywords: ["pickaxe"], requirements: [miningLevel(50)] }),
    ]);
    const leveled = need({ label: "Pickaxe (Mining 50)", level: { skill: "mining", level: 50 } });
    const owned = character(["swift_pickaxe", "adamant_pickaxe"], { skillLevels: { mining: 60 } });

    expect(picked(gear, owned, withNeeds(leveled))).toContain("adamant_pickaxe");
  });

  it("wears a required item", () => {
    const gear = gearData([item("spectral_saw", "tool", []), item("fast_saw", "tool", [flatSteps(-5)])]);
    const owned = character(["spectral_saw", "fast_saw"]);

    expect(
      picked(gear, owned, withNeeds(need({ label: "Spectral saw", keywords: [], itemId: "spectral_saw" }))),
    ).toEqual(["fast_saw", "spectral_saw"]);
  });

  it("starts from a set that wears needed gear where it costs nothing, so a search stopped at once is still good", () => {
    const gear = gearData([
      item("candle_hat", "head", [], { keywords: ["light_source"] }),
      item("miner_hat", "head", [flatSteps(-5)]),
      item("simple_torch", "tool", [], { keywords: ["light_source"] }),
    ]);
    const lights = need({ label: "Light source", keywords: ["light_source"] });
    const suggestion = optimizeGear(gear, BEST_IN_GAME, withNeeds(lights), ["steps"], {
      maxStates: 1,
      timeBudgetMs: 0,
    });

    expect(suggestion.picks.map((pick) => pick.item.id).sort()).toEqual(["miner_hat", "simple_torch"]);
  });

  it("names required gear the character doesn't have, and still suggests a set without it", () => {
    const gear = gearData([
      item("light_gloves", "hands", [flatSteps(-5)]),
      item("rusty_pickaxe", "tool", [], { keywords: ["pickaxe"] }),
    ]);
    const suggestion = optimizeGear(gear, character(["light_gloves"]), withNeeds(need({})));

    expect(suggestion.missingNeeds.map((missingNeed) => missingNeed.label)).toEqual(["Pickaxe"]);
    expect(suggestion.picks.map((pick) => pick.item.id)).toEqual(["light_gloves"]);
  });

  it("names the needs no set can meet together, and still picks the best set for the rest", () => {
    const gear = gearData(
      [
        item("rusty_pickaxe", "tool", [], { keywords: ["pickaxe"] }),
        item("rusty_hatchet", "tool", [], { keywords: ["hatchet"] }),
        item("light_gloves", "hands", [flatSteps(-10)]),
      ],
      { bannedKeywords: { pickaxe: ["hatchet"] } },
    );
    const hatchet = need({ label: "Hatchet", keywords: ["hatchet"] });
    const owned = character(["rusty_pickaxe", "rusty_hatchet", "light_gloves"]);
    const suggestion = optimizeGear(gear, owned, withNeeds(need({}), hatchet));

    expect(suggestion.picks.map((pick) => pick.item.id).sort()).toEqual(["light_gloves", "rusty_pickaxe"]);
    expect(suggestion.missingNeeds).toEqual([hatchet]);
  });

  it("counts two copies of a ring as one item toward a need", () => {
    const gear = gearData([item("glow_ring", "ring", [], { keywords: ["light_source"] })]);
    const lights = need({ label: "2 different light source items", keywords: ["light_source"], count: 2 });

    expect(optimizeGear(gear, character(["glow_ring*2"]), withNeeds(lights)).missingNeeds).toEqual([lights]);
  });
});

describe("free slots", () => {
  const otherSkill = { type: "mainSkill", opposite: false, requirement: { skill: "fishing" } } as const;

  it("fills a slot nothing else needs with an item whose bonuses apply", () => {
    const gear = gearData([
      item("gloves", "hands", [flatSteps(-5)]),
      item("backpack", "back", [stat("inventorySpace", 4, false)]),
    ]);

    expect(picked(gear, BEST_IN_GAME)).toEqual(["backpack", "gloves"]);
  });

  it.each([
    ["more steps", flatSteps(3)],
    ["less work efficiency, even too little to change the steps", efficiency(-0.001)],
    ["a worse bonus elsewhere", stat("chestFind", -0.05, true)],
  ])("never adds an item with %s", (_, cost) => {
    const gear = gearData([item("heavy_pack", "back", [stat("inventorySpace", 6, false), cost])]);

    expect(picked(gear, BEST_IN_GAME)).toEqual([]);
  });

  it("wears a ring twice only when the character owns two", () => {
    const gear = gearData([item("lucky_ring", "ring", [stat("chestFind", 0.1, true)])]);

    expect(picked(gear, character(["lucky_ring"]))).toEqual(["lucky_ring"]);
  });

  it("wears one copy of an item, whatever qualities the character owns", () => {
    const gear = gearData([
      item("lucky_saw", "tool", [], {
        tierStats: { common: [stat("chestFind", 0.1, true)], rare: [stat("chestFind", 0.2, true)] },
      }),
    ]);
    const owner = character([], {
      owned: [
        { id: "lucky_saw", quality: "common", count: 1 },
        { id: "lucky_saw", quality: "rare", count: 1 },
      ],
    });

    expect(optimizeGear(gear, owner, mining).picks).toHaveLength(1);
  });

  it("wears only the best quality of an item when a goal wants more of it", () => {
    const gear = gearData([
      item("lucky_saw", "tool", [], {
        tierStats: { common: [stat("chestFind", 0.1, true)], rare: [stat("chestFind", 0.2, true)] },
      }),
    ]);
    const owner = character([], {
      owned: [
        { id: "lucky_saw", quality: "common", count: 1 },
        { id: "lucky_saw", quality: "rare", count: 1 },
      ],
    });

    expect(optimizeGear(gear, owner, mining, ["chests"]).picks.map((pick) => pick.quality)).toEqual(["rare"]);
  });

  it("keeps a plain item over a slightly better set piece when the set piece would cost a fewer-pieces bonus", () => {
    const fewerThanTwo: GearCondition = {
      type: "distinctKeywordItemsEquipped",
      opposite: true,
      requirement: { quantity: 2, keywords: ["lone"] },
    };
    const gear = gearData([
      item("lone_hat", "head", [flatSteps(-3)], { keywords: ["lone"] }),
      item("plain_hat", "head", [flatSteps(-2)]),
      item("lone_watch", "tool", [flatSteps(-10, fewerThanTwo)], { keywords: ["lone"] }),
    ]);
    const found = optimizeGear(gear, character(["lone_hat", "plain_hat", "lone_watch"]), mining);

    expect(found.picks.map((pick) => pick.item.id).sort()).toEqual(["lone_watch", "plain_hat"]);
    expect(found.margin).toBeNull();
  });

  it("ignores bonuses that don't apply to this activity", () => {
    const gear = gearData([item("net_bag", "back", [stat("chestFind", 0.2, true, otherSkill)])]);

    expect(picked(gear, BEST_IN_GAME)).toEqual([]);
  });

  it("prefers a percent bonus over a flat one when both give one bonus", () => {
    const gear = gearData([
      item("backpack", "back", [stat("inventorySpace", 4, false)]),
      item("bandolier", "back", [stat("doubleRewards", 0.02, true)]),
    ]);

    expect(picked(gear, BEST_IN_GAME)).toEqual(["bandolier"]);
  });

  it("prefers the item with more bonuses, then the bigger ones", () => {
    const gear = gearData([
      item("tiny_pack", "back", [stat("inventorySpace", 1, false)]),
      item("big_pack", "back", [stat("inventorySpace", 4, false)]),
      item("bandolier", "back", [stat("inventorySpace", 1, false), stat("doubleRewards", 0.02, true)]),
    ]);

    expect(picked(gear, BEST_IN_GAME)).toEqual(["bandolier"]);
  });

  it("keeps the rule against two tools of the same type", () => {
    const gear = gearData(
      [
        item("saw_a", "tool", [stat("chestFind", 0.1, true)], { keywords: ["hatchet"] }),
        item("saw_b", "tool", [stat("chestFind", 0.2, true)], { keywords: ["hatchet"] }),
      ],
      { bannedKeywords: { hatchet: ["hatchet"] } },
    );

    expect(picked(gear, BEST_IN_GAME)).toEqual(["saw_b"]);
  });
});

describe("locationBonuses", () => {
  const desert: GearCondition = { type: "locationHasKeywords", opposite: false, requirement: { keywords: ["desert"] } };
  const snowy: GearCondition = { type: "locationHasKeywords", opposite: false, requirement: { keywords: ["snowy"] } };
  const wrentmark: GearCondition = { type: "realm", opposite: false, requirement: { realm: "wrentmark" } };
  const gear = gearData([
    item("sun_hat", "head", [efficiency(0.05, desert), stat("chestFind", 0.1, true)], {
      tierStats: { rare: [efficiency(0.02, desert)] },
    }),
    item("snow_boots", "feet", [flatSteps(-3, snowy)]),
    item("guild_ring", "ring", [stat("bonusExperience", 0.04, true, wrentmark)]),
    item("dry_cloak", "cape", [stat("chestFind", 0.03, true, { ...snowy, opposite: true })]),
    item("chef_gloves", "hands", [stat("doubleRewards", 0.05, true, desert, mainSkill("cooking"))]),
  ]);
  const arc = { id: "arc", name: "Myriadian Arc", region: "Wrentmark", realms: ["wrentmark"], keywords: ["desert"] };
  const bonuses = (location: typeof arc | null) => {
    const suggestion = optimizeGear(gear, BEST_IN_GAME, mining);
    const picks = gear.items.map((gearItem) => ({
      slot: gearItem.slot,
      item: gearItem,
      quality: gearItem.id === "sun_hat" ? ("rare" as const) : null,
    }));

    return locationBonuses(gear, BEST_IN_GAME, mining, { ...suggestion, location, picks });
  };

  it("lists each worn item's bonuses that hold only because of where you are, tiers added up", () => {
    expect(bonuses(arc)).toEqual([
      { source: "sun_hat", stat: "workEfficiency", isPercent: true, value: 0.07 },
      { source: "guild_ring", stat: "bonusExperience", isPercent: true, value: 0.04 },
    ]);
  });

  it("leaves out bonuses for not being somewhere, and ones whose other conditions fail", () => {
    const sources = bonuses(arc).map((bonus) => bonus.source);

    expect(sources).not.toContain("dry_cloak");
    expect(sources).not.toContain("chef_gloves");
  });

  it("lists nothing without a location", () => {
    expect(bonuses(null)).toEqual([]);
  });
});

describe("gearBonusesByLocation", () => {
  const desert: GearCondition = { type: "locationHasKeywords", opposite: false, requirement: { keywords: ["desert"] } };
  const arc = { id: "arc", name: "Myriadian Arc", region: "Wrentmark", realms: ["wrentmark"], keywords: ["desert"] };
  const peak = { ...arc, id: "peak", keywords: ["snowy"] };
  const at = (gear: GearData, profile: PlayerProfile = BEST_IN_GAME) =>
    gearBonusesByLocation(gear, profile, mining, [arc, peak]);

  it("adds up the location bonuses of the best item per slot, percent bonuses first", () => {
    const gear = gearData([
      item("sun_hat", "head", [stat("doubleAction", 0.05, true, desert)]),
      item("big_sun_hat", "head", [stat("doubleAction", 0.08, true, desert)]),
      item("sun_boots", "feet", [stat("doubleAction", 0.03, true, desert), flatSteps(-2, desert)]),
      item("cook_gloves", "hands", [stat("doubleAction", 0.2, true, desert, mainSkill("cooking"))]),
      item("plain_ring", "ring", [stat("doubleAction", 0.1, true)]),
    ]);

    expect(at(gear)).toEqual(
      new Map([
        [
          "arc",
          [
            { stat: "doubleAction", isPercent: true, value: 0.11 },
            { stat: "stepsRequired", isPercent: false, value: -2 },
          ],
        ],
        ["peak", []],
      ]),
    );
  });

  it("counts one item per slot even when two items in it help different stats", () => {
    const gear = gearData([
      item("lucky_hat", "head", [stat("doubleAction", 0.08, true, desert)]),
      item("quick_hat", "head", [efficiency(0.05, desert)]),
    ]);

    expect(at(gear).get("arc")).toEqual([{ stat: "doubleAction", isPercent: true, value: 0.08 }]);
  });

  it("prefers the item that speeds you up for a slot, and lists speed bonuses first", () => {
    const gear = gearData([
      item("dance_corslet", "chest", [stat("doubleAction", 0.07, true, desert)]),
      item("finder_vest", "chest", [stat("fineMaterialFind", 0.25, true, desert)]),
      item("sand_hat", "head", [stat("chestFind", 0.3, true, desert)]),
    ]);

    expect(at(gear).get("arc")).toEqual([
      { stat: "doubleAction", isPercent: true, value: 0.07 },
      { stat: "chestFind", isPercent: true, value: 0.3 },
    ]);
  });

  it("ranks a slot by its speed bonus, not by how many bonuses an item has", () => {
    const gear = gearData([
      item("busy_hat", "head", [stat("doubleAction", 0.01, true, desert), stat("chestFind", 0.01, true, desert)]),
      item("dance_hat", "head", [stat("doubleAction", 0.08, true, desert)]),
    ]);

    expect(at(gear).get("arc")).toEqual([{ stat: "doubleAction", isPercent: true, value: 0.08 }]);
  });

  it.each([
    ["a speed penalty", efficiency(-0.2)],
    ["a worse bonus elsewhere", stat("chestFind", -0.05, true)],
  ])("skips items with %s", (_, cost) => {
    const gear = gearData([item("heavy_vest", "chest", [stat("doubleAction", 0.07, true, desert), cost])]);

    expect(at(gear).get("arc")).toEqual([]);
  });

  it("keeps the rule against two tools of the same type, and wears one copy of each item", () => {
    const gear = gearData(
      [
        item("saw_a", "tool", [efficiency(0.05, desert)], { keywords: ["saw"] }),
        item("saw_b", "tool", [efficiency(0.04, desert)], { keywords: ["saw"] }),
      ],
      { bannedKeywords: { saw: ["saw"] } },
    );

    expect(at(gear).get("arc")).toEqual([{ stat: "workEfficiency", isPercent: true, value: 0.05 }]);
    const owner = character([], {
      owned: [
        { id: "saw_a", quality: "common", count: 1 },
        { id: "saw_a", quality: "rare", count: 1 },
      ],
    });

    expect(at(gear, owner).get("arc")).toEqual([{ stat: "workEfficiency", isPercent: true, value: 0.05 }]);
  });

  it("counts as many tools as the tool slots hold", () => {
    const gear = gearData([
      item("saw", "tool", [efficiency(0.05, desert)]),
      item("file", "tool", [efficiency(0.05, desert)]),
    ]);

    expect(at(gear).get("arc")).toEqual([{ stat: "workEfficiency", isPercent: true, value: 0.1 }]);
  });

  it("counts pets", () => {
    const gear = gearData([], {
      pets: [
        {
          id: "camel",
          name: "Camel",
          rareId: "two_hump_camel",
          icon: "",
          levels: [{ level: 1, stats: [efficiency(0.04, desert)] }],
        },
      ],
    });

    expect(at(gear).get("arc")).toEqual([{ stat: "workEfficiency", isPercent: true, value: 0.04 }]);
  });

  it("only counts gear the character owns", () => {
    const gear = gearData([
      item("sun_hat", "head", [stat("doubleAction", 0.05, true, desert)]),
      item("big_sun_hat", "head", [stat("doubleAction", 0.08, true, desert)]),
    ]);

    expect(at(gear, character(["sun_hat"])).get("arc")).toEqual([
      { stat: "doubleAction", isPercent: true, value: 0.05 },
    ]);
  });
});

describe("search time", () => {
  it("says how long the search took, in whole milliseconds", () => {
    const gear = gearData([item("small_gloves", "hands", [flatSteps(-2)])]);
    const before = performance.now();
    const { searchMs } = optimizeGear(gear, BEST_IN_GAME, mining);
    const took = performance.now() - before;

    expect(Number.isInteger(searchMs)).toBe(true);
    expect(searchMs).toBeGreaterThanOrEqual(0);
    expect(searchMs).toBeLessThanOrEqual(Math.ceil(took));
  });
});

describe("search size", () => {
  it("stops at its time budget even partway through a search", () => {
    const tailoring = {
      skill: "tailoring",
      level: 43,
      workRequired: 280,
      maxWorkEfficiency: 2.1,
      locationIds: ["azurazera"],
      needs: [],
      baseXp: 40,
    };
    const gear = tailoringGear as unknown as GearData;
    const found = optimizeGear(gear, BEST_IN_GAME, tailoring, ["steps"], { maxStates: 100_000, timeBudgetMs: 50 });

    expect(found.searchMs).toBeLessThan(2000);
    expect(found.picks.length).toBeGreaterThan(0);
  });

  it("finishes quickly with the best tailoring gear in the game, where many tool types compete", () => {
    const tailoring = {
      skill: "tailoring",
      level: 43,
      workRequired: 280,
      maxWorkEfficiency: 2.1,
      locationIds: ["azurazera"],
      needs: [],
      baseXp: 40,
    };
    const start = performance.now();
    const suggestion = optimizeGear(tailoringGear as unknown as GearData, BEST_IN_GAME, tailoring);

    expect(performance.now() - start).toBeLessThan(4000);
    expect(suggestion.result.steps).toBe(96);
  });
});

describe("setStats", () => {
  const chest = stat("chestFind", 0.1, true);
  const gear = gearData([
    item("miner_hat", "head", [flatSteps(-2), chest, efficiency(0.2, mainSkill("cooking"))], {
      keywords: ["miner_set"],
    }),
    item(
      "miner_boots",
      "feet",
      [
        chest,
        stat("doubleRewards", 0.05, true, {
          type: "distinctKeywordItemsEquipped",
          opposite: false,
          requirement: { quantity: 2, keywords: ["miner_set"] },
        }),
      ],
      { keywords: ["miner_set"] },
    ),
  ]);
  const stats = (ids: string[]) => {
    const suggestion = optimizeGear(gear, BEST_IN_GAME, mining);
    const picks = gear.items
      .filter((gearItem) => ids.includes(gearItem.id))
      .map((gearItem) => ({ slot: gearItem.slot, item: gearItem, quality: null }));

    return setStats(gear, BEST_IN_GAME, mining, { ...suggestion, picks });
  };

  it("totals each stat the set gives, percent and flat apart, including ones that don't change steps", () => {
    expect(stats(["miner_hat", "miner_boots"])).toEqual(
      expect.arrayContaining([
        { stat: "stepsRequired", isPercent: false, value: -2 },
        { stat: "chestFind", isPercent: true, value: 0.2 },
        { stat: "doubleRewards", isPercent: true, value: 0.05 },
      ]),
    );
  });

  it("leaves out effects whose conditions don't hold", () => {
    expect(stats(["miner_hat"]).map((line) => line.stat)).not.toContain("workEfficiency");
  });

  it("counts a set bonus only with enough set pieces", () => {
    expect(stats(["miner_boots"]).map((line) => line.stat)).toEqual(["chestFind"]);
  });

  it("names the item each applying bonus comes from", () => {
    const suggestion = optimizeGear(gear, BEST_IN_GAME, mining);
    const picks = gear.items.map((gearItem) => ({ slot: gearItem.slot, item: gearItem, quality: null }));

    expect(setStatsBySource(gear, BEST_IN_GAME, mining, { ...suggestion, picks, pet: null })).toEqual([
      { stat: "stepsRequired", isPercent: false, value: -2, source: "miner_hat" },
      { stat: "chestFind", isPercent: true, value: 0.1, source: "miner_hat" },
      { stat: "chestFind", isPercent: true, value: 0.1, source: "miner_boots" },
      { stat: "doubleRewards", isPercent: true, value: 0.05, source: "miner_boots" },
    ]);
  });
});

describe("optimizeGear against every possible set", { timeout: 30_000 }, () => {
  function random(seed: number) {
    let state = seed;

    return () => {
      state = (state * 1103515245 + 12345) % 2 ** 31;

      return state / 2 ** 31;
    };
  }

  function randomGear(next: () => number): GearItem[] {
    const slots: GearType[] = ["head", "feet", "hands", "ring", "ring", "ring", "tool", "tool", "tool", "tool", "tool"];

    return slots.map((slot, index) => {
      const stats = [
        efficiency(Math.round(next() * 40 - 10) / 100),
        flatSteps(-Math.round(next() * 6)),
        stat("stepsRequired", -Math.round(next() * 10) / 100, true),
        doubleAction(Math.round(next() * 20) / 100),
        stat("chestFind", Math.round(next() * 40) / 100, true),
      ].filter(() => next() < 0.5);
      const inSet = next() < 0.6;

      if (inSet && next() < 0.7) {
        const condition: GearCondition = {
          type: "distinctKeywordItemsEquipped",
          opposite: false,
          requirement: { quantity: next() < 0.5 ? 2 : 3, keywords: ["set"] },
        };
        const bonuses = [
          flatSteps(-3 - Math.round(next() * 7), condition),
          efficiency(Math.round(next() * 30) / 100, condition),
          stat("doubleAction", Math.round(next() * 30) / 100, true, condition),
          stat("chestFind", Math.round(next() * 30) / 100, true, condition),
        ];

        stats.push(bonuses[Math.floor(next() * bonuses.length)]!);
      }

      const keywords = [...(inSet ? ["set"] : []), ...(slot === "tool" && next() < 0.5 ? ["hatchet"] : [])];

      return item(`item_${index}`, slot, stats, { keywords });
    });
  }

  function randomCase(next: () => number) {
    const items = randomGear(next);
    const level = 50 + Math.round(next() * 30);

    return {
      gear: gearData(items, { bannedKeywords: { hatchet: ["hatchet"] } }),
      level,
      target: { ...mining, workRequired: 40 + Math.round(next() * 200) },
      profile: character(
        items.map((gearItem) => gearItem.id),
        { skillLevels: { mining: level } },
      ),
    };
  }

  function bruteForce(
    gear: GearData,
    target: OptimizeTarget,
    level: number,
    goals: GoalId[],
    allowed: (set: GearItem[]) => boolean = () => true,
  ): Score {
    const bySlot = (slot: GearType) => gear.items.filter((gearItem) => gearItem.slot === slot);
    const subsets = (items: GearItem[], max: number): GearItem[][] =>
      items.reduce<GearItem[][]>(
        (sets, it) => [...sets, ...sets.filter((set) => set.length < max).map((set) => [...set, it])],
        [[]],
      );
    const options = [
      ...[bySlot("head"), bySlot("feet"), bySlot("hands")].map((items) => [[], ...items.map((it) => [it])]),
      subsets(bySlot("ring"), 2),
      subsets(bySlot("tool"), 3),
    ];
    const combos = options.reduce<GearItem[][]>(
      (acc, choices) => acc.flatMap((set) => choices.map((choice) => [...set, ...choice])),
      [[]],
    );

    return combos
      .filter((set) => set.filter((it) => it.keywords.includes("hatchet")).length <= 1 && allowed(set))
      .map((set) => {
        const setCount = set.filter((it) => it.keywords.includes("set")).length;
        const totals = set
          .flatMap((it) => it.stats)
          .filter((gearStat) =>
            gearStat.conditions.every(
              (condition) =>
                condition.type !== "distinctKeywordItemsEquipped" || setCount >= condition.requirement.quantity,
            ),
          )
          .reduce(
            (sum, gearStat) => ({
              workEfficiency: sum.workEfficiency + (gearStat.stat === "workEfficiency" ? gearStat.value : 0),
              stepsPercent:
                sum.stepsPercent + (gearStat.stat === "stepsRequired" && gearStat.isPercent ? gearStat.value : 0),
              stepsFlat:
                sum.stepsFlat + (gearStat.stat === "stepsRequired" && !gearStat.isPercent ? gearStat.value : 0),
              doubleAction: sum.doubleAction + (gearStat.stat === "doubleAction" ? gearStat.value : 0),
              goalStats: [sum.goalStats[0]! + (gearStat.stat === "chestFind" ? gearStat.value : 0)],
            }),
            { workEfficiency: 0, stepsPercent: 0, stepsFlat: 0, doubleAction: 0, goalStats: [0] },
          );

        return goalScorer(goals, target.baseXp)(stepsPerAction(target, level, totals), totals);
      })
      .reduce((best, next) => (compareScores(next, best) > 0 ? next : best));
  }

  it.each([
    ["fewest steps", ["steps"]],
    ["fewest steps, then most chests", ["steps", "chests"]],
    ["most chests, then fewest steps", ["chests", "steps"]],
  ] as [string, GoalId[]][])("finds a set as good as the best one for %s on 300 random gear pools", (_, goals) => {
    const next = random(42);

    for (let run = 0; run < 300; run++) {
      const { gear, level, target, profile } = randomCase(next);
      const found = optimizeGear(gear, profile, target, goals).score;

      expect(compareScores(found, bruteForce(gear, target, level, goals)), `run ${run}`).toBe(0);
    }
  });

  it("finds the best set that wears 2 different set items when the activity needs them", () => {
    const next = random(17);
    const setPieces: GearNeed = { label: "2 set items", keywords: ["set"], count: 2, level: null, itemId: null };
    const wearsTwo = (set: GearItem[]) => set.filter((it) => it.keywords.includes("set")).length >= 2;
    let checked = 0;

    for (let run = 0; run < 200; run++) {
      const { gear, level, target, profile } = randomCase(next);
      const found = optimizeGear(gear, profile, { ...target, needs: [setPieces] }, ["steps"]);

      if (found.missingNeeds.length > 0) {
        continue;
      }

      checked++;
      expect(wearsTwo(found.picks.map((pick) => pick.item)), `run ${run}`).toBe(true);
      expect(compareScores(found.score, bruteForce(gear, target, level, ["steps"], wearsTwo)), `run ${run}`).toBe(0);
    }

    expect(checked).toBeGreaterThan(100);
  });

  it("finds the best set without the search limit too, which is what the check script compares against", () => {
    const next = random(7);

    for (let run = 0; run < 100; run++) {
      const { gear, level, target, profile } = randomCase(next);
      const exact = optimizeGear(gear, profile, target, ["steps"], { maxStates: Number.POSITIVE_INFINITY }).score;

      expect(compareScores(exact, bruteForce(gear, target, level, ["steps"])), `run ${run}`).toBe(0);
    }
  });

  it("never claims a closer margin than the real one, even when stopped at once", () => {
    const next = random(11);
    const goals: GoalId[] = ["steps", "chests"];
    const margins = Array.from({ length: 200 }, (_, run) => {
      const { gear, level, target, profile } = randomCase(next);
      const found = optimizeGear(gear, profile, target, goals, { maxStates: 1, timeBudgetMs: 0 });

      expect(marginHolds(goals, found.margin, found.score, bruteForce(gear, target, level, goals)), `run ${run}`).toBe(
        true,
      );

      return found.margin;
    });

    expect(margins.some((margin) => margin !== null)).toBe(true);
  });

  it("keeps searching with a bigger limit until the set is within 1% of the best", () => {
    const next = random(13);
    const goals: GoalId[] = ["steps", "chests"];

    for (let run = 0; run < 100; run++) {
      const { gear, level, target, profile } = randomCase(next);
      const found = optimizeGear(gear, profile, target, goals, { maxStates: 1 });

      expect(found.margin?.gap ?? 0, `run ${run}`).toBeLessThanOrEqual(0.01);
      expect(marginHolds(goals, found.margin, found.score, bruteForce(gear, target, level, goals)), `run ${run}`).toBe(
        true,
      );
    }
  });
});
