import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SaveQuote } from "@/features/saved-quotes/components/save-quote";
import { getQuoteForVariant } from "@/services/fairquote";

const api = vi.hoisted(() => ({ saveQuote: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ sessionId: "sess_1" }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/account", () => ({
  RequirePermission: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/services/fairquote", async (original) => ({
  ...(await original<typeof import("@/services/fairquote")>()),
  isLiveApi: () => true,
  savedQuotes: () => api,
}));

const onSaved = vi.fn();
const openForm = () => fireEvent.click(screen.getByRole("button", { name: "Save quote" }));
const submit = () => fireEvent.submit(screen.getByRole("form", { name: "Save this quote" }));
const keys = () => api.saveQuote.mock.calls.map(([, , key]) => key as string);

describe("saving a quote, with the form closed and opened again", () => {
  beforeEach(async () => {
    api.saveQuote.mockReset();
    onSaved.mockReset();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SaveQuote check={getQuoteForVariant()} onSaved={onSaved} />
      </QueryClientProvider>,
    );
    openForm();
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "First offer" } });
  });

  it("while it is saving: can't be saved again, and what was typed is still there", async () => {
    let answer = (_saved: object) => {};
    api.saveQuote.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    submit();
    await waitFor(() => expect(keys()).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    openForm();
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(screen.getByLabelText("Name")).toHaveValue("First offer");
    answer({ id: "quote-1", version: 1 });
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(keys()).toHaveLength(1);
  });

  it("after a lost answer: goes with the same key, so the API stores one", async () => {
    api.saveQuote.mockRejectedValueOnce(new Error("We couldn’t reach FairQuote."));
    submit();
    await waitFor(() => expect(keys()).toHaveLength(1));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    openForm();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save quote" })).toBeEnabled());
    api.saveQuote.mockResolvedValue({ id: "quote-1", version: 1 });
    submit();
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(keys()).toHaveLength(2);
    expect(keys()[1]).toBe(keys()[0]);
  });
});
