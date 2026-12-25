"use client";

import { BudgetView } from "./components/budget-view";
import { useBudgetPage } from "./hooks/use-budget-page";

export function BudgetPage() {
  return <BudgetView {...useBudgetPage()} />;
}
