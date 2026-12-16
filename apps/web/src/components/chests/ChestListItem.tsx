import { Link } from "@tanstack/react-router";
import type { ChestView } from "@squire/api/recipe-book";
import { GameIcon } from "@/components/shared/GameIcon";
import { chestProgress } from "@/lib/chest-drops";
import { collectionProgress } from "@/lib/collectibles";

export function ChestListItem({ chest, owned }: { chest: ChestView; owned: Set<string> | null }) {
  const progress = owned ? chestProgress(chest, owned) : null;

  return (
    <li>
      <Link to="/items/$itemId" params={{ itemId: chest.id }} className="flex items-center gap-3 py-2.5">
        <GameIcon path={chest.icon} />
        <span className="min-w-0 flex-1 truncate font-medium">{chest.name}</span>
        {progress && (
          <span className="shrink-0 text-sm text-muted-foreground">
            {collectionProgress(progress.owned, progress.total)} owned
          </span>
        )}
      </Link>
    </li>
  );
}
