"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useRecordPriceCheck } from "@/providers/price-history";
import { calculateFairPrice, getFairPrice, type FairPrice } from "@/services/fairquote";
import type { CalculatorValues } from "../lib/schema";

/** State and handlers for <CalculatorPage>. The component only renders what this returns. */
export function useCalculatorPage() {
  const [price, setPrice] = useState<FairPrice>(() => calculateFairPrice());
  const [updating, setUpdating] = useState(false);
  const recordPriceCheck = useRecordPriceCheck();

  const handleCalculate = async (values: CalculatorValues) => {
    setUpdating(true);
    try {
      const next = await getFairPrice(values);
      setPrice(next);
      recordPriceCheck(next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "We couldn’t calculate this price.");
    } finally {
      setUpdating(false);
    }
  };

  return { price, updating, handleCalculate };
}
