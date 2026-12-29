"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Loader2, LocateFixed, MapPin } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { placeSearchQuery, statesQuery, type Place } from "@/services/fairquote";
import { cn } from "@/lib/utils";
import { useMyPlace } from "../hooks/use-my-place";

/** Choosing where you are: found from the phone, or by town, area or pincode. */
export function PlaceChooser({
  current,
  onChoose,
}: {
  /** The pincode chosen now, when changing it. */
  current?: string | null;
  onChoose: (pincode: string) => Promise<void>;
}) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const [state, setState] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const { data: states, isError: statesFailed, refetch } = useQuery(statesQuery());
  const asked = useDebouncedValue(typed.trim());
  const search = useQuery(placeSearchQuery(asked, state));
  const found = asked.length >= 2 ? search.data : undefined;

  const save = async ({ pincode, locality, stateName }: Place) => {
    setSaving(pincode);
    try {
      await onChoose(pincode);
      toast.success(`Your location is ${locality}, ${stateName}`);
    } catch {
      toast.error("Couldn’t save your location. Check your connection and try again.");
    } finally {
      setSaving(null);
    }
  };
  const mine = useMyPlace((place) => void save(place));

  return (
    <SectionCard
      icon={MapPin}
      className="max-w-3xl"
      title="Your location"
      description="Prices, road tax and showrooms are for this place. You can change it at any time."
    >
      <Button
        type="button"
        size="lg"
        className="h-11 w-full sm:w-auto"
        disabled={mine.looking || saving !== null}
        onClick={mine.find}
      >
        {mine.looking ? <Loader2 className="animate-spin" /> : <LocateFixed />}
        {mine.looking ? "Finding you…" : "Use my current location"}
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">
        We use it once to find your pincode, and don’t keep it.
      </p>
      {mine.problem && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {mine.problem}
        </p>
      )}

      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>

      {statesFailed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          The list of places didn’t load.
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div role="group" aria-label="State" className="flex flex-wrap gap-2">
          {states?.map(({ code, name }) => (
            <button
              key={code}
              type="button"
              aria-pressed={state === code}
              onClick={() => setState(state === code ? null : code)}
              className={cn(
                "min-h-9 rounded-full border px-3.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                state === code
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card hover:bg-muted",
              )}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 space-y-1.5">
        <Label htmlFor={id}>City, area or pincode</Label>
        <Input
          id={id}
          type="search"
          autoComplete="off"
          maxLength={60}
          placeholder="e.g. Bhubaneswar or 751001"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          className="h-11"
        />
      </div>

      <div aria-live="polite" className="mt-2">
        {search.isError && asked.length >= 2 && (
          <p className="py-3 text-sm text-danger">The search didn’t work. Please try again.</p>
        )}
        {found?.length === 0 && (
          <p className="py-3 text-sm text-muted-foreground">
            Nothing found for “{asked}”
            {state && ` in ${states?.find((one) => one.code === state)?.name ?? "this state"}`}. Try
            the pincode.
          </p>
        )}
        {found && found.length > 0 && (
          <ul aria-label="Places found" className="divide-y rounded-lg border">
            {found.map((place) => (
              <li key={place.pincode}>
                <button
                  type="button"
                  disabled={saving !== null}
                  onClick={() => void save(place)}
                  className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {place.locality}
                      {place.pincode === current && " · your location now"}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {place.district}, {place.stateName}
                    </span>
                  </span>
                  <span className="tabular-nums text-muted-foreground">{place.pincode}</span>
                  {saving === place.pincode ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}
