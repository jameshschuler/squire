import { Check } from "lucide-react";
import { IconTile } from "@/components/shared/IconTile";
import { useCharacterContext } from "@/contexts/character-context";
import { formatCompactNumber } from "@/lib/format";
import { heldCount, ownedLabel } from "@/lib/owned-items";

interface ItemIconTileProps {
  itemId: string;
  icon: string;
  isCollectible: boolean;
}

export function ItemIconTile({ itemId, icon, isCollectible }: ItemIconTileProps) {
  const { character } = useCharacterContext();

  if (!character) {
    return <IconTile icon={icon} iconSize={48} className="size-16" />;
  }

  const label = ownedLabel(character, itemId, isCollectible);
  const count = isCollectible ? 0 : heldCount(character, itemId);
  const found = isCollectible && character.collectibles.includes(itemId);

  return (
    <div title={label} className="relative shrink-0">
      <IconTile
        icon={icon}
        iconSize={48}
        corner={found ? <Check /> : count > 0 && formatCompactNumber(count)}
        className="size-16"
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}
