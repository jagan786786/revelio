"use client";

import { List, Map } from "lucide-react";
import { useState } from "react";

import { OwnerTypeField } from "@/components/shared/owner-type-field";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PINCODE_PATTERN, type CarVariant, type FairPriceInput } from "@/services/fairquote";

export const RADIUS_OPTIONS = [5, 10, 20] as const;
export type ViewMode = "list" | "map";

type CompareFiltersProps = {
  /** The cars to choose from; empty while the catalogue loads. */
  variants: CarVariant[];
  purchase: FairPriceInput;
  /** The demo's showrooms are all in one place, so the pincode can't change. */
  fixedPlace: boolean;
  radiusKm: number;
  view: ViewMode;
  onPurchaseChange: (change: Partial<FairPriceInput>) => void;
  onRadiusChange: (radiusKm: number) => void;
  onViewChange: (view: ViewMode) => void;
};

export function CompareFilters(props: CompareFiltersProps) {
  const { purchase, onPurchaseChange } = props;
  return (
    <div className="mb-6 grid gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="compare-variant">Car variant</Label>
          <Select
            value={purchase.variantId}
            onValueChange={(variantId) => onPurchaseChange({ variantId })}
          >
            <SelectTrigger id="compare-variant" className="h-10">
              <SelectValue placeholder="Choose a car" />
            </SelectTrigger>
            <SelectContent>
              {props.variants.map((car) => (
                <SelectItem key={car.id} value={car.id}>
                  {car.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {!props.fixedPlace && (
          <PincodeField
            key={purchase.pincode}
            pincode={purchase.pincode}
            onChange={(pincode) => onPurchaseChange({ pincode })}
          />
        )}
        <div className="space-y-1.5 sm:w-36">
          <Label htmlFor="compare-radius">Distance</Label>
          <Select
            value={String(props.radiusKm)}
            onValueChange={(value) => props.onRadiusChange(Number(value))}
          >
            <SelectTrigger id="compare-radius" className="h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RADIUS_OPTIONS.map((radius) => (
                <SelectItem key={radius} value={String(radius)}>
                  Within {radius} km
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <SegmentedControl
          label="Display"
          hideLabel
          value={props.view}
          onValueChange={props.onViewChange}
          className="sm:w-48"
          options={[
            { value: "list", label: "List", icon: List },
            { value: "map", label: "Map", icon: Map },
          ]}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
        <OwnerTypeField
          value={purchase.ownerType}
          onChange={(ownerType) => onPurchaseChange({ ownerType })}
        />
        <SegmentedControl
          label="Payment"
          value={purchase.payment}
          onValueChange={(payment) => onPurchaseChange({ payment })}
          options={[
            { value: "cash", label: "Cash" },
            { value: "loan", label: "Loan" },
          ]}
        />
      </div>
    </div>
  );
}

/** Applies a pincode once all six digits are there, so half of one is never looked up. */
function PincodeField({
  pincode,
  onChange,
}: {
  pincode: string;
  onChange: (pincode: string) => void;
}) {
  const [draft, setDraft] = useState(pincode);
  return (
    <div className="space-y-1.5 sm:w-28">
      <Label htmlFor="compare-pincode">Pincode</Label>
      <Input
        id="compare-pincode"
        inputMode="numeric"
        maxLength={6}
        value={draft}
        onChange={(event) => {
          const next = event.target.value.replace(/\D/g, "");
          setDraft(next);
          if (PINCODE_PATTERN.test(next) && next !== pincode) onChange(next);
        }}
        className="h-10 tabular-nums"
      />
    </div>
  );
}
