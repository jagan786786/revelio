import { describe, expect, it } from "vitest";

import { pincodesFromCsv } from "@/features/admin-areas/lib/import";
import { blankPincode, pincodeSchema, rtoSchema } from "@/features/admin-areas/lib/schema";

describe("areas", () => {
  it("refuses a position outside India, such as the two numbers swapped", () => {
    const place = {
      ...blankPincode,
      pincode: "500003",
      rtoCode: "TG-09",
      locality: "Secunderabad",
    };
    const right = { ...place, latitude: "17.44", longitude: "78.50" };
    expect(pincodeSchema.safeParse(right).success).toBe(true);
    const swapped = { ...place, latitude: "78.50", longitude: "17.44" };
    expect(pincodeSchema.safeParse(swapped).success).toBe(false);
    expect(pincodeSchema.safeParse(place).success).toBe(false);
  });

  it("takes an RTO code however it is typed", () => {
    const rto = { code: "tg-10", name: "Secunderabad", district: "Hyderabad", city: "" };
    expect(rtoSchema.parse(rto).code).toBe("TG-10");
  });

  it("reads pincodes from a file", () => {
    const file = "pincode,rto,locality,latitude,longitude\n500003,tg-09,Secunderabad,17.44,78.5\n";
    expect(pincodesFromCsv(file)).toMatchObject({
      ok: true,
      rows: [{ pincode: "500003", rtoCode: "TG-09", latitude: 17.44 }],
    });
  });
});
