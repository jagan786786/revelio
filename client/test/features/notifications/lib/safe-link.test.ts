import { describe, expect, it } from "vitest";

import { inAppPath } from "@/features/notifications/lib/safe-link";

describe("inAppPath", () => {
  it.each(["/compare?car=thar-lx-4wd-at", "/settings?tab=enquiries"])("keeps %s", (link) => {
    expect(inAppPath(link)).toBe(link);
  });

  it.each(["//evil.example", "https://evil.example", "javascript:alert(1)", "/\\evil", null])(
    "drops %s",
    (link) => {
      expect(inAppPath(link)).toBeNull();
    },
  );
});
