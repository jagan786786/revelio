import { liveApi } from "../session";
import type { SavedPriceCheck } from "./price-checks.types";

export async function listPriceChecks(): Promise<SavedPriceCheck[]> {
  return liveApi.listPriceChecks();
}

export async function savePriceCheck(check: SavedPriceCheck): Promise<void> {
  await liveApi.savePriceCheck(check);
}

export async function clearPriceChecks(): Promise<void> {
  await liveApi.clearPriceChecks();
}
