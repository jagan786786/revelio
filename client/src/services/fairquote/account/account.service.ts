import { liveApi } from "../session";
import type { ApiMe, PersonalDataExport } from "./account.types";

/** The signed-in buyer as the API sees them. */
export async function getApiMe(): Promise<ApiMe> {
  return liveApi.getMe();
}

/** Everything the API holds about the buyer. */
export async function exportMyData(): Promise<PersonalDataExport> {
  return liveApi.exportMyData();
}

/**
 * Closes the buyer's account at the API: soft delete + blanked details + sign-in locked.
 */
export async function closeMyAccount(): Promise<void> {
  await liveApi.closeMyAccount();
}
