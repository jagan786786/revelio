import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { mayBeAPage } from "@/config/navigation";

/** Every page there is, from the folders: a new one that isn't among the routes shows here. */
const pages = readdirSync(join(import.meta.dirname, "../../src/app"), {
  recursive: true,
  encoding: "utf8",
})
  .filter((file) => file.endsWith("page.tsx"))
  .map((file) => `/${file.replace(/\([a-z]+\)\//g, "").replace(/\/?page\.tsx$/, "")}`)
  .map((page) => page.replace(/\[+[^\]]+\]+/g, "one"));

describe("mayBeAPage", () => {
  it.each(pages)("%s is a page: it stays behind the sign-in where it needs one", (page) => {
    expect(mayBeAPage(page)).toBe(true);
    expect(mayBeAPage(`${page}/deeper`.replace("//", "/"))).toBe(page !== "/");
  });

  it("lets only a plainly written unknown address through", () => {
    for (const path of ["/nothing", "/adminn", "/car", "/wp-login.php"])
      expect(mayBeAPage(path)).toBe(false);
    for (const path of ["/ADMIN", "/%61dmin", "//admin", "/admin//team", "/x/../admin", "/admin;a"])
      expect(mayBeAPage(path)).toBe(true);
  });
});
