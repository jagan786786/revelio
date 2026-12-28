"use client";

import { CarFront, Pencil } from "lucide-react";

import { SelectField, TextField } from "@/components/shared/form-fields";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { ListState } from "@/features/admin-shell";
import type { AdminCar } from "@/services/fairquote";
import { CarPhotoForm } from "./car-photo-form";
import { useCars, useEditCarForm } from "../hooks/use-cars";
import { DETAIL_FIGURES } from "../lib/car-details";
import { bodyOptions, fuelOptions, labelOf, transmissionOptions } from "../lib/options";

type CarsState = ReturnType<typeof useCars>;

/** Every car: whether buyers see it, whether it has a price, and changing it. */
export function CarList() {
  const state = useCars();
  const { cars, total, search, setSearch, editingId } = state;
  return (
    <SectionCard
      icon={CarFront}
      title="Cars"
      description={`${String(total)} in the catalogue. Hidden cars keep their prices and quotes.`}
      bodyClassName="p-0 sm:p-0"
    >
      <div className="border-b px-5 py-3 sm:px-6">
        <Input
          type="search"
          aria-label="Search cars"
          placeholder="Brand, model or variant"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="sm:w-64"
        />
      </div>
      <ListState
        loading={state.loading}
        failed={state.failed}
        empty={cars.length === 0}
        emptyText={search === "" ? "No cars yet." : "No car matches."}
      />
      <ul className="divide-y">
        {cars.map((car) => (
          <li key={car.id} className="space-y-3 px-5 py-3 sm:px-6">
            <CarRow car={car} state={state} />
            {editingId === car.id && (
              <>
                <EditCarForm car={car} state={state} />
                <CarPhotoForm car={car} />
              </>
            )}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function CarRow({ car, state }: { car: AdminCar; state: CarsState }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold">
          {car.brand} {car.model} {car.name}{" "}
          <span className="font-normal text-muted-foreground">
            · {labelOf(fuelOptions, car.fuel)}, {labelOf(transmissionOptions, car.transmission)}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">
          {car.id} ·{" "}
          {car.pricedIn.length === 0 ? "no price" : `price in ${car.pricedIn.join(", ")}`} ·{" "}
          {car.details ? "details filled in" : "no details yet"} ·{" "}
          {car.photo ? "photo" : "no photo"}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {car.isActive && car.pricedIn.length === 0 && <Badge variant="warning">No price</Badge>}
        <Badge variant={car.isActive ? "success" : "muted"}>
          {car.isActive ? "Listed" : "Hidden"}
        </Badge>
        <Button variant="ghost" size="sm" onClick={() => state.edit(car.id)}>
          <Pencil /> Edit
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={state.saving}
          onClick={() => state.toggle(car)}
        >
          {car.isActive ? "Hide" : "List"}
        </Button>
      </div>
    </div>
  );
}

function EditCarForm({ car, state }: { car: AdminCar; state: CarsState }) {
  const { form, onSubmit } = useEditCarForm(car, state.save);
  const { control } = form;
  return (
    <Form {...form}>
      <form
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-4 rounded-lg border bg-muted/30 p-4 sm:grid-cols-3"
        noValidate
      >
        <TextField control={control} name="name" label="Variant" />
        <SelectField control={control} name="fuel" label="Fuel" options={fuelOptions} />
        <SelectField
          control={control}
          name="transmission"
          label="Gearbox"
          options={transmissionOptions}
        />
        <div className="border-t pt-4 sm:col-span-3">
          <h3 className="text-sm font-semibold">What buyers compare</h3>
          <p className="text-xs text-muted-foreground">
            From the maker’s brochure. Leave empty what you don’t know: buyers then see “Not known
            yet”.
          </p>
        </div>
        <SelectField control={control} name="bodyType" label="Kind of car" options={bodyOptions} />
        {DETAIL_FIGURES.map(({ name, label, unit }) => (
          <TextField
            key={name}
            control={control}
            name={name}
            label={unit ? `${label} (${unit})` : label}
            inputMode={name === "mileage" ? "decimal" : "numeric"}
          />
        ))}
        <TextField
          control={control}
          name="source"
          label="Where you read it"
          placeholder="Maker’s brochure, December 2026"
          className="sm:col-span-2"
        />
        <div className="flex gap-2 sm:col-span-3">
          <Button type="submit" size="sm" disabled={state.saving}>
            {state.saving ? "Saving…" : "Save car"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => state.edit(null)}>
            Cancel
          </Button>
        </div>
      </form>
    </Form>
  );
}
