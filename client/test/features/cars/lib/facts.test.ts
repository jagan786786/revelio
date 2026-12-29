import { expect, it } from "vitest";

import { factsOf } from "@/features/cars/lib/cars";
import { aCar } from "../a-car";

const nexon = { brand: "Tata", model: "Nexon", price: 1_300_000 };

it("says what kind of car a model is, over all of its variants, and leaves out what isn't known", () => {
  const petrol = aCar({ ...nexon, id: "a", variant: "Smart" });
  const cng = aCar({ ...nexon, id: "b", variant: "Smart CNG", fuel: "cng" });
  expect(factsOf([petrol])).toBe("Petrol, Manual");
  expect(factsOf([petrol, cng])).toBe("CNG or Petrol, Manual");
  const known = aCar({ ...nexon, id: "c", variant: "Pure", details: { bodyType: "suv" } });
  expect(factsOf([known])).toBe("SUV, Petrol, Manual");
});
