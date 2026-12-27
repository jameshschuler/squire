import type { RouteView } from "@squire/api/recipe-book";
import type { GearSearch } from "@/lib/gear-search";
import type { GearTarget } from "@/lib/gear-targets";
import { TRAVEL, travelOption } from "@/lib/travel";
import { ChatAnswer } from "./ChatAnswer";
import { ChatMessage } from "./ChatMessage";
import { TargetAnswer } from "./TargetAnswer";
import { TargetQuestion } from "./TargetQuestion";
import { TravelStep } from "./TravelStep";

interface TargetStepProps {
  targets: GearTarget[];
  routes: RouteView[];
  target: GearTarget | undefined;
  search: GearSearch;
  onChange: (answers: GearSearch) => void;
}

export function TargetStep({ targets, routes, target, search, onChange }: TargetStepProps) {
  const traveling = search.target === TRAVEL;
  const choose = (key: string | undefined) =>
    onChange({ target: key, from: undefined, to: undefined, location: undefined, goals: undefined });

  return (
    <>
      <ChatMessage wide={!target && !traveling}>
        <p>What do you want to do?</p>
        {!target && !traveling && <TargetQuestion targets={targets} travel={travelOption(routes)} onChoose={choose} />}
      </ChatMessage>
      {traveling && (
        <>
          <ChatAnswer label="Travel" onChange={() => choose(undefined)} />
          <TravelStep routes={routes} from={search.from} to={search.to} onChoose={onChange} />
        </>
      )}
      {target && !traveling && <TargetAnswer target={target} onChange={() => choose(undefined)} />}
    </>
  );
}
