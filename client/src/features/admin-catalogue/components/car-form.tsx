"use client";

import { CarFront } from "lucide-react";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { FUELS, TRANSMISSIONS } from "@/services/fairquote";
import type { CatalogueState } from "../hooks/use-catalogue";

const fuelOptions = FUELS.map((fuel) => ({
  value: fuel,
  label: fuel[0]!.toUpperCase() + fuel.slice(1),
}));
const transmissionOptions = TRANSMISSIONS.map((t) => ({
  value: t,
  label: t === "manual" ? "Manual" : "Automatic",
}));

/** Add a car we can price (view). Its ex-showroom price is published separately. */
export function CarForm({ state }: { state: CatalogueState }) {
  const { carForm: form, addingCar, onAddCar } = state;
  const { control } = form;
  return (
    <SectionCard
      icon={CarFront}
      title="Add a car"
      description="Then publish its ex-showroom price on the Publish prices page so buyers can price it."
    >
      <Form {...form}>
        <form
          onSubmit={(event) => void onAddCar(event)}
          className="grid gap-5 sm:grid-cols-2"
          noValidate
        >
          <TextField control={control} name="brand" label="Brand" placeholder="Mahindra" />
          <TextField control={control} name="model" label="Model" placeholder="Thar Roxx" />
          <TextField control={control} name="name" label="Variant" placeholder="MX1" />
          <TextField
            control={control}
            name="id"
            label="Id (optional)"
            description="Made from model and variant when empty."
          />
          <SelectField control={control} name="fuel" label="Fuel" options={fuelOptions} />
          <SelectField
            control={control}
            name="transmission"
            label="Gearbox"
            options={transmissionOptions}
          />
          <div className="sm:col-span-2">
            <Button type="submit" disabled={addingCar}>
              {addingCar ? "Adding…" : "Add car"}
            </Button>
          </div>
        </form>
      </Form>
    </SectionCard>
  );
}
