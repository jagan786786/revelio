import { describe, expect, it } from "vitest";

import { galleryTabs } from "@/features/cars/lib/gallery";
import type { CarPhoto } from "@/services/fairquote";

const photo = (id: string, view: CarPhoto["view"]) => ({ id, view }) as CarPhoto;

describe("the gallery of a car", () => {
  it("has a tab for what there is, outside first, and none for what there isn't", () => {
    const tabs = galleryTabs([
      photo("seats", "interior"),
      photo("front", "exterior"),
      photo("around", "spin-exterior"),
      photo("side", "exterior"),
    ]);
    expect(tabs.map(({ view, photos }) => [view, photos.map(({ id }) => id)])).toEqual([
      ["exterior", ["front", "side"]],
      ["interior", ["seats"]],
      ["spin-exterior", ["around"]],
    ]);
    expect(galleryTabs([])).toEqual([]);
  });
});
