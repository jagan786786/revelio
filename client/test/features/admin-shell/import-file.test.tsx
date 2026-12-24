import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { ImportFile } from "@/features/admin-shell";

const fine = { ok: true, problem: null, unusual: false, approval: null };
const odd = (approval: string) => ({ ok: false, problem: "Far off", unusual: true, approval });

it("says yes only to the warnings on screen, row by row, and asks again about new ones", async () => {
  const send = vi
    .fn()
    .mockResolvedValueOnce({ saved: false, rows: [odd("a1"), fine] })
    // Someone changed the second car's price meanwhile: now that row is odd too.
    .mockResolvedValueOnce({ saved: false, rows: [{ ...fine, approval: "a1" }, odd("b1")] })
    .mockResolvedValueOnce({ saved: true, rows: [fine, fine] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportFile
        noun="prices"
        columns={["x"]}
        max={10}
        hint=""
        parse={() => ({ ok: true, rows: ["first", "second"], lines: [2, 3] })}
        send={send}
        changes={[]}
      />
    </QueryClientProvider>,
  );
  const file = new File(["x"], "prices.csv", { type: "text/csv" });
  Object.assign(file, { text: () => Promise.resolve("x") });
  fireEvent.change(screen.getByLabelText("CSV file"), { target: { files: [file] } });

  fireEvent.click(await screen.findByRole("button", { name: /They are right/ }));
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  expect(send.mock.calls[1]?.[1]).toMatchObject({ save: true, approvals: ["a1", null] });

  expect(await screen.findByText("Line 3:")).toBeInTheDocument();
  expect(screen.queryByText("Line 2:")).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole("button", { name: /They are right/ }));
  expect(await screen.findByText("Saved all 2 prices.")).toBeInTheDocument();
  expect(send.mock.calls[2]?.[1]).toMatchObject({ approvals: ["a1", "b1"] });
});
