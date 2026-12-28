import { describe, expect, it } from "vitest";

import { carsFromCsv } from "@/features/admin-catalogue/lib/import";
import { toDetails, toDetailValues } from "@/features/admin-catalogue/lib/car-details";
import { carChangesSchema } from "@/features/admin-catalogue/lib/schema";
import type { CarDetails } from "@/services/fairquote";
import { noDetails } from "../../cars/a-car";

const creta: CarDetails = {
  ...noDetails,
  ...{ bodyType: "suv", bootLitres: 433, mileage: 17.4, source: "Brochure, Dec 2026" },
};
const form = (more: object) => ({
  ...{ name: "E", fuel: "petrol", transmission: "manual" },
  ...toDetailValues(null),
  ...more,
});
const problems = (more: object) =>
  carChangesSchema.safeParse(form(more)).error?.issues.map(({ path }) => path.join("."));

describe("the form", () => {
  it("gives back what is stored", () => {
    expect(toDetails(toDetailValues(creta))).toEqual(creta);
  });
  it("sends nothing when nothing is filled in, so that what is stored stays", () => {
    expect(problems({})).toBeUndefined();
    expect(toDetails(toDetailValues(null))).toBeUndefined();
  });
  it.each([
    [{ bootLitres: "433" }, ["source"]],
    [{ bootLitres: "433", source: "Brochure" }, undefined],
    [{ mileage: "17.4", source: "Brochure" }, undefined],
    [{ mileage: "17.44", source: "Brochure" }, ["mileage"]],
    [{ seats: "4.5", source: "Brochure" }, ["seats"]],
    [{ engineCc: "1.5 litre", source: "Brochure" }, ["engineCc"]],
  ])("%o", (more, expected) => expect(problems(more)).toEqual(expected));
});

describe("the file", () => {
  const read = (head: string, row: string) => {
    const file = carsFromCsv(
      `brand,model,variant,fuel,gearbox${head}\nHyundai,Creta,E,petrol,manual${row}`,
    );
    return file.ok ? file.rows[0] : file;
  };
  it("may leave the details out, or empty", () => {
    expect(read("", "")).not.toHaveProperty("details");
    expect(read(",boot_litres,details_source", ",,")).not.toHaveProperty("details");
  });
  it("reads them, and leaves a word for the API to refuse", () => {
    const head = ",body_type,boot_litres,mileage,seats,details_source";
    expect(read(head, ",SUV,433,17.4,five,Brochure")).toMatchObject({
      details: {
        ...{ bodyType: "suv", bootLitres: 433, mileage: 17.4, seats: "five", engineCc: null },
        source: "Brochure",
      },
    });
  });
});
