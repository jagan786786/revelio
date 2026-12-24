import { describe, expect, it } from "vitest";

import {
  blankShowroom,
  showroomSchema,
  toShowroomInput,
  toShowroomValues,
  type ShowroomValues,
} from "@/features/admin-catalogue/lib/schema";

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
    ["latitude", "51.5"],
  ])("rejects a bad %s", (field, value) => {
    expect(showroomSchema.safeParse({ ...valid, [field]: value }).success).toBe(false);
  });

  it("sends blank optional fields as null and lets the API make the id and position", () => {
    expect(toShowroomInput(valid)).toMatchObject({
      id: null,
      whatsapp: null,
      email: null,
      website: null,
      latitude: null,
      longitude: null,
    });
  });

  it("takes a position when the pincode has none: both or neither", () => {
    expect(showroomSchema.safeParse({ ...valid, latitude: "17.49", longitude: "" }).success).toBe(
      false,
    );
    const withPosition = { ...valid, latitude: "17.4968", longitude: "78.3614" };
    expect(toShowroomInput(withPosition)).toMatchObject({ latitude: 17.4968, longitude: 78.3614 });
  });

  it("keeps an existing showroom's position when it is edited", () => {
    const values = toShowroomValues({
      ...toShowroomInput(valid),
      id: "metro",
      version: 1,
      emailConfirmed: false,
      whatsappConfirmed: false,
      latitude: 17.5,
      longitude: 78.36,
    });
    expect(toShowroomInput(values)).toMatchObject({ latitude: 17.5, longitude: 78.36 });
  });
});
