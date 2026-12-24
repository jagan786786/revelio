import { describe, expect, it } from "vitest";

import { carsFromCsv, showroomsFromCsv } from "@/features/admin-catalogue/lib/import";

describe("catalogue files", () => {
  it("reads cars, whatever the case of fuel and gearbox", () => {
    const file = "brand,model,variant,fuel,gearbox\nKia,Seltos,HTX,Petrol,Manual\n";
    expect(carsFromCsv(file)).toEqual({
      ok: true,
      lines: [2],
      rows: [
        {
          id: "",
          brand: "Kia",
          model: "Seltos",
          name: "HTX",
          fuel: "petrol",
          transmission: "manual",
        },
      ],
    });
  });

  it("leaves an empty position empty, so the pincode's is used", () => {
    const header = "brand,name,address,area,pincode,phone,latitude,longitude";
    const result = showroomsFromCsv(
      `${header}\nKia,Kia Central,1 SP Road,SP Road,500003,0402345,,\n`,
    );
    expect(result.ok && result.rows[0]).toMatchObject({ latitude: null, longitude: null });
  });

  it("names a missing column", () => {
    expect(carsFromCsv("brand,model\nKia,Seltos\n")).toEqual({
      ok: false,
      problem: "The first row is missing: variant, fuel, gearbox.",
    });
  });
});
