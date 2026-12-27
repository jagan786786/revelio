import { liveApi } from "../session";
import type { RulesInForce, FairPrice, FairPriceInput } from "./pricing.types";

export const PINCODE_PATTERN = /^\d{6}$/;

export async function getFairPrice(input: FairPriceInput): Promise<FairPrice> {
  if (!PINCODE_PATTERN.test(input.pincode)) throw new Error("Enter a valid 6-digit pincode.");
  return liveApi.getFairPrice(input);
}

/** The tax rules in force today. */
export async function getRulesInForce(stateCode: string): Promise<RulesInForce> {
  return liveApi.getRulesInForce(stateCode);
}
