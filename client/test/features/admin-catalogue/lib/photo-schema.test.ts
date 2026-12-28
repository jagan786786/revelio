import { expect, it } from "vitest";

import { licenceOptions, photoSchema } from "@/features/admin-catalogue/lib/photo-schema";

const good = {
  ...{ licence: "cc-by-sa-4.0", author: "A. Person", permission: "", rightCar: true },
  sourceUrl: "https://commons.wikimedia.org/wiki/File:Creta.jpg",
};
const problems = (more: object) =>
  photoSchema.safeParse({ ...good, ...more }).error?.issues.map(({ path }) => path.join("."));

it.each([
  [{}, undefined],
  [{ author: "" }, ["author"]],
  [{ rightCar: false }, ["rightCar"]],
  [{ sourceUrl: "" }, ["sourceUrl"]],
  [{ sourceUrl: "http://commons.wikimedia.org/x" }, ["sourceUrl"]],
  [{ licence: "own", sourceUrl: "" }, undefined],
  [{ licence: "permission", sourceUrl: "" }, ["permission"]],
  [{ licence: "permission", sourceUrl: "", permission: "Email of 2 January" }, undefined],
])("%o", (more, expected) => expect(problems(more)).toEqual(expected));

it("offers no licence that forbids business use or changes", () => {
  expect(licenceOptions.map(({ label }) => label).join()).not.toMatch(/NC|ND/);
});
