import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { WorkTopbar } from "@/components/layout/work-topbar";
import { closeMenu } from "@/providers/ui-store";

let pathname = "/dealer";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/features/notifications", () => ({ NotificationBell: () => null }));
vi.mock("@/components/layout/user-menu", () => ({ UserMenu: () => null }));
vi.mock("@/features/account", () => ({ usePermissions: () => ({ can: () => false }) }));

const app = () => (
  <QueryClientProvider client={new QueryClient()}>
    <AppSidebar />
    <WorkTopbar />
  </QueryClientProvider>
);
const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Menu" }));
const closeButtons = () => screen.queryAllByRole("button", { name: "Close menu" });

afterEach(() => {
  act(closeMenu);
  pathname = "/dealer";
});

describe("the menu over the page (phones and tablets)", () => {
  it("opens from the top bar, and takes the focus and the scrolling", () => {
    render(app());
    expect(closeButtons()).toHaveLength(0);

    openMenu();

    expect(closeButtons()).not.toHaveLength(0);
    expect(screen.getByRole("complementary", { name: "Sidebar" })).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("closes with Escape and gives the focus back", async () => {
    render(app());
    openMenu(); // not focused first: Safari doesn't focus a button that is clicked

    fireEvent.keyDown(document, { key: "Escape" });

    expect(closeButtons()).toHaveLength(0);
    expect(document.body.style.overflow).toBe("");
    await waitFor(() => expect(screen.getByRole("button", { name: "Menu" })).toHaveFocus());
  });

  it("closes on going to a page", () => {
    const { rerender } = render(app());
    openMenu();

    pathname = "/dealer/leads";
    rerender(app());

    expect(closeButtons()).toHaveLength(0);
  });

  it("closes on choosing the page they are already on", () => {
    render(app());
    openMenu();

    fireEvent.click(screen.getByRole("link", { name: "For dealers" }));

    expect(closeButtons()).toHaveLength(0);
  });

  it("leads to the dealers’ side, the settings and back to the website", () => {
    render(app());
    for (const name of ["For dealers", "Settings", "Back to the website"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });
});
