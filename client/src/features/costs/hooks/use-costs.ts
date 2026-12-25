"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { usePurchase, usePurchaseParams } from "@/features/purchase";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { isLiveApi, loanQuery, ownershipQuery, quoteTemplateQuery } from "@/services/fairquote";
import { fuelOf, FUELS, type FuelKind } from "../lib/fuels";
import { findProblems, startingInputs, toLoan, toOwnership, type CostInputs } from "../lib/inputs";

/**
 * Loan and running cost for the car they are looking at: starts from the top of its fair on-road
 * range. Their own figures stay when that price arrives later.
 */
export function useCosts() {
  const live = isLiveApi();
  const current = usePurchase();
  const { fromAddress } = usePurchaseParams();
  const template = useQuery({
    ...quoteTemplateQuery({ ...current, ...fromAddress }),
    enabled: live,
  });
  const fair = template.data?.fair;
  const [changes, setChanges] = useState<Partial<CostInputs>>({});
  const price = changes.price ?? fair?.fairHigh ?? 0;
  const inputs: CostInputs = { ...startingInputs(price, fuelOf(fair?.variant.fuel)), ...changes };
  const problems = findProblems(inputs);
  const asked = useDebouncedValue(inputs);
  // Neither what is on screen nor what is still to be asked may have a problem.
  const usable = (these: CostInputs) => Object.keys(findProblems(these)).length === 0;
  const ready = live && usable(inputs) && usable(asked);
  const loan = useQuery({ ...loanQuery(toLoan(asked)), enabled: ready });
  const interest = loan.data?.within.interest ?? 0;
  const cost = useQuery({
    ...ownershipQuery(toOwnership(asked, interest)),
    enabled: ready && loan.isSuccess,
  });

  return {
    live,
    car: fair?.variant.name ?? null,
    inputs,
    problems,
    change: (next: Partial<CostInputs>) => setChanges((now) => ({ ...now, ...next })),
    changeFuel: (fuel: FuelKind) => setChanges((now) => ({ ...now, fuel, ...FUELS[fuel].start })),
    loan: ready ? loan.data : undefined,
    cost: ready ? cost.data : undefined,
    error: loan.error ?? cost.error,
    updating: loan.isPlaceholderData || cost.isPlaceholderData || loan.isFetching,
  };
}
