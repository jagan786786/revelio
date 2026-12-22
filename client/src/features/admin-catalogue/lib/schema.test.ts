import { describe, expect, it } from "vitest";

import { blankShowroom, showroomSchema, toShowroomInput, type ShowroomValues } from "./schema";

const valid: ShowroomValues = {
  ...blankShowroom,
  brand: "Mahindra",
  name: "Metro Motors",
  address: "Plot 12, Miyapur X Roads",
  area: "Miyapur",
  pincode: "500049",
  phone: "040 2345 6789",
};

describe("showroom form", () => {
  it("accepts a showroom with only the required fields", () => {
    expect(showroomSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["pincode", "5000"],
    ["phone", "12345"],
    ["whatsapp", "040 2345 6789"],
    ["website", "http://insecure.example"],
    ["id", "Not A Slug"],
  ])("rejects a bad %s", (field, value) => {
    expect(showroomSchema.safeParse({ ...valid, [field]: value }).success).toBe(false);
  });

  it("sends blank optional fields as null and lets the API make the id", () => {
    expect(toShowroomInput(valid)).toMatchObject({
      id: null,
      whatsapp: null,
      email: null,
      website: null,
    });
  });
});
