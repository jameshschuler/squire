import { Link } from "@tanstack/react-router";
import type { ChestSource } from "@squire/api/recipe-book";
import { GameIcon } from "@/components/shared/GameIcon";

export function ChestSourceRow({ source }: { source: ChestSource }) {
  return (
    <Link to="/items/$itemId" params={{ itemId: source.id }} className="flex items-center gap-3">
      <GameIcon path={source.icon} />
      <p className="font-medium">{source.name}</p>
    </Link>
  );
}
