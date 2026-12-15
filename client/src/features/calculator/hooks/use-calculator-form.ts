"use client";

import { useQuery } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useAccount } from "@/features/account";
import { cars, defaultFairPriceInput, isLiveApi, variantsQuery } from "@/services/fairquote";
import { calculatorSchema, type CalculatorValues } from "../lib/schema";

/** State and handlers for <CalculatorForm>. The component only renders what this returns. */
export function useCalculatorForm() {
  const form = useForm<CalculatorValues>({
    resolver: zodResolver(calculatorSchema),
    defaultValues: defaultFairPriceInput,
  });
  const submitting = form.formState.isSubmitting;
  // Start from the buyer's saved preferences (Settings → Buying preferences).
  const { account } = useAccount();
  const buying = account?.preferences.buying ?? null;
  useEffect(() => {
    if (!buying || form.formState.isDirty) return;
    form.reset({
      ...form.getValues(),
      pincode: buying.pincode,
      ownerType: buying.ownerType,
      payment: buying.payment,
    });
  }, [buying, form]);
  // The demo cars render first; with the API live, its catalogue replaces them.
  const { data: liveVariants } = useQuery({ ...variantsQuery(), enabled: isLiveApi() });
  const variants = liveVariants && liveVariants.length > 0 ? liveVariants : cars;

  return { form, submitting, variants };
}
