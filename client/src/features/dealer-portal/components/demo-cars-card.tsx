"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { CarFront } from "lucide-react";
import { useId, useState } from "react";

import { FilterSelect } from "@/components/shared/filter-select";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDays, todayInIndia } from "@/lib/dates";
import { demoCarsQuery, stockQuery, testDrives, type DemoCar } from "@/services/fairquote";
import { useDealerMutation } from "../hooks/use-dealer-mutation";
import { slotTimes } from "../lib/slot-times";
import { ListState } from "./list-state";

export function DemoCarsCard({ branchId }: { branchId: string }) {
  const { sessionId } = useAuth();
  const cars = useQuery({ ...demoCarsQuery(sessionId, branchId), enabled: Boolean(sessionId) });
  return (
    <SectionCard
      icon={CarFront}
      title="Demo cars"
      description="Each car has its own times."
      bodyClassName="p-0 sm:p-0"
    >
      <ListState
        loading={cars.isPending}
        error={cars.data ? null : cars.error}
        empty={cars.data?.length === 0}
        emptyText="Add the cars that buyers can drive."
      />
      <ul className="divide-y">
        {(cars.data ?? []).map((car) => (
          <CarItem key={car.id} branchId={branchId} car={car} />
        ))}
      </ul>
      <AddCar branchId={branchId} />
    </SectionCard>
  );
}

function CarItem({ branchId, car }: { branchId: string; car: DemoCar }) {
  const id = useId();
  const [day, setDay] = useState(() => ({
    date: addDays(todayInIndia(), 1),
    from: "10:00",
    to: "17:00",
  }));
  const [minutes, setMinutes] = useState("60");
  const times = slotTimes(day, Number(minutes));
  const add = useDealerMutation(
    () =>
      testDrives().addSlots(branchId, {
        demoCarId: car.id,
        startsAt: times,
        minutes: Number(minutes),
      }),
    "Times added",
  );
  const withdraw = useDealerMutation(
    () => testDrives().withdrawDemoCar(branchId, car.id),
    "Car taken off",
  );
  const field = (name: "date" | "from" | "to", label: string) => (
    <div className="space-y-1">
      <Label htmlFor={`${id}-${name}`}>{label}</Label>
      <Input
        id={`${id}-${name}`}
        type={name === "date" ? "date" : "time"}
        value={day[name]}
        onChange={(event) => setDay({ ...day, [name]: event.target.value })}
      />
    </div>
  );
  return (
    <li className="space-y-3 px-5 py-4 text-sm sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-bold">
          {car.label} <span className="font-normal text-muted-foreground">{car.variantName}</span>
        </h3>
        <Button
          size="sm"
          variant="ghost"
          disabled={withdraw.isPending}
          onClick={() => withdraw.mutate()}
          aria-label={`Take ${car.label} off`}
        >
          Take off
        </Button>
      </div>
      <form
        aria-label={`Times for ${car.label}`}
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate();
        }}
      >
        {field("date", "Day")}
        {field("from", "From")}
        {field("to", "To")}
        <div className="space-y-1">
          <Label htmlFor={`${id}-minutes`}>Minutes each</Label>
          <Input
            id={`${id}-minutes`}
            inputMode="numeric"
            maxLength={3}
            value={minutes}
            onChange={(event) => setMinutes(event.target.value.replace(/\D/g, ""))}
            className="w-24"
          />
        </div>
        <Button
          type="submit"
          variant="outline"
          disabled={add.isPending || times.length === 0 || times.length > 60}
        >
          Add {times.length} {times.length === 1 ? "time" : "times"}
        </Button>
      </form>
    </li>
  );
}

function AddCar({ branchId }: { branchId: string }) {
  const { sessionId } = useAuth();
  const id = useId();
  const [variantId, setVariant] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  // The cars this branch sells are the ones on its stock list.
  const stock = useQuery({ ...stockQuery(sessionId, branchId), enabled: Boolean(sessionId) });
  const add = useDealerMutation(
    (car: { variantId: string; label: string }) => testDrives().addDemoCar(branchId, car),
    "Demo car added",
    () => setLabel(""),
  );
  return (
    <form
      aria-label="Add a demo car"
      className="flex flex-wrap items-end gap-3 border-t bg-muted/20 px-5 py-4 sm:px-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (variantId) add.mutate({ variantId, label: label.trim() });
      }}
    >
      <FilterSelect
        label="Car"
        allLabel="Choose a car"
        value={variantId}
        onChange={setVariant}
        options={(stock.data ?? []).map((car) => ({
          value: car.variantId,
          label: car.variantName,
        }))}
      />
      <div className="space-y-1">
        <Label htmlFor={id}>What you call it</Label>
        <Input
          id={id}
          value={label}
          maxLength={60}
          placeholder="Red Thar"
          onChange={(event) => setLabel(event.target.value)}
        />
      </div>
      <Button type="submit" disabled={add.isPending || !variantId || label.trim().length < 2}>
        Add demo car
      </Button>
    </form>
  );
}
