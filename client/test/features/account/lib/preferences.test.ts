import { describe, expect, it } from "vitest";

import {
  defaultPreferences,
  initialsOf,
  readPreferences,
  withPreferences,
} from "@/features/account/lib/preferences";

describe("readPreferences", () => {
  it("uses defaults for a new account with no metadata", () => {
    expect(readPreferences({})).toEqual(defaultPreferences);
    expect(readPreferences(undefined)).toEqual(defaultPreferences);
  });

  it("keeps valid saved values", () => {
    const saved = {
      preferences: {
        buying: { pincode: "500032", ownerType: "company", payment: "cash", budgetLakh: 18.5 },
        notifications: { priceDrops: false, weeklyDigest: true, whatsappTips: true },
      },
    };
    expect(readPreferences(saved)).toEqual(saved.preferences);
  });

  it("replaces only the fields that are invalid (the browser can write this data)", () => {
    const tampered = {
      preferences: {
        buying: { pincode: "<script>", ownerType: "admin", payment: "loan", budgetLakh: -1 },
        notifications: { priceDrops: "yes" },
      },
    };
    expect(readPreferences(tampered)).toEqual({
      buying: { pincode: "500084", ownerType: "individual", payment: "loan", budgetLakh: null },
      notifications: { priceDrops: true, weeklyDigest: false, whatsappTips: false },
    });
  });
});

describe("withPreferences", () => {
  it("keeps other metadata keys", () => {
    expect(withPreferences({ onboarded: true }, defaultPreferences)).toEqual({
      onboarded: true,
      preferences: defaultPreferences,
    });
  });
});

describe("initialsOf", () => {
  it.each([
    ["Sai Krishna Kompelly", "SK"],
    ["Priya", "P"],
    ["  ", "?"],
  ])("%s → %s", (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });
});
