import { needsApi } from "../http/request";
import { liveApi } from "../session";

export function priceReports() {
  if (!liveApi) throw needsApi("report a price");
  return liveApi;
}
