"use client";

import { List, Map } from "lucide-react";

import { SegmentedControl } from "@/components/shared/segmented-control";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cars } from "@/services/fairquote";

export const RADIUS_OPTIONS = [5, 10, 20] as const;
export type ViewMode = "list" | "map";

type CompareFiltersProps = {
  variantId: string;
  radiusKm: number;
  view: ViewMode;
  onVariantChange: (variantId: string) => void;
  onRadiusChange: (radiusKm: number) => void;
  onViewChange: (view: ViewMode) => void;
};

export function CompareFilters(props: CompareFiltersProps) {
  return (
    <div className="mb-6 flex flex-col gap-4 rounded-xl border bg-card p-4 sm:flex-row sm:items-end">
      <div className="flex-1 space-y-1.5">
        <Label htmlFor="compare-variant">Car variant</Label>
        <Select value={props.variantId} onValueChange={props.onVariantChange}>
          <SelectTrigger id="compare-variant" className="h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {cars.map((car) => (
              <SelectItem key={car.id} value={car.id}>
                {car.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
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
  );
}
