"use client";

import { TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import type { CatalogueState } from "../hooks/use-catalogue";

/** Add or edit one showroom (view). */
export function ShowroomForm({ state }: { state: CatalogueState }) {
  const { showroomForm: form, editing, savingShowroom, onSaveShowroom, cancelEdit } = state;
  const { control } = form;
  const isNew = editing.mode === "new";

  return (
    <SectionCard
      title={isNew ? "Add a showroom" : `Edit ${form.getValues("name")}`}
      description="Its map position comes from the pincode. Buyers see it on the Showrooms page once it has a quote."
    >
      <Form {...form}>
        <form
          onSubmit={(event) => void onSaveShowroom(event)}
          className="grid gap-5 sm:grid-cols-2"
          noValidate
        >
          <TextField control={control} name="brand" label="Brand" placeholder="Mahindra" />
          <TextField
            control={control}
            name="name"
            label="Showroom name"
            placeholder="Metro Motors"
          />
          <TextField control={control} name="address" label="Address" className="sm:col-span-2" />
          <TextField control={control} name="area" label="Area" placeholder="Miyapur" />
          <TextField
            control={control}
            name="pincode"
            label="Pincode"
            inputMode="numeric"
            placeholder="500049"
          />
          <TextField
            control={control}
            name="phone"
            label="Phone"
            type="tel"
            placeholder="040 2345 6789"
          />
          <TextField control={control} name="whatsapp" label="WhatsApp (optional)" type="tel" />
          <TextField control={control} name="email" label="Email (optional)" type="email" />
          <TextField
            control={control}
            name="website"
            label="Website (optional)"
            type="url"
            placeholder="https://"
          />
          <TextField
            control={control}
            name="openingHours"
            label="Opening hours (optional)"
            placeholder="Mon–Sat 9:30–19:30"
          />
          <TextField
            control={control}
            name="latitude"
            label="Latitude (optional)"
            inputMode="decimal"
            placeholder="17.4968"
            description="Leave both empty to use the pincode’s centre."
          />
          <TextField
            control={control}
            name="longitude"
            label="Longitude (optional)"
            inputMode="decimal"
            placeholder="78.3614"
          />
          {isNew && (
            <TextField
              control={control}
              name="id"
              label="Id (optional)"
              description="Made from the name and area when left empty. Can’t be changed later."
            />
          )}
          <FormField
            control={control}
            name="isActive"
            render={({ field }) => (
              <FormItem className="flex items-center gap-3 sm:col-span-2">
                <FormControl>
                  <Switch checked={field.value} onCheckedChange={field.onChange} />
                </FormControl>
                <FormLabel className="!mt-0">Listed for buyers</FormLabel>
              </FormItem>
            )}
          />
          <div className="flex gap-3 sm:col-span-2">
            <Button type="submit" disabled={savingShowroom}>
              {savingShowroom ? "Saving…" : isNew ? "Add showroom" : "Save changes"}
            </Button>
            <Button type="button" variant="ghost" onClick={cancelEdit}>
              Cancel
            </Button>
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}
