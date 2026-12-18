import type { ReactNode } from "react";
import { GameIcon } from "@/components/shared/GameIcon";
import { cn } from "@/lib/utils";

interface IconTileProps {
  icon: string;
  iconSize: number;
  missing?: boolean;
  corner?: ReactNode;
  className?: string;
}

export function IconTile({ icon, iconSize, missing = false, corner, className }: IconTileProps) {
  return (
    <span
      className={cn(
        "relative flex aspect-square shrink-0 items-center justify-center rounded-md border bg-muted/30",
        className,
      )}
    >
      <GameIcon path={icon} size={iconSize} className={cn(missing && "opacity-25 brightness-0 dark:invert")} />
      {corner ? (
        <span
          aria-hidden
          className="absolute right-1 bottom-0.5 text-[10px] text-muted-foreground tabular-nums [&>svg]:mb-0.5 [&>svg]:size-3"
        >
          {corner}
        </span>
      ) : null}
    </span>
  );
}
