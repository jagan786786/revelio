import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({ account: null as object | null }));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<object>()),
  isLiveApi: () => true,
  variantsQuery: () => ({ queryKey: ["variants"], queryFn: () => [] }),
}));
vi.mock("@/features/account", () => ({ useAccount: () => settings }));
vi.mock("@/providers/price-history", () => ({ useLatestCheck: () => undefined }));

import { CalculatorForm } from "@/features/calculator/components/calculator-form";

const client = new QueryClient();
const Page = (): ReactNode => (
  <QueryClientProvider client={client}>
    <CalculatorForm onCalculate={() => Promise.resolve()} />
  </QueryClientProvider>
);

it("fills in saved settings that load late, except in a field already changed", () => {
  const { rerender } = render(<Page />);
  fireEvent.click(screen.getByRole("radio", { name: "Company" }));
  const buying = { pincode: "560034", ownerType: "individual", payment: "loan" };
  settings.account = { preferences: { buying } };
  rerender(<Page />);
  expect(screen.getByRole("radio", { name: "Company" })).toBeChecked();
  expect(screen.getByLabelText("Showroom pincode")).toHaveValue("560034");
  expect(screen.getByRole("radio", { name: "Loan" })).toBeChecked();
});
