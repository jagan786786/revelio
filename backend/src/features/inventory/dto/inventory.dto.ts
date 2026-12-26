/** DTO: stock in and out. */
import { z } from "zod";
import { isStale } from "../../../shared/domain/stock.js";
import { variantId } from "../../../shared/validation/fields.js";
import { waitingDays } from "../../../shared/validation/quotation.js";
import type { CarStock, Stock } from "../models/inventory.model.js";

export const branchParams = z.object({ branchId: z.uuid("must be a branch id") });
export const stockParams = branchParams.extend({ variantId });

/** PUT /v1/dealer/branches/:branchId/inventory/:variantId */
export const stockBody = z.strictObject({
  available: z.number().int().min(0, "can't be less than none").max(1000),
  waitingDays,
  expectedVersion: z.number().int().min(0),
});

export function toStockJson(stock: Stock, now: Date) {
  const { confirmedAt, ...rest } = stock;
  return {
    ...rest,
    confirmedAt: confirmedAt.toISOString(),
    needsRecheck: isStale(confirmedAt, now),
  };
}

export const toCarStockJson = ({ stock, ...car }: CarStock, now: Date) => ({
  ...car,
  stock: stock && toStockJson(stock, now),
});
