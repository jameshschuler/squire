import { createFileRoute } from "@tanstack/react-router";
import { LocationDetail } from "@/components/locations/LocationDetail";
import { GameDataStatus } from "@/components/shared/GameDataStatus";
import { useGameDataContext } from "@/contexts/game-data-context";

export const Route = createFileRoute("/locations_/$locationId")({
  component: LocationPage,
});

function LocationPage() {
  const { locationId } = Route.useParams();
  const state = useGameDataContext();

  if (state.status !== "ready") {
    return <GameDataStatus state={state} />;
  }

  const location = state.book.locations.find((option) => option.id === locationId);

  if (!location) {
    return <p className="py-8 text-center text-muted-foreground">Location not found.</p>;
  }

  return <LocationDetail location={location} />;
}
