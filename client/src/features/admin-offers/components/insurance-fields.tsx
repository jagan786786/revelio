"use client";

import { useWatch, type UseFormReturn } from "react-hook-form";

import { SelectField } from "@/components/shared/form-fields";
import { addOnLabel, coverLabel } from "@/lib/insurance-labels";
import { INSURANCE_ADD_ONS, INSURANCE_COVERS } from "@/services/fairquote";
import type { OfferValues } from "../lib/schema";

const coverOptions = [
  { value: "unknown", label: "The proforma doesn’t say" },
  ...INSURANCE_COVERS.map((cover) => ({ value: cover, label: coverLabel[cover] })),
];
const yearOptions = ["1", "2", "3", "4", "5"].map((years) => ({
  value: years,
  label: years === "1" ? "1 year" : `${years} years`,
}));

/** What the insurance on the quote covers. */
export function InsuranceFields({ form }: { form: UseFormReturn<OfferValues> }) {
  const { control, register } = form;
  const cover = useWatch({ control, name: "insuranceCover" });
  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-semibold">What the insurance covers</legend>
      <p className="text-sm text-muted-foreground">
        Buyers see premiums compared only for the same cover, years and add-ons.
      </p>
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField control={control} name="insuranceCover" label="Cover" options={coverOptions} />
        {cover !== "unknown" && (
          <SelectField control={control} name="insuranceYears" label="For" options={yearOptions} />
        )}
      </div>
      {cover !== "unknown" && (
        <div className="grid gap-2 sm:grid-cols-2">
          {INSURANCE_ADD_ONS.map((addOn) => (
            <label key={addOn} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                value={addOn}
                className="size-4 accent-primary"
                {...register("insuranceAddOns")}
              />
              {addOnLabel[addOn]}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}
