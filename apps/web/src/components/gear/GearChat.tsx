import { useMemo } from "react";
import { RotateCcw } from "lucide-react";
import type { RecipeBook } from "@squire/api/recipe-book";
import { BEST_IN_GAME, goalOf, type GearData, type PlayerProfile } from "@walkscape-community/gear-optimizer";
import { Button } from "@/components/ui/button";
import { useCharacterContext } from "@/contexts/character-context";
import { useGearSearchLog } from "@/hooks/useGearSearchLog";
import { useGearSuggestion } from "@/hooks/useGearSuggestion";
import {
  BEST_LOCATION,
  asksLocation,
  gearTargets,
  goalsFor,
  optimizeTarget,
  recommendedGoals,
  tieBreakersFor,
} from "@/lib/gear-targets";
import { MAX_GOALS, parseGoals, type GearSearch } from "@/lib/gear-search";
import { TRAVEL, travelTargetFor } from "@/lib/travel";
import { ChatAnswer } from "./ChatAnswer";
import { ChatMessage } from "./ChatMessage";
import { LocationStep } from "./LocationStep";
import { PriorityQuestion } from "./PriorityQuestion";
import { GearResult } from "./GearResult";
import { NoCharacterNote } from "./NoCharacterNote";
import { TargetStep } from "./TargetStep";

interface GearChatProps {
  book: RecipeBook;
  gear: GearData;
  search: GearSearch;
  onSearchChange: (search: GearSearch) => void;
}

export function GearChat({ book, gear, search, onSearchChange }: GearChatProps) {
  const { character } = useCharacterContext();
  const targets = useMemo(() => gearTargets(book), [book]);
  const traveling = search.target === TRAVEL;
  const target = useMemo(
    () =>
      traveling
        ? travelTargetFor(book.routes, search.from, search.to)
        : targets.find((option) => option.key === search.target),
    [traveling, book.routes, targets, search.from, search.to, search.target],
  );
  const askLocation = target ? asksLocation(target) : false;
  const location =
    search.location === BEST_LOCATION || target?.locations.some((option) => option.id === search.location)
      ? search.location
      : undefined;
  const locationAnswered = !askLocation || location !== undefined;
  const allowedGoals = useMemo(() => (target ? goalsFor(target) : []), [target]);
  const goals = useMemo(
    () =>
      parseGoals(
        search.goals,
        allowedGoals.map((allowedGoal) => allowedGoal.id),
      ),
    [search.goals, allowedGoals],
  );
  const profile = useMemo<PlayerProfile>(
    () => (character ? { kind: "character", character } : BEST_IN_GAME),
    [character],
  );
  const optimize = useMemo(
    () => (target && locationAnswered && goals.length > 0 ? optimizeTarget(target, location) : null),
    [target, locationAnswered, goals.length, location],
  );
  const tieBreakers = useMemo(() => (target ? tieBreakersFor(target, goals) : []), [target, goals]);
  const suggestion = useGearSuggestion(gear, profile, optimize, goals, tieBreakers);
  const { solution, failed } = suggestion;

  useGearSearchLog(
    { target, location, goals, withCharacter: character !== null, bookVersion: book.version },
    suggestion,
  );

  const update = (answers: GearSearch) => onSearchChange({ ...search, ...answers });

  return (
    <div className="space-y-3">
      {(target || traveling) && (
        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={() => onSearchChange({})}>
            <RotateCcw />
            Start over
          </Button>
        </div>
      )}
      <TargetStep targets={targets} routes={book.routes} target={target} search={search} onChange={update} />

      {target && !traveling && (
        <LocationStep
          gear={gear}
          profile={profile}
          target={target}
          location={location}
          bestAt={solution?.location ?? null}
          onChoose={(location) => update({ location })}
        />
      )}

      {target && locationAnswered && (
        <>
          <ChatMessage>
            <p>What matters most? Pick up to {MAX_GOALS}, in order.</p>
            {goals.length === 0 && (
              <PriorityQuestion
                goals={allowedGoals}
                recommended={recommendedGoals(target)}
                onChoose={(picked) => update({ goals: picked.join(",") })}
              />
            )}
          </ChatMessage>
          {goals.length > 0 && (
            <ChatAnswer
              label={goals.map((id) => goalOf(id).label).join(" › ")}
              onChange={() => update({ goals: undefined })}
            />
          )}
        </>
      )}

      {target && optimize && !character && <NoCharacterNote />}

      {target && optimize && (
        <GearResult
          gear={gear}
          profile={profile}
          target={target}
          optimize={optimize}
          solution={solution}
          failed={failed}
        />
      )}
    </div>
  );
}
