import { CloudOff } from "lucide-react";

import { EmptyState } from "./empty-state";

/** In place of a tool that needs the server, when the app runs on demo data. */
export function NeedsLiveApi({ what }: { what: string }) {
  return (
    <EmptyState
      icon={CloudOff}
      title="Not in the demo"
      description={`This app is running on demo data. ${what} needs live prices.`}
    />
  );
}
