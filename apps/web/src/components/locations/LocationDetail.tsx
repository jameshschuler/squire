import type { LocationPage } from "@squire/api/recipe-book";
import { ActivityListItem } from "@/components/activities/ActivityListItem";
import { BackButton } from "@/components/layout/BackButton";
import { GameIcon } from "@/components/shared/GameIcon";
import { Section } from "@/components/shared/Section";
import { Badge } from "@/components/ui/badge";
import { formatRegion } from "@/lib/format";
import { LocationServiceRow } from "./LocationServiceRow";

export function LocationDetail({ location }: { location: LocationPage }) {
  return (
    <article className="space-y-6 pt-2">
      <BackButton />
      <header className="space-y-3">
        <h1 className="flex min-w-0 items-center gap-3 text-2xl font-semibold">
          <GameIcon path={location.icon} size={48} />
          {location.name}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Badge variant="secondary">{formatRegion(location.region)}</Badge>
          {location.keywords.map((keyword) => (
            <Badge key={keyword} variant="outline" className="font-normal">
              {keyword}
            </Badge>
          ))}
        </div>
      </header>

      <Section title="Crafting service bonuses">
        {location.services.length > 0 ? (
          <ul className="divide-y">
            {location.services.map((service) => (
              <LocationServiceRow key={service.id} service={service} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No crafting service here gives a bonus.</p>
        )}
      </Section>

      {location.activities.length > 0 && (
        <Section title="Activities">
          <ul className="divide-y">
            {location.activities.map((activity) => (
              <ActivityListItem key={activity.id} activity={activity} />
            ))}
          </ul>
        </Section>
      )}
    </article>
  );
}
