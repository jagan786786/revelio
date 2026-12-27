import { needsApi } from "../http/request";
import { liveApi } from "../session";

/** Figures from real quotes: the demo has none, and never makes any up. */
export function market() {
  if (!liveApi) throw needsApi("show market prices");
  return liveApi;
}
