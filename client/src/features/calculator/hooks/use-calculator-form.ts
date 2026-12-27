"use client";

import { useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useEffectEvent } from "react";
import { useForm } from "react-hook-form";
import { useAccount } from "@/features/account";
import { usePurchase } from "@/features/purchase";
import { variantsQuery } from "@/services/fairquote";
import { calculatorSchema, type CalculatorValues } from "../lib/schema";

/** State and handlers for <CalculatorForm>. The component only renders what this returns. */
export function useCalculatorForm() {
  const form = useForm<CalculatorValues>({
    resolver: zodResolver(calculatorSchema),
    defaultValues: { variantId: "", pincode: "", ownerType: "individual", payment: "cash" },
  });
  const { isSubmitting: submitting, dirtyFields } = form.formState;
  const { data: liveVariants } = useQuery(variantsQuery());
  const variants = liveVariants ?? [];

  // Start from the buyer's saved preferences (Settings → Buying preferences) and a car we have.
  // They load after the form shows; a field already changed by hand stays as it is.
  const { account } = useAccount();
  const buying = account?.preferences.buying ?? null;
  const { variantId, pincode } = usePurchase();
  const startWith = useEffectEvent(() => {
    const start: CalculatorValues = {
      variantId,
      pincode,
      ownerType: buying?.ownerType ?? "individual",
      payment: buying?.payment ?? "cash",
    };
    for (const name of ["variantId", "pincode", "ownerType", "payment"] as const) {
      if (!dirtyFields[name]) form.resetField(name, { defaultValue: start[name] });
    }
  });
  useEffect(() => startWith(), [buying, variantId, pincode]);

  return { form, submitting, variants };
}
