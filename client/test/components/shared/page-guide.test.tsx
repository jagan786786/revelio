import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PageGuide, WITHOUT_GUIDE } from "@/components/shared/page-guide";
import { PageHeader } from "@/components/shared/page-header";
import { pageGuides } from "@/config/page-guides";

let path: string;
vi.mock("next/navigation", () => ({ usePathname: () => path }));
beforeEach(() => {
  path = "/calculator";
});
const line = () => screen.getByText("How this page works");

describe("the guide of a page", () => {
  it("is one closed line, which opens and closes", async () => {
    render(<PageHeader title="Fair price" />);
    const guide = line().closest("details");
    expect(guide).not.toHaveAttribute("open");
    fireEvent.click(line());
    expect(await screen.findByText(pageGuides["/calculator"]?.about ?? "")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(guide).toHaveAttribute("open");
    fireEvent.click(line());
    expect(guide).not.toHaveAttribute("open");
  });

  it("is closed again on the next page, and is that page's", async () => {
    const { rerender } = render(<PageGuide />);
    fireEvent.click(line());
    await screen.findByText(pageGuides["/calculator"]?.about ?? "");
    path = "/budget";
    rerender(<PageGuide />);
    expect(line().closest("details")).not.toHaveAttribute("open");
    fireEvent.click(line());
    expect(await screen.findByText(pageGuides["/budget"]?.about ?? "")).toBeInTheDocument();
  });

  it.each([...WITHOUT_GUIDE, "/nowhere"])("isn't offered on %s, which has none", (address) => {
    path = address;
    const { container } = render(<PageGuide />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("the texts", () => {
  const app = join(import.meta.dirname, "../../../src/app");
  /** Every page there is, from the folders. /profile only leads to Settings. */
  const pages = readdirSync(app, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("page.tsx"))
    .map((file) => `/${file.replace(/\([a-z]+\)\//g, "").replace(/\/?page\.tsx$/, "")}`)
    .filter((page) => page !== "/profile" && !/^\/(sign-in\/|sso-callback)/.test(page));

  it("there is one for every page, and none for a page that is gone", () => {
    const expected = pages.filter((page) => !WITHOUT_GUIDE.includes(page));
    expect(Object.keys(pageGuides).sort()).toEqual(expected.sort());
  });

  it.each(Object.entries(pageGuides))("%s is short", (_page, { about, steps, tip = "" }) => {
    expect(about.length).toBeLessThanOrEqual(100);
    expect(steps.length).toBeGreaterThan(1);
    expect(steps.length).toBeLessThanOrEqual(3);
    for (const text of [...steps, tip]) expect(text.length).toBeLessThanOrEqual(100);
  });

  it("names buttons and pages as they are on the screen", () => {
    const features = join(import.meta.dirname, "../../../src");
    const sources = readdirSync(features, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !file.endsWith("page-guides.ts"))
      .map((file) => readFileSync(join(features, file), "utf8"))
      .join("\n");
    const named = Object.values(pageGuides)
      .flatMap(({ about, steps, tip = "" }) => [about, ...steps, tip])
      .flatMap((text) => [...text.matchAll(/“([^”]+)”/g)].map(([, name = ""]) => name));
    expect(named.length).toBeGreaterThan(10);
    expect(named.filter((name) => !sources.toLowerCase().includes(name.toLowerCase()))).toEqual([]);
  });
});
