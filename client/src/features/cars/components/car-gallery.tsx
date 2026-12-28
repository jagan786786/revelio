"use client";

import { Maximize2, X } from "lucide-react";
import { useRef, useState } from "react";

import { LinkedCredit } from "@/components/shared/car-photo";
import { SpinView } from "@/components/shared/spin-view";
import { isSpin, viewLabel } from "@/lib/photo-labels";
import { cn } from "@/lib/utils";
import { photoUrl, type CarPhoto, type PhotoView } from "@/services/fairquote";
import { galleryTabs } from "../lib/gallery";
import { PhotoTrack } from "./photo-track";

/** All we have of a car: photos outside and inside, and the 360° views that turn. */
export function CarGallery({ photos, name }: { photos: CarPhoto[]; name: string }) {
  const [chosen, setChosen] = useState<PhotoView | null>(null);
  const [large, setLarge] = useState(false);
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = galleryTabs(photos);
  const tab = tabs.find(({ view }) => view === chosen) ?? tabs[0];
  if (!tab) return null;
  const { view } = tab;
  const [spin] = tab.photos;

  return (
    <section aria-label={`Photos of the ${name}`} className="min-w-0">
      {tabs.length > 1 && (
        <div role="group" aria-label="Which photos" className="mb-3 flex flex-wrap gap-2">
          {tabs.map((one) => (
            <button
              key={one.view}
              type="button"
              aria-pressed={one.view === view}
              onClick={() => {
                setChosen(one.view);
                setIndex(0);
              }}
              className={cn(
                "h-10 cursor-pointer rounded-full border bg-card px-4 text-sm font-semibold hover:border-ink",
                one.view === view && "border-ink bg-ink text-white",
              )}
            >
              {viewLabel[one.view]}
              {!isSpin(one.view) && (
                <span className="ml-1.5 font-normal tabular-nums opacity-75">
                  {one.photos.length}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
      {isSpin(view) && spin ? (
        <>
          <SpinView
            key={spin.id}
            src={photoUrl(spin.id)}
            frames={spin.frames ?? 1}
            label={`${name}, ${view === "spin-interior" ? "interior" : "exterior"}`}
          />
          <p className="text-xs text-muted-foreground">
            <LinkedCredit photo={spin} />
          </p>
        </>
      ) : (
        <PhotoTrack
          key={view}
          photos={tab.photos}
          name={name}
          onShown={setIndex}
          corner={
            <button
              type="button"
              aria-label="Show on the full screen"
              onClick={() => {
                setLarge(true);
                dialog.current?.showModal();
              }}
              className="absolute right-3 top-3 flex size-11 cursor-pointer items-center justify-center rounded-full bg-card/95 text-ink shadow-md hover:text-primary"
            >
              <Maximize2 className="size-5" aria-hidden />
            </button>
          }
        />
      )}
      <dialog
        ref={dialog}
        aria-label={`Photos of the ${name}, large`}
        onClose={() => setLarge(false)}
        className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none bg-ink p-3 text-white backdrop:bg-ink sm:p-6"
      >
        {large && (
          <PhotoTrack
            photos={tab.photos}
            name={name}
            start={index}
            whole
            corner={
              <button
                type="button"
                autoFocus
                aria-label="Close"
                onClick={() => dialog.current?.close()}
                className="absolute right-1 top-1 flex size-11 cursor-pointer items-center justify-center rounded-full bg-card text-ink shadow-md hover:text-primary focus-visible:outline-white"
              >
                <X className="size-5" aria-hidden />
              </button>
            }
          />
        )}
      </dialog>
    </section>
  );
}
