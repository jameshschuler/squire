import { Link } from "@tanstack/react-router";
import type { ChestView } from "@squire/api/recipe-book";
import { Section } from "@/components/shared/Section";
import { useOwnedItemIds } from "@/hooks/useOwnedItemIds";
import { chestProgress, tierLabel } from "@/lib/chest-drops";
import { collectionProgress } from "@/lib/collectibles";
import { formatAmount, formatOpenChance } from "@/lib/drop-rates";
import { ChestDropRow } from "./ChestDropRow";

export function ChestDrops({ chest }: { chest: ChestView }) {
  const owned = useOwnedItemIds();
  const progress = owned ? chestProgress(chest, owned) : null;
  const title = progress ? `Drops · ${collectionProgress(progress.owned, progress.total)} owned` : "Drops";

  return (
    <Section title={title}>
      <p className="text-sm text-muted-foreground">
        {chest.rolls} rolls per open. Chances are per chest opened.
        {!owned && (
          <>
            {" "}
            <Link to="/character" className="underline underline-offset-2 hover:text-foreground">
              Import your character
            </Link>{" "}
            to see what you own.
          </>
        )}
      </p>
      {chest.coins && (
        <p className="flex items-baseline justify-between gap-3 py-2">
          <span className="font-medium">{formatAmount(chest.coins.amount)} coins</span>
          <span className="shrink-0 text-sm text-muted-foreground">{formatOpenChance(chest.coins.chance)}</span>
        </p>
      )}
      {chest.tiers.map((tier) => (
        <div key={tier.tier} className="pt-2">
          <h3 className="text-xs font-medium text-muted-foreground">{tierLabel(tier.tier)}</h3>
          <ul className="divide-y">
            {tier.items.map((drop) => (
              <ChestDropRow key={drop.id} drop={drop} owned={owned?.has(drop.id) ?? false} />
            ))}
          </ul>
        </div>
      ))}
    </Section>
  );
}
