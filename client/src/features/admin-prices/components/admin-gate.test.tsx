import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminGate } from "./admin-gate";

const account = vi.hoisted(() => ({ isAdmin: false }));
vi.mock("@/features/account", () => ({
  useAccount: () => ({ isLoaded: true, account }),
}));

describe("AdminGate", () => {
  it("shows a notice instead of admin tools to everyone else", () => {
    account.isAdmin = false;
    render(<AdminGate>secret form</AdminGate>);
    expect(screen.getByText("Admins only")).toBeInTheDocument();
    expect(screen.queryByText("secret form")).not.toBeInTheDocument();
  });

  it("shows the tools to admins", () => {
    account.isAdmin = true;
    render(<AdminGate>secret form</AdminGate>);
    expect(screen.getByText("secret form")).toBeInTheDocument();
  });
});
