import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  findRecipesByBlueprint,
  findRecipesByOutput,
  findRecipesByMaterial,
  type ItemWithEffects,
  type RecipeBook,
} from "@squire/api/recipe-book";
import { ChestDrops } from "@/components/chests/ChestDrops";
import { BackButton } from "@/components/layout/BackButton";
import { RecipeList } from "@/components/recipes/RecipeList";
import { Section } from "@/components/shared/Section";
import { CollectibleBadge } from "@/components/shared/CollectibleBadge";
import { GameIcon } from "@/components/shared/GameIcon";
import { QualityBadge } from "@/components/shared/QualityBadge";
import { itemRate } from "@/lib/drop-rates";
import { petHatchingFrom } from "@/lib/pets";
import { DropRateTags } from "./DropRateTags";
import { ItemEffectsSection } from "./ItemEffectsSection";
import { ItemIconTile } from "./ItemIconTile";
import { ItemKeywords } from "./ItemKeywords";
import { ItemSources } from "./ItemSources";

interface ItemDetailProps {
  item: ItemWithEffects;
  book: RecipeBook;
}

export function ItemDetail({ item, book }: ItemDetailProps) {
  const madeBy = useMemo(() => findRecipesByOutput(book.recipes, item.id), [book, item.id]);
  const usedIn = useMemo(() => findRecipesByMaterial(book.recipes, item.id), [book, item.id]);
  const unlocks = useMemo(() => findRecipesByBlueprint(book.recipes, item.id), [book, item.id]);
  const sources = book.sources[item.id] ?? [];
  const rate = itemRate(item, sources);
  const isCrafted = madeBy.length > 0;
  const hatchesInto = petHatchingFrom(book.pets, item.id);
  const chest = book.chests.find((entry) => entry.id === item.id);

  return (
    <article className="space-y-6 pt-2">
      <BackButton />
      <div className="flex items-center gap-3">
        <ItemIconTile itemId={item.id} icon={item.icon} isCollectible={item.isCollectible} />
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="min-w-0 text-2xl font-semibold">{item.name}</h1>
          {item.isCollectible ? (
            <CollectibleBadge />
          ) : (
            item.quality && !item.effects?.tiers.length && <QualityBadge quality={item.quality} />
          )}
        </div>
      </div>
      {rate && (
        <div className="-mt-3">
          <DropRateTags {...rate} />
        </div>
      )}
      {item.keywords.length > 0 && (
        <Section title="Keywords">
          <ItemKeywords keywords={item.keywords} />
        </Section>
      )}
      {hatchesInto && (
        <Section title="Hatches into">
          <Link to="/pets/$petId" params={{ petId: hatchesInto.id }} className="flex items-center gap-3 py-2">
            <GameIcon path={hatchesInto.icon} />
            <span className="font-medium">{hatchesInto.name}</span>
          </Link>
        </Section>
      )}
      {item.effects && <ItemEffectsSection key={item.id} effects={item.effects} />}
      {chest && <ChestDrops chest={chest} />}
      {isCrafted && (
        <Section title="Made by">
          <RecipeList recipes={madeBy} />
        </Section>
      )}
      {unlocks.length > 0 && (
        <Section title="Unlocks">
          <RecipeList recipes={unlocks} />
        </Section>
      )}
      {usedIn.length > 0 && (
        <Section title="Used in">
          <RecipeList recipes={usedIn} />
        </Section>
      )}
      {(!isCrafted || sources.length > 0) && (
        <Section title="Where to get it">
          <ItemSources sources={sources} />
        </Section>
      )}
    </article>
  );
}
