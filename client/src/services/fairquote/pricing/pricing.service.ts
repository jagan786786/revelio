import { calculateFairPrice } from "../demo/demo-pricing";
import { liveApi } from "../session";
import type { RulesInForce, FairPrice, FairPriceInput } from "./pricing.types";

export const PINCODE_PATTERN = /^\d{6}$/;

export async function getFairPrice(input: FairPriceInput): Promise<FairPrice> {
  if (!PINCODE_PATTERN.test(input.pincode)) throw new Error("Enter a valid 6-digit pincode.");
  return liveApi ? liveApi.getFairPrice(input) : calculateFairPrice(input);
}

/** The tax rules in force today; only the live API has them. */
export async function getRulesInForce(stateCode: string): Promise<RulesInForce> {
  if (!liveApi) throw new Error("Connect the FairQuote API to read the rules.");
  return liveApi.getRulesInForce(stateCode);
}
