import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ estimateLoan: vi.fn(), estimateOwnership: vi.fn() }));
vi.mock("@/services/fairquote/session", () => ({ liveApi: api }));

import { costsQuery } from "@/services/fairquote/costs/costs.queries";
import type {
  CostsQuestion,
  LoanInput,
  OwnershipInput,
} from "@/services/fairquote/costs/costs.types";

const question = (months: number, kmPerYear = 12_000): CostsQuestion => ({
  loan: { price: 10_00_000, downPayment: 0, annualRatePercent: 9, months },
  running: {
    ...{ purchase: 10_00_000, kmPerYear, kmPerUnit: 15, pricePerUnit: 100 },
    ...{ insurancePerYear: 0, servicingPerYear: 0, resalePercent: 50 },
  },
});
/** Loans whose answer we give by hand; the interest is their months, to tell them apart. */
let answers: Record<number, () => void>;
beforeEach(() => {
  vi.clearAllMocks();
  answers = {};
  api.estimateLoan.mockImplementation(
    ({ months }: LoanInput) =>
      new Promise((resolve) => {
        answers[months] = () => resolve({ within: { months: 60, interest: months, balance: 0 } });
      }),
  );
  api.estimateOwnership.mockImplementation(({ loanInterest, kmPerYear }: OwnershipInput) =>
    Promise.resolve({ loanInterest, kmPerYear }),
  );
});
const ask = (first: CostsQuestion) => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook((asked: CostsQuestion) => useQuery(costsQuery(asked)), {
    wrapper,
    initialProps: first,
  });
};

it("never mixes the old loan's interest into the new figures", async () => {
  const { result, rerender } = ask(question(120));
  await waitFor(() => expect(answers[120]).toBeDefined());
  act(() => answers[120]!());
  await waitFor(() => expect(result.current.data?.cost.loanInterest).toBe(120));

  rerender(question(36, 20_000));
  await waitFor(() => expect(answers[36]).toBeDefined());
  // Until the new loan is here: the whole old answer, marked as old, and nothing asked with it.
  expect(result.current.isPlaceholderData).toBe(true);
  expect(result.current.data).toMatchObject({
    loan: { within: { interest: 120 } },
    cost: { loanInterest: 120, kmPerYear: 12_000 },
  });
  expect(api.estimateOwnership).toHaveBeenCalledTimes(1);

  act(() => answers[36]!());
  await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
  expect(result.current.data).toMatchObject({
    loan: { within: { interest: 36 } },
    cost: { loanInterest: 36, kmPerYear: 20_000 },
  });
});

it("doesn't ask for the same loan again when only the running costs change", async () => {
  const { result, rerender } = ask(question(60));
  await waitFor(() => expect(answers[60]).toBeDefined());
  act(() => answers[60]!());
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  rerender(question(60, 30_000));
  await waitFor(() => expect(result.current.data?.cost).toMatchObject({ kmPerYear: 30_000 }));
  expect(api.estimateLoan).toHaveBeenCalledTimes(1);
});
