"use client";

import { SpinView } from "@/components/shared/spin-view";
import { Button } from "@/components/ui/button";
import { partLabel, isSpin, photoTitle, viewLabel } from "@/lib/photo-labels";
import { creditOf } from "@/lib/photo-credit";
import { PHOTO_VIEWS, photoUrl, type AdminCar } from "@/services/fairquote";
import { useCarPhotos, type CarPhotosState } from "../hooks/use-car-photos";
import { missingParts } from "../lib/shots";
import { AddPhotos } from "./add-photos";

/** All photos of a model: what buyers see, what is still missing, and adding more. */
export function CarPhotos({ car }: { car: AdminCar }) {
  const state = useCarPhotos(car);
  return (
    <section
      aria-label={`Photos of the ${state.name}`}
      className="space-y-5 rounded-lg border bg-muted/30 p-4"
    >
      <div>
        <h3 className="text-sm font-semibold">Photos of every {state.name}</h3>
        <p className="text-xs text-muted-foreground">
          The first exterior photo stands for the car in every list.
        </p>
      </div>
      {state.failed && (
        <p role="alert" className="text-sm text-destructive">
          The photos didn’t load.
        </p>
      )}
      {PHOTO_VIEWS.map((view) => (
        <Shown key={view} view={view} state={state} />
      ))}
      <Missing state={state} />
      <AddPhotos state={state} />
    </section>
  );
}

function Shown({ view, state }: { view: (typeof PHOTO_VIEWS)[number]; state: CarPhotosState }) {
  const photos = state.photos.filter((photo) => photo.view === view);
  if (photos.length === 0) return null;
  return (
    <div>
      <h4 className="text-xs font-semibold text-muted-foreground">{viewLabel[view]}</h4>
      <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((photo, index) => (
          <li key={photo.id} className="min-w-0 space-y-1 text-xs">
            {photo.frames === null ? (
              <img
                src={photoUrl(photo.id)}
                alt={`${state.name}: ${photoTitle(photo)}`}
                crossOrigin="anonymous"
                loading="lazy"
                className="aspect-[16/10] w-full rounded-md object-cover"
              />
            ) : (
              <SpinView
                src={photoUrl(photo.id)}
                frames={photo.frames}
                label={`${state.name}, ${viewLabel[view]}`}
              />
            )}
            <p className="font-semibold">{photoTitle(photo)}</p>
            <p className="break-words text-muted-foreground">{creditOf(photo)}</p>
            <div className="-ml-2 flex flex-wrap">
              {index > 0 && !isSpin(view) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="px-2"
                  disabled={state.changing}
                  onClick={() => state.putFirst(photo.id)}
                >
                  Show first
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="px-2"
                disabled={state.changing}
                onClick={() => state.remove(photo.id)}
              >
                Take down
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What to photograph next, so that buyers see all of the car. */
function Missing({ state: { photos } }: { state: CarPhotosState }) {
  const spins = (["spin-exterior", "spin-interior"] as const).filter(
    (view) => !photos.some((photo) => photo.view === view),
  );
  const lines = [
    ["Exterior", missingParts("exterior", photos).map((part) => partLabel[part])],
    ["Interior", missingParts("interior", photos).map((part) => partLabel[part])],
    ["360°", spins.map((view) => (view === "spin-exterior" ? "exterior" : "interior"))],
  ] as const;
  const left = lines.filter(([, parts]) => parts.length > 0);
  if (left.length === 0) return null;
  return (
    <div className="text-xs">
      <h4 className="font-semibold text-muted-foreground">Still missing</h4>
      <ul className="mt-1 space-y-0.5">
        {left.map(([side, parts]) => (
          <li key={side}>
            <span className="font-semibold">{side}:</span> {parts.join(", ").toLowerCase()}
          </li>
        ))}
      </ul>
    </div>
  );
}
