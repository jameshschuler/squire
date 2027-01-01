import { Link } from "@tanstack/react-router";
import type { LocationPage } from "@squire/api/recipe-book";
import { GameIcon } from "@/components/shared/GameIcon";
import { locationSubtitle } from "@/lib/locations";

export function LocationListItem({ location }: { location: LocationPage }) {
  return (
    <li>
      <Link to="/locations/$locationId" params={{ locationId: location.id }} className="flex items-center gap-3 py-2.5">
        <GameIcon path={location.icon} />
        <span className="min-w-0">
          <span className="block font-medium">{location.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{locationSubtitle(location)}</span>
        </span>
      </Link>
    </li>
  );
}
