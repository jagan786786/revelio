"use client";

import { useState } from "react";
import { toast } from "sonner";
import { workspaceActions } from "@/providers/workspace-store";
import { calculateFairPrice, getFairPrice, type FairPrice } from "@/services/fairquote";
import type { CalculatorValues } from "../lib/schema";

/** State and handlers for <CalculatorPage>. The component only renders what this returns. */
export function useCalculatorPage() {
  const [price, setPrice] = useState<FairPrice>(() => calculateFairPrice());
  const [updating, setUpdating] = useState(false);

  const handleCalculate = async (values: CalculatorValues) => {
    setUpdating(true);
    try {
      const next = await getFairPrice(values);
      setPrice(next);
      workspaceActions.recordPriceCheck(next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We couldn’t calculate this price.");
    } finally {
      setUpdating(false);
    }
  };

  return { price, updating, handleCalculate };
}
