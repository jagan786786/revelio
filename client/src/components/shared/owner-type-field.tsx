"use client";

import { ownerTypeLabel } from "@/lib/owner-type";
import { OWNER_TYPES, type OwnerType } from "@/services/fairquote";
import { SegmentedControl } from "./segmented-control";

const options = OWNER_TYPES.map((value) => ({ value, label: ownerTypeLabel[value] }));

/** "Buying as": a second car or a company car pays more road tax in some states. */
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
