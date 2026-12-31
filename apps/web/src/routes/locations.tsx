import { createFileRoute } from "@tanstack/react-router";
import { LocationSearch } from "@/components/locations/LocationSearch";
import { PageSwitch } from "@/components/shared/PageSwitch";
import { ACTIVITY_PAGES } from "@/lib/layout";
import { validateLocationSearch } from "@/lib/list-search";

export const Route = createFileRoute("/locations")({
  validateSearch: validateLocationSearch,
  component: LocationsPage,
});

function LocationsPage() {
  const { q: query = "", region } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <>
      <PageSwitch label="Activity pages" pages={ACTIVITY_PAGES} />
      <LocationSearch
        query={query}
        region={region}
        onQueryChange={(value) => navigate({ search: (prev) => ({ ...prev, q: value || undefined }), replace: true })}
        onRegionChange={(value) => navigate({ search: (prev) => ({ ...prev, region: value }), replace: true })}
      />
    </>
  );
}
