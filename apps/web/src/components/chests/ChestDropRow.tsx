import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import type { ChestDrop } from "@squire/api/recipe-book";
import { GameIcon } from "@/components/shared/GameIcon";
import { formatAmount, formatOpenChance } from "@/lib/drop-rates";

export function ChestDropRow({ drop, owned }: { drop: ChestDrop; owned: boolean }) {
  return (
    <li>
      <Link to="/items/$itemId" params={{ itemId: drop.id }} className="flex items-center gap-3 py-2">
        <GameIcon path={drop.icon} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">
            {formatAmount(drop.amount)} × {drop.name}
          </span>
          <span className="block text-sm text-muted-foreground">{formatOpenChance(drop.chance)}</span>
        </span>
        {owned && <Check aria-label="Owned" className="size-4 shrink-0 text-muted-foreground" />}
      </Link>
    </li>
  );
}
