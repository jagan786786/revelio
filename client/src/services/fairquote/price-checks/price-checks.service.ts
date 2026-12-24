import { liveApi } from "../session";
import type { SavedPriceCheck } from "./price-checks.types";

// --- The buyer's own data (live API only; the demo keeps history in the browser) ---------

export async function listPriceChecks(): Promise<SavedPriceCheck[]> {
  return liveApi ? liveApi.listPriceChecks() : [];
}

export async function savePriceCheck(check: SavedPriceCheck): Promise<void> {
  if (liveApi) await liveApi.savePriceCheck(check);
}

export async function clearPriceChecks(): Promise<void> {
  if (liveApi) await liveApi.clearPriceChecks();
}
