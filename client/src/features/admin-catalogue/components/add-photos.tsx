"use client";

import { ImageUp, X } from "lucide-react";
import { useId } from "react";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { SpinView } from "@/components/shared/spin-view";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { isSpin, partLabel, viewLabel } from "@/lib/photo-labels";
import { cn } from "@/lib/utils";
import { PHOTO_PARTS, PHOTO_VIEWS, type PhotoPart } from "@/services/fairquote";
import type { CarPhotosState } from "../hooks/use-car-photos";
import { LEAST_FRAMES, MOST_FRAMES } from "../lib/make-spin";
import { licenceOptions, needsPage } from "../lib/photo-schema";

/** New photos, or one 360° view, all with the same author and licence. */
export function AddPhotos({ state }: { state: CarPhotosState }) {
  const id = useId();
  const { form, view, added, licence, name } = state;
  const { control } = form;
  const spin = isSpin(view);
  const busy = state.preparing || state.saving;
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void state.onSubmit(event)}
        className="space-y-4 border-t pt-4"
        noValidate
        aria-label={`Add photos of the ${name}`}
      >
        <SegmentedControl
          label="What to add"
          value={view}
          onValueChange={state.setView}
          options={PHOTO_VIEWS.map((one) => ({ value: one, label: viewLabel[one] }))}
          className="[&_[role=radiogroup]]:max-sm:grid-flow-row [&_[role=radiogroup]]:max-sm:grid-cols-2"
        />
        <p className="text-xs text-muted-foreground">
          {view === "spin-exterior" &&
            `Hold the phone sideways and film one slow walk around the car, back to where you began. Choose that video, or ${String(LEAST_FRAMES)} to ${String(MOST_FRAMES)} photos taken all round.`}
          {view === "spin-interior" &&
            "Sit in the middle of the car, hold the phone sideways, and film while you turn once around slowly. Choose that video."}
          {!spin && "Hold the phone sideways. You can choose many photos at once."}
        </p>
        <div>
          <input
            id={id}
            type="file"
            multiple
            accept={cn("image/jpeg,image/png,image/webp", spin && ",video/*").replace(" ", "")}
            className="peer sr-only"
            disabled={busy}
            onChange={(event) => {
              state.choose([...(event.target.files ?? [])]);
              event.target.value = ""; // so that the same file can be chosen again
            }}
          />
          <label
            htmlFor={id}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border bg-card px-4 text-sm font-medium hover:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:cursor-wait peer-disabled:opacity-60"
          >
            <ImageUp className="size-4" aria-hidden />
            {spin ? "Choose a video or photos" : "Choose photos"}
          </label>
          {state.preparing && (
            <span role="status" className="ml-3 text-sm text-muted-foreground">
              Preparing…
            </span>
          )}
        </div>
        {state.problem && (
          <p role="alert" className="text-sm text-destructive">
            {state.problem}
          </p>
        )}
        {added.length > 0 && <Added state={state} />}
        <p className="text-xs text-muted-foreground">
          Only photos we may use. Not from CarWale, CarDekho or a maker’s site without their
          permission. A licence with NC (no business use) or ND (no changes) doesn’t work either.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            control={control}
            name="licence"
            label="Why we may show it"
            options={licenceOptions}
          />
          <TextField control={control} name="author" label="Who took it" />
          <TextField
            control={control}
            name="sourceUrl"
            type="url"
            label={needsPage(licence) ? "Its page" : "Its page (optional)"}
            placeholder="https://commons.wikimedia.org/wiki/File:…"
            className="sm:col-span-2"
          />
          {licence === "permission" && (
            <TextField
              control={control}
              name="permission"
              label="Who allowed it, and when"
              description="Buyers don’t see this."
              className="sm:col-span-2"
            />
          )}
        </div>
        <FormField
          control={control}
          name="rightCar"
          render={({ field }) => (
            <FormItem className="space-y-1">
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  ref={field.ref}
                  name={field.name}
                  checked={field.value}
                  onBlur={field.onBlur}
                  onChange={(event) => field.onChange(event.target.checked)}
                  className="size-4 shrink-0 accent-primary"
                />
                This is the {name} sold in India today, not an older one
              </label>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" size="sm" disabled={busy}>
          {state.saving ? "Saving…" : spin ? "Save the 360° view" : "Save photos"}
        </Button>
      </form>
    </Form>
  );
}

/** What was chosen, to look at before it is saved: is it sharp, and what does it show? */
function Added({ state: { added, view, setPart, drop, saving, name } }: { state: CarPhotosState }) {
  const [first] = added;
  if (first && first.frames !== null) {
    return (
      <div className="max-w-md">
        <SpinView
          key={first.key}
          src={first.preview}
          frames={first.frames}
          label={`New: ${name}, ${viewLabel[view]}`}
        />
      </div>
    );
  }
  const parts: readonly PhotoPart[] =
    view === "interior" ? PHOTO_PARTS.interior : PHOTO_PARTS.exterior;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {added.map(({ key, preview, part }, index) => (
        <li key={key} className="relative min-w-0">
          <img
            src={preview}
            alt={`New photo ${String(index + 1)}`}
            className="aspect-[16/10] w-full rounded-md object-cover"
          />
          <button
            type="button"
            aria-label={`Leave out new photo ${String(index + 1)}`}
            disabled={saving}
            onClick={() => drop(key)}
            className="absolute right-1.5 top-1.5 flex size-8 cursor-pointer items-center justify-center rounded-full bg-card/95 shadow"
          >
            <X className="size-4" aria-hidden />
          </button>
          <select
            aria-label={`What new photo ${String(index + 1)} shows`}
            value={part ?? "other"}
            disabled={saving}
            onChange={(event) => setPart(key, event.target.value as PhotoPart)}
            className="mt-1.5 h-9 w-full cursor-pointer rounded-md border bg-card px-2 text-sm"
          >
            {parts.map((one) => (
              <option key={one} value={one}>
                {partLabel[one]}
              </option>
            ))}
          </select>
        </li>
      ))}
    </ul>
  );
}
