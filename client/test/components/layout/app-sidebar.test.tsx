import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { closeMenu } from "@/providers/ui-store";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/features/account", () => ({ usePermissions: () => ({ can: () => false }) }));

const app = () => (
  <QueryClientProvider client={new QueryClient()}>
    <AppSidebar />
    <MobileNav />
  </QueryClientProvider>
);
const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Menu" }));
const closeButtons = () => screen.queryAllByRole("button", { name: "Close menu" });

afterEach(() => {
  act(closeMenu);
  pathname = "/";
});

describe("the menu over the page (phones and tablets)", () => {
  it("opens from the bottom bar, and takes the focus and the scrolling", () => {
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

    pathname = "/wishlist";
    rerender(app());

    expect(closeButtons()).toHaveLength(0);
  });

  it("closes on choosing the page they are already on", () => {
    render(app());
    openMenu();

    fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));

    expect(closeButtons()).toHaveLength(0);
  });

  it("leads to the pages the bottom bar has no room for", () => {
    render(app());
    for (const name of ["Private offers", "Test drives", "Saved quotes", "Shortlist", "Settings"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
  });
});
