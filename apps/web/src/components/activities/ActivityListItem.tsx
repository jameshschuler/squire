import { Link } from "@tanstack/react-router";
import type { ActivitySummary } from "@squire/api/recipe-book";
import { GameIcon } from "@/components/shared/GameIcon";
import { formatSkillLevels } from "@/lib/format";

export function ActivityListItem({ activity }: { activity: ActivitySummary }) {
  return (
    <li>
      <Link
        to="/activities/$activityId"
        params={{ activityId: activity.id }}
        className="flex items-center gap-3 py-2.5"
      >
        <GameIcon path={activity.icon} />
        <span className="min-w-0">
          <span className="block font-medium">{activity.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{formatSkillLevels(activity.skills)}</span>
        </span>
      </Link>
    </li>
  );
}
