import { beforeEach, expect, it, vi } from "vitest";

import { getShowroomComparison } from "@/services/fairquote/showrooms/showrooms.service";

const api = vi.hoisted(() => ({ listVariants: vi.fn(), compareShowrooms: vi.fn() }));
vi.mock("@/services/fairquote/session", () => ({ liveApi: api }));

beforeEach(() => vi.resetAllMocks());

it("asks for the cars and the showrooms at once, not one after the other", async () => {
  let carsArrive = (_cars: unknown[]) => {};
  api.listVariants.mockReturnValue(new Promise((resolve) => (carsArrive = resolve)));
  api.compareShowrooms.mockResolvedValue({ radiusKm: 20, showrooms: [], total: 0 });

  const comparison = getShowroomComparison({
    ...{ variantId: "thar", pincode: "500084", ownerType: "individual", payment: "cash" },
  });
  expect(api.compareShowrooms).toHaveBeenCalledTimes(1); // with the cars still on their way

  carsArrive([{ id: "thar", name: "Thar" }]);
  await expect(comparison).resolves.toMatchObject({ variant: { id: "thar" }, total: 0 });
});
