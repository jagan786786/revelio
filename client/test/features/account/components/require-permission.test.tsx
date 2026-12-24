import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { RequirePermission } from "@/features/account/components/require-permission";

const state = vi.hoisted(() => ({ isLoaded: true, granted: [] as string[] }));
vi.mock("@/features/account/hooks/use-permissions", () => ({
  usePermissions: () => ({
    isLoaded: state.isLoaded,
    can: (permission: string) => state.granted.includes(permission),
  }),
}));

describe("RequirePermission", () => {
  it("shows the fallback, not the tool, without the permission", () => {
    state.granted = ["account:read-own"];
    render(
      <RequirePermission permission="prices:publish" fallback="Admins only">
        secret form
      </RequirePermission>,
    );
    expect(screen.getByText("Admins only")).toBeInTheDocument();
    expect(screen.queryByText("secret form")).not.toBeInTheDocument();
  });

  it("shows the tool with the permission", () => {
    state.granted = ["prices:publish"];
    render(<RequirePermission permission="prices:publish">secret form</RequirePermission>);
    expect(screen.getByText("secret form")).toBeInTheDocument();
  });

  it("shows nothing until permissions are known", () => {
    state.isLoaded = false;
    state.granted = ["prices:publish"];
    const { container } = render(
      <RequirePermission permission="prices:publish" fallback="Admins only">
        secret form
      </RequirePermission>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
