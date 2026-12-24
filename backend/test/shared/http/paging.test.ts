import { describe, expect, it } from "vitest";
import { toPage } from "../../../src/shared/http/paging.js";

const rows = (count: number) => Array.from({ length: count }, (_, index) => ({ id: index + 1 }));

describe("toPage", () => {
  it("returns a full page and where the next one starts", () => {
    expect(toPage(rows(4), 3)).toEqual({ items: rows(3), nextAfter: 3 });
  });

  it("says there is no next page when storage found no extra row", () => {
    expect(toPage(rows(3), 3)).toEqual({ items: rows(3), nextAfter: null });
  });

  it("returns a short last page", () => {
    expect(toPage(rows(2), 3)).toEqual({ items: rows(2), nextAfter: null });
  });

  it("returns an empty page for no rows", () => {
    expect(toPage([], 3)).toEqual({ items: [], nextAfter: null });
  });

  it("keeps the extra row out of the page, however many were found", () => {
    expect(toPage(rows(10), 3).items).toHaveLength(3);
  });

  it("pages by the last row's own id, not its position", () => {
    const found = [{ id: "b7" }, { id: "c2" }, { id: "d9" }];

    expect(toPage(found, 2)).toEqual({ items: [{ id: "b7" }, { id: "c2" }], nextAfter: "c2" });
  });

  it("keeps the rest of each row", () => {
    const found = [
      { id: 1, name: "Near Motors" },
      { id: 2, name: "Far Motors" },
    ];

    expect(toPage(found, 1).items).toEqual([{ id: 1, name: "Near Motors" }]);
  });

  it("asks for nothing when the page size is zero", () => {
    expect(toPage(rows(1), 0)).toEqual({ items: [], nextAfter: null });
  });
});
