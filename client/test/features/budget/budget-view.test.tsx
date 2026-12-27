import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

vi.mock("@/features/purchase", () => ({
  PincodeField: () => null,
  PriceProblem: ({ error }: { error: Error }) => <p role="alert">{error.message}</p>,
}));

import { BudgetView, type BudgetViewProps } from "@/features/budget/components/budget-view";
import { cars } from "@/services/fairquote/testing/sample-pricing";

const props: BudgetViewProps = {
  ...{ live: true, budget: 19_00_000, usable: true, error: null, updating: false },
  purchase: { pincode: "500084", ownerType: "individual", payment: "cash" },
  ...{ onBudget: vi.fn(), onPurchase: vi.fn(), onRetry: vi.fn() },
  found: null,
};
const match = (partial: boolean, index: number) => ({
  ...{ variant: cars[index]!, fairLow: 18_00_000, fairHigh: 19_50_000 },
  ...{ partial, priceFrom: "2026-01-01" },
});

it("says which cars fit wholly, and which only at the low end", () => {
  render(
    <BudgetView
      {...props}
      found={{ asOf: "2026-12-25", matches: [match(false, 0), match(true, 1)] }}
    />,
  );
  const [first, second] = screen.getAllByRole("listitem");
  expect(first).toHaveTextContent(/Fits$/);
  expect(second).toHaveTextContent("Fits with the cheapest insurance only");
});

it("asks for a budget, waits, and says what went wrong", () => {
  const { rerender } = render(<BudgetView {...props} budget={null} usable={false} />);
  expect(screen.getByText("What can you spend?")).toBeInTheDocument();
  rerender(<BudgetView {...props} />);
  expect(screen.getByText("Looking for cars…")).toBeInTheDocument();
  rerender(<BudgetView {...props} error={new Error("No price there")} />);
  expect(screen.getByRole("alert")).toHaveTextContent("No price there");
  rerender(<BudgetView {...props} found={{ asOf: "2026-12-25", matches: [] }} />);
  expect(screen.getByText("No car fits yet")).toBeInTheDocument();
});
