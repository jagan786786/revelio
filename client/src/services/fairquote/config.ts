import { apiBaseUrl } from "@/config/api-base-url";

export { apiBaseUrl };

export const isLiveApi = (): boolean => apiBaseUrl !== null;
