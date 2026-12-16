import type { ItemDetail, LootTable, LootTableDetail } from "@walkscape-community/data-api-client";
import { coinChance, dropChance } from "./game-rules.js";
import type { ChestDrop, ChestKind, ChestTier, ChestTierDrops, ChestView, ItemSummary, ValueRange } from "./types.js";

type LootRow = NonNullable<LootTableDetail["tableRows"]>[number];

const TIER_ORDER: ChestTier[] = ["main", "money", "common", "uncommon", "rare", "epic", "legendary", "ethereal"];

export function chestViews(
  items: ItemDetail[],
  tables: Map<string, LootTableDetail>,
  summary: (id: string) => ItemSummary,
): ChestView[] {
  return items
    .filter((item) => item.tables?.length)
    .map((chest) => chestView(chest, tables, summary))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function chestView(
  chest: ItemDetail,
  tables: Map<string, LootTableDetail>,
  summary: (id: string) => ItemSummary,
): ChestView {
  const refs = chest.tables ?? [];
  const rowsByTier = tierRows(refs, tables);
  const coinRows = [...rowsByTier.values()].flat().filter((row) => row.isMoney);
  const listed = new Set<string>();

  const tiers = TIER_ORDER.flatMap((tier): ChestTierDrops[] => {
    const rows = rowsByTier.get(tier) ?? [];
    const itemIds = [...new Set(rows.flatMap((row) => (row.rowItemID ? [row.rowItemID] : [])))].filter(
      (id) => !listed.has(id),
    );

    for (const id of itemIds) {
      listed.add(id);
    }

    const drops = itemIds
      .map((id): ChestDrop => ({
        ...summary(id),
        chance: dropChance(refs, tables, id),
        amount: amountOf(rows.filter((row) => row.rowItemID === id)),
      }))
      .sort((left, right) => right.chance - left.chance);

    return drops.length > 0 ? [{ tier, items: drops }] : [];
  });

  return {
    ...summary(chest.id),
    kind: kindOf(chest.keywords ?? []),
    rolls: refs.reduce((sum, ref) => sum + ref.rollAmount * ref.tables.length, 0),
    coins: coinRows.length > 0 ? { chance: coinChance(refs, tables), amount: amountOf(coinRows) } : null,
    tiers,
  };
}

function tierRows(refs: LootTable[], tables: Map<string, LootTableDetail>): Map<ChestTier, LootRow[]> {
  const rowsByTier = new Map<ChestTier, LootRow[]>();
  const add = (tier: ChestTier, rows: LootRow[]) => rowsByTier.set(tier, [...(rowsByTier.get(tier) ?? []), ...rows]);

  for (const table of refs.flatMap((ref) => ref.tables.flatMap((id) => tables.get(id) ?? []))) {
    add("main", table.tableRows ?? []);

    for (const tier of table.subTables ?? []) {
      add(tier.type, tier.tableRows ?? []);
    }
  }

  return rowsByTier;
}

function amountOf(rows: LootRow[]): ValueRange {
  return {
    min: Math.min(...rows.map((row) => row.rowMinimumAmount)),
    max: Math.max(...rows.map((row) => row.rowMaximumAmount)),
  };
}

function kindOf(keywords: string[]): ChestKind {
  if (keywords.includes("skilling_chest")) {
    return "skilling";
  }

  return keywords.includes("regional_chest") ? "regional" : "other";
}
