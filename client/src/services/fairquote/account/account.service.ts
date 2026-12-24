import { liveApi } from "../session";
import type { ApiMe, PersonalDataExport } from "./account.types";

/** The signed-in buyer as the API sees them; null when no API is configured. */
export async function getApiMe(): Promise<ApiMe | null> {
  return liveApi ? liveApi.getMe() : null;
}

/** Everything the API holds about the buyer; null in the demo (nothing is held). */
export async function exportMyData(): Promise<PersonalDataExport | null> {
  return liveApi ? liveApi.exportMyData() : null;
}

/**
 * Closes the buyer's account at the API: soft delete + blanked details + sign-in locked.
 * Nothing to do in the demo (the caller then closes the account at Clerk itself).
 */
export async function closeMyAccount(): Promise<void> {
  if (liveApi) await liveApi.closeMyAccount();
}
