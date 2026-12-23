"use client";

import { Building2, CarFront, UserRound } from "lucide-react";

import { ownerTypeLabel } from "@/lib/owner-type";
import type { OwnerType } from "@/services/fairquote";
import { SegmentedControl } from "./segmented-control";

const options = [
  { value: "individual", label: ownerTypeLabel.individual, icon: UserRound },
  { value: "individual_additional", label: ownerTypeLabel.individual_additional, icon: CarFront },
  { value: "company", label: ownerTypeLabel.company, icon: Building2 },
] satisfies { value: OwnerType; label: string; icon: typeof UserRound }[];

/** "Buying as": a second car or a company car pays more road tax in Telangana. */
export function OwnerTypeField({
  value,
  onChange,
}: {
  value: OwnerType;
  onChange: (value: OwnerType) => void;
}) {
  return (
    <SegmentedControl label="Buying as" value={value} onValueChange={onChange} options={options} />
  );
}
