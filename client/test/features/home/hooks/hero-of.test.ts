import { expect, it } from "vitest";

import { byModel } from "@/features/cars";
import { heroOf } from "@/features/home/hooks/use-home-page";
import type { CarPhoto } from "@/services/fairquote";
import { aCar } from "../../cars/a-car";

const car = (model: string, price: number) =>
  aCar({ id: model.toLowerCase(), brand: "Test", model, variant: "E", price });
const photo: CarPhoto = {
  ...{ view: "exterior", part: "front", frames: null },
  ...{ id: "p", width: 1200, height: 800, author: "A", licence: "own", sourceUrl: null },
};

it("puts the middle car on top, or one with a photo when there is any", () => {
  const cars = [car("Low", 700_000), car("Middle", 1_200_000), car("High", 2_000_000)];
  expect(heroOf(byModel(cars))?.model).toBe("Middle");
  expect(heroOf(byModel(cars.map((c, i) => (i === 2 ? { ...c, photo } : c))))?.model).toBe("High");
  expect(heroOf([])).toBeNull();
});
