import { createFileRoute } from "@tanstack/react-router";
import { ActivitySearch } from "@/components/activities/ActivitySearch";
import { PageSwitch } from "@/components/shared/PageSwitch";
import { ACTIVITY_PAGES } from "@/lib/layout";
import { validateListSearch } from "@/lib/list-search";

export const Route = createFileRoute("/activities")({
  validateSearch: validateListSearch,
  component: ActivitiesPage,
});

function ActivitiesPage() {
  const { q: query = "", skill } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <>
      <PageSwitch label="Activity pages" pages={ACTIVITY_PAGES} />
      <ActivitySearch
        query={query}
        skill={skill}
        onQueryChange={(value) => navigate({ search: (prev) => ({ ...prev, q: value || undefined }), replace: true })}
        onSkillChange={(value) => navigate({ search: (prev) => ({ ...prev, skill: value }), replace: true })}
      />
    </>
  );
}
