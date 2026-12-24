import { apiBaseUrl } from "./config";
import { createLiveApi } from "./live-api";
import { getToken } from "@clerk/nextjs";

export const liveApi = apiBaseUrl
  ? createLiveApi(apiBaseUrl, undefined, () => getToken().catch(() => null))
  : null;
