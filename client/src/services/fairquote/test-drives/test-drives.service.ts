import { needsApi } from "../http/request";
import { liveApi } from "../session";

export function testDrives() {
  if (!liveApi) throw needsApi("book a test drive");
  return liveApi;
}
