"use client";

import { useQuery } from "@tanstack/react-query";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { isLiveApi, variantsQuery, type FairPriceInput } from "@/services/fairquote";
import { useId } from "react";
import { PincodeField } from "./pincode-field";

/** Which car, and near which pincode. */
export function CarAndPlace({
  purchase,
  onChange,
}: {
  purchase: Pick<FairPriceInput, "variantId" | "pincode">;
  onChange: (change: Partial<FairPriceInput>) => void;
}) {
  const id = useId();
  const { data: variants = [] } = useQuery({ ...variantsQuery(), enabled: isLiveApi() });
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
      <div className="flex-1 space-y-1.5">
        <Label htmlFor={id}>Car variant</Label>
        <Select value={purchase.variantId} onValueChange={(variantId) => onChange({ variantId })}>
          <SelectTrigger id={id} className="h-10">
            <SelectValue placeholder="Choose a car" />
          </SelectTrigger>
          <SelectContent>
            {variants.map((car) => (
              <SelectItem key={car.id} value={car.id}>
                {car.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <PincodeField
        key={purchase.pincode}
        pincode={purchase.pincode}
        onChange={(pincode) => onChange({ pincode })}
      />
    </div>
  );
}
