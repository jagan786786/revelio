"use client";

import { useState } from "react";
import { useRecordPriceCheck } from "@/providers/price-history";
import { calculateFairPrice, getFairPrice, isLiveApi, type FairPrice } from "@/services/fairquote";
import type { CalculatorValues } from "../lib/schema";

/** State and handlers for <CalculatorPage>. The component only renders what this returns. */
export function useCalculatorPage() {
  // The demo shows its sample at once. Live, there is no price until the buyer asks for one.
  const [price, setPrice] = useState<FairPrice | null>(() =>
    isLiveApi() ? null : calculateFairPrice(),
  );
  /** What was asked for and not answered, to say why and to try again. */
  const [failed, setFailed] = useState<{ values: CalculatorValues; error: Error } | null>(null);
  const [updating, setUpdating] = useState(false);
  const recordPriceCheck = useRecordPriceCheck();

  const handleCalculate = async (values: CalculatorValues) => {
    setUpdating(true);
    setFailed(null);
    try {
      const next = await getFairPrice(values);
      setPrice(next);
      recordPriceCheck(next);
    } catch (error) {
      // The old price was for another question: it isn't left on screen as the answer to this one.
      setPrice(null);
      setFailed({
        values,
        error: error instanceof Error ? error : new Error("We couldn’t calculate this price."),
      });
    } finally {
      setUpdating(false);
    }
  };

  return {
    price,
    updating,
    problem: failed?.error ?? null,
    retry: () => {
      if (failed) void handleCalculate(failed.values);
    },
    handleCalculate,
  };
}
