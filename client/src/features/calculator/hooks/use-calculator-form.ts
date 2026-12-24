"use client";

import { useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useEffectEvent } from "react";
import { useForm } from "react-hook-form";
import { useAccount } from "@/features/account";
import { usePurchase } from "@/features/purchase";
import { cars, defaultFairPriceInput, isLiveApi, variantsQuery } from "@/services/fairquote";
import { calculatorSchema, type CalculatorValues } from "../lib/schema";

/** State and handlers for <CalculatorForm>. The component only renders what this returns. */
export function useCalculatorForm() {
  const form = useForm<CalculatorValues>({
    resolver: zodResolver(calculatorSchema),
    defaultValues: defaultFairPriceInput,
  });
  const { isSubmitting: submitting, dirtyFields } = form.formState;
  const live = isLiveApi();
  const { data: liveVariants } = useQuery({ ...variantsQuery(), enabled: live });
  const variants = live ? (liveVariants ?? []) : cars;

  // Start from the buyer's saved preferences (Settings → Buying preferences) and a car we have.
  // They load after the form shows; a field already changed by hand stays as it is.
  const { account } = useAccount();
  const buying = account?.preferences.buying ?? null;
  const { variantId } = usePurchase();
  const startWith = useEffectEvent(() => {
    const start: CalculatorValues = {
      variantId,
      pincode: buying?.pincode ?? defaultFairPriceInput.pincode,
      ownerType: buying?.ownerType ?? defaultFairPriceInput.ownerType,
      payment: buying?.payment ?? defaultFairPriceInput.payment,
    };
    for (const name of ["variantId", "pincode", "ownerType", "payment"] as const) {
      if (!dirtyFields[name]) form.resetField(name, { defaultValue: start[name] });
    }
  });
  useEffect(() => startWith(), [buying, variantId]);

  return { form, submitting, variants };
}
