import type { ApiRequest } from "../http/request";
import type { ApiMe, PersonalDataExport } from "./account.types";

export function createAccountApi(request: ApiRequest) {
  return {
    /** Who the API thinks the caller is. 401 when the session isn't accepted. */
    async getMe(): Promise<ApiMe> {
      return request<ApiMe>("/v1/me");
    },
    exportMyData(): Promise<PersonalDataExport> {
      return request<PersonalDataExport>("/v1/me/data");
    },

    /**
     * Closes the caller's account: the API soft-deletes their data, blanks their details and
     * locks their sign-in. Nothing is removed. Safe to repeat.
     */
    async closeMyAccount(): Promise<void> {
      await request("/v1/me", undefined, { method: "DELETE" });
    },
  };
}
