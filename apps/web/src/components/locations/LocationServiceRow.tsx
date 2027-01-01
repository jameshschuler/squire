import type { LocationService } from "@squire/api/recipe-book";
import { EffectTable } from "@/components/shared/EffectTable";
import { GameIcon } from "@/components/shared/GameIcon";

export function LocationServiceRow({ service }: { service: LocationService }) {
  return (
    <li className="space-y-1 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <GameIcon path={service.icon} />
        <span className="min-w-0 truncate font-medium">{service.name}</span>
      </div>
      <EffectTable effects={service.effects} />
    </li>
  );
}
