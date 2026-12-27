import { needsApi } from "../http/request";
import { liveApi } from "../session";

export function purchaseReports() {
  if (!liveApi) throw needsApi("tell us what you paid");
  return liveApi;
}
