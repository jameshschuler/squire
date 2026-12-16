import { createFileRoute } from "@tanstack/react-router";
import { ChestSearch } from "@/components/chests/ChestSearch";
import { validateListSearch } from "@/lib/list-search";

export const Route = createFileRoute("/_items/chests")({
  validateSearch: validateListSearch,
  component: ChestsPage,
});

function ChestsPage() {
  const { q: query = "" } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <ChestSearch
      query={query}
      onQueryChange={(value) => navigate({ search: (prev) => ({ ...prev, q: value || undefined }), replace: true })}
    />
  );
}
