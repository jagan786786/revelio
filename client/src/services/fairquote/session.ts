import { getToken } from "@clerk/nextjs";
import { apiBaseUrl } from "./config";
import { createLiveApi } from "./live-api";

export const liveApi = createLiveApi(apiBaseUrl, undefined, () => getToken().catch(() => null));
