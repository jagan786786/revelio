"use client";

import { ImageUp } from "lucide-react";
import { useId } from "react";

import { CarPhoto } from "@/components/shared/car-photo";
import { SelectField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { Form, FormField, FormItem, FormMessage } from "@/components/ui/form";
import type { AdminCar } from "@/services/fairquote";
import { useCarPhoto } from "../hooks/use-car-photo";
import { licenceOptions, needsPage } from "../lib/photo-schema";

/** One real photo for a model, with whose it is and why we may show it. */
export function CarPhotoForm({ car }: { car: AdminCar }) {
  const id = useId();
  const state = useCarPhoto(car);
  const { form, preview, problem, licence, busy } = state;
  const { control } = form;
  const name = `${car.brand} ${car.model}`;
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void state.onSubmit(event)}
        className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-[14rem_1fr]"
        noValidate
        aria-label={`Photo of the ${name}`}
      >
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Photo of every {name}</h3>
          {preview ? (
            <img
              src={preview}
              alt={`The new photo of the ${name}`}
              className="aspect-[16/10] w-full rounded-lg object-cover"
            />
          ) : (
            <CarPhoto photo={car.photo} name={name} model={car.model} className="rounded-lg" />
          )}
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="peer sr-only"
            onChange={(event) => {
              state.choose(event.target.files?.[0]);
              event.target.value = ""; // so that the same file can be chosen again
            }}
          />
          <label
            htmlFor={id}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border bg-card px-3 text-sm font-medium hover:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
          >
            <ImageUp className="size-4" aria-hidden /> Choose a photo
          </label>
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          {car.photo && !preview && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={state.remove}>
              Take this photo down
            </Button>
          )}
        </div>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Only a photo we may use. Not from CarWale, CarDekho or a maker’s site without their
            permission. A licence with NC (no business use) or ND (no changes) doesn’t work either.
          </p>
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
          <FormField
            control={control}
            name="rightCar"
            render={({ field }) => (
              <FormItem className="space-y-1 sm:col-span-2">
                <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    ref={field.ref}
                    name={field.name}
                    checked={field.value}
                    onBlur={field.onBlur}
                    onChange={(event) => field.onChange(event.target.checked)}
                    className="size-4 accent-primary"
                  />
                  This is the {name} sold in India today, not an older one
                </label>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? "Saving…" : "Save photo"}
            </Button>
          </div>
        </div>
      </form>
    </Form>
  );
}
