import { useMemo } from "react";
import type { RouteView } from "@squire/api/recipe-book";
import { formatNumber } from "@/lib/format";
import { shortestTrip, travelStops } from "@/lib/travel";
import { ChatAnswer } from "./ChatAnswer";
import { ChatMessage } from "./ChatMessage";
import { StopQuestion } from "./StopQuestion";

interface TravelStepProps {
  routes: RouteView[];
  from: string | undefined;
  to: string | undefined;
  onChoose: (stops: { from: string | undefined; to: string | undefined }) => void;
}

export function TravelStep({ routes, from, to, onChoose }: TravelStepProps) {
  const stops = useMemo(() => travelStops(routes), [routes]);
  const origin = stops.find((stop) => stop.id === from);
  const destinations = useMemo(() => stops.filter((stop) => stop.id !== from), [stops, from]);
  const trip = useMemo(() => (from && to ? shortestTrip(routes, from, to) : null), [routes, from, to]);
  const destination = trip ? trip.stops[trip.stops.length - 1] : undefined;

  return (
    <>
      <ChatMessage>
        <p>From where?</p>
        {!origin && <StopQuestion stops={stops} onChoose={(id) => onChoose({ from: id, to: undefined })} />}
      </ChatMessage>
      {origin && (
        <>
          <ChatAnswer
            label={origin.name}
            hint={origin.region}
            onChange={() => onChoose({ from: undefined, to: undefined })}
          />
          <ChatMessage>
            <p>To where?</p>
            {!destination && (
              <StopQuestion stops={destinations} onChoose={(id) => onChoose({ from: origin.id, to: id })} />
            )}
          </ChatMessage>
        </>
      )}
      {origin && trip && destination && (
        <ChatAnswer
          label={destination.name}
          hint={`${formatNumber(trip.distance)} base steps`}
          onChange={() => onChoose({ from: origin.id, to: undefined })}
        />
      )}
    </>
  );
}
