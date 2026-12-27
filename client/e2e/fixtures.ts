import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";

import { PLACE_COOKIE, SESSION_COOKIE } from "./stand-in/session";

export type Role = "user" | "editor" | "support" | "admin";

type Fixtures = {
  /** Who `page` is signed in as: a buyer unless a test says otherwise; null = nobody. */
  role: Role | null;
  /** Where they said they are: Kondapur unless a test says otherwise; null = not chosen yet. */
  place: string | null;
  /** Another person, in a browser of their own. */
  openAs: (role: Role) => Promise<Page>;
};

const KONDAPUR = "500084";

/** A test fails if the page throws, even when everything on it looks right. */
export const test = base.extend<Fixtures>({
  role: ["user", { option: true }],
  place: [KONDAPUR, { option: true }],
  page: async ({ page, context, role, place, baseURL }, run) => {
    if (role) await signIn(context, role, place, baseURL);
    const thrown: string[] = [];
    page.on("pageerror", (error) => thrown.push(error.message));
    await run(page);
    expect(thrown, "errors thrown in the page").toEqual([]);
  },
  openAs: async ({ browser, baseURL }, run) => {
    const contexts: BrowserContext[] = [];
    await run(async (role) => {
      const context = await browser.newContext();
      contexts.push(context);
      await signIn(context, role, KONDAPUR, baseURL);
      return context.newPage();
    });
    for (const context of contexts) await context.close();
  },
});
export { expect };

const signIn = (
  context: BrowserContext,
  role: Role,
  place: string | null,
  url: string | undefined,
) =>
  context.addCookies([
    { name: SESSION_COOKIE, value: role, url: url ?? "" },
    ...(place ? [{ name: PLACE_COOKIE, value: place, url: url ?? "" }] : []),
  ]);
